/**
 * 核心生成模块
 * 包含主要的AI图片生成逻辑
 * 
 * 注意：此文件是从 aiGenerationService.js 中拆分出来的核心生成逻辑
 * 包含以下函数：
 * - generateAIImage: 主要的AI图片生成函数（约1800行）
 * - generateWithTool: 工具调用封装函数
 * - buildUserAssetDocuments: 构建用户资产文档
 */

const fs = require('fs');
const mongoose = require('mongoose');
const logger = require('../../utils/logger');
const { scheduleFilesDeletion } = require('../../utils/delayedFileCleanup');
const { safeStringify } = require('../../utils/safeHelpers');
const { AppError, ERROR_CODES } = require('../../utils/errorHandler');

const User = require('../../models/User');
const UserCredit = require('../../models/UserCredit');
const AIGeneration = require('../../models/AIGeneration');
const CreditService = require('../creditService');

// 导入其他模块
const { ensureAiToolRecord, getToolModelConfig } = require('./toolConfigService');
const { calculateCreditCost } = require('./creditCalculator');
const { convertToolParamsToStandardParams, buildServiceOptions, mapFilesToPayload } = require('./paramConverter');
const { saveImageForAPI, cleanBase64Data } = require('./imageProcessor');
const { DELAY_DELETE_MS, DEFAULT_API_TIMEOUT_MS, PUBLIC_FILE_URL, isProduction, isDebugMode } = require('./constants');

// 导入新拆分的模块
const { 
  buildImagePlaceholderMap, 
  buildAllPlaceholders, 
  processPromptTemplate 
} = require('./promptProcessor');
const { getApiKey, callHttpApi, handleDashScopeAsyncTask } = require('./apiCaller');
const { extractImagesFromResponse } = require('./responseProcessor');
const { saveImages } = require('./imageSaver');
const { createGenerationRecord, updateUsageStats, createFailedRecord } = require('./generationRecord');
const { formatImageResults } = require('./resultFormatter');

/**
 * 主要的AI图片生成函数
 * @param {Object} params - 生成参数
 * @param {string} params.toolKey - 工具标识
 * @param {string} params.userId - 用户ID
 * @param {Object} params.body - 请求体
 * @param {Array} params.files - 上传的文件
 * @param {Object} params.aiToolDoc - 工具文档
 * @returns {Promise<Object>} 生成结果
 */
const generateAIImage = async ({ toolKey, userId, body, files, aiToolDoc }) => {
  let creditsCharged = false;
  let actualCreditCost = 0;
  let singleImageCreditCost = 0;
  let finalPrompt = ''; // 将在提示词处理时赋值
  let options = {};
  let toolModelConfig = null;
  let tempImageFiles = [];
  let uploadedTempFiles = [];
  let savedImages = []; // 保存的图片数组
  let generationRecord = null; // 生成记录
  
  try {
    const userDoc = await User.findById(userId).select('is_active username');
    if (!userDoc) {
      throw new Error('用户不存在');
    }

    // 检查用户状态
    if (!userDoc.is_active) {
      throw new Error('账户已被封禁，无法使用生图服务');
    }

    options = buildServiceOptions(body);
    const imageCount = options.n !== undefined ? parseInt(options.n) : (options.quantity !== undefined ? parseInt(options.quantity) : (options['数量'] ? parseInt(options['数量']) : 1));
    const validImageCount = isNaN(imageCount) || imageCount < 1 ? 1 : imageCount;
    const quality = options.quality || options['质量'] || '标准版';
    const resolution = options.resolution || options['分辨率'] || '1K';
    
    toolModelConfig = await getToolModelConfig(aiToolDoc, quality, options);
    const binding = toolModelConfig.binding;
    const creditCostResult = calculateCreditCost({
      binding,
      aiToolDoc,
      resolution,
      quality,
      validImageCount
    });
    actualCreditCost = creditCostResult.actualCreditCost;
    singleImageCreditCost = creditCostResult.singleImageCreditCost;

    // 检查积分：使用 getAvailableCredits 确保冻结的订阅积分不能被使用
    const availableCredits = await CreditService.getAvailableCredits(userId);
    if (availableCredits < actualCreditCost) {
      // 检查是否有冻结积分，提供更详细的错误信息
      // 优化：使用 .lean() 和 .select() 提高查询性能
      const frozenCredits = await UserCredit.find({
        user_id: userId,
        credit_status: 'frozen',
        points: { $gt: 0 }
      })
      .select('points credit_status')
      .lean();
      const totalFrozen = frozenCredits.reduce((sum, credit) => sum + credit.points, 0);
      
      if (totalFrozen > 0) {
        throw new Error(`积分被冻结，无法使用。可用积分：${availableCredits}，冻结积分：${totalFrozen}`);
      }
      throw new Error(`积分不足，需要 ${actualCreditCost}（${quality}质量 × ${validImageCount}张），可用 ${availableCredits}`);
    }

    // 注意：扣费逻辑已移到收到API响应后，因为只有收到响应才说明已经消耗了计算资源

    // 准备图像数据
    const images = mapFilesToPayload(files);
    
    // 收集上传的临时文件路径（diskStorage 模式），用于后续清理
    // 注意：uploadedTempFiles 已在函数作用域中声明，这里直接使用
    if (files && Array.isArray(files)) {
      files.forEach((file) => {
        if (file.path && fs.existsSync(file.path)) {
          uploadedTempFiles.push(file.path);
        }
      });
    }
    
    // 完全从数据库读取提示词模板
    const dbPromptTemplate = aiToolDoc.prompt_template;
    
    // 从 MongoDB 读取默认选项和占位符配置（优先级：用户选项 > 数据库默认选项 > 兜底默认值）
    const defaultOptions = aiToolDoc.config?.default_options || {};
    const placeholderOptions = aiToolDoc.config?.placeholder_options || aiToolDoc.config?.placeholderOptions || {};
    
    // 根据上传的文件和工具配置，映射图片占位符
    // 获取工具的工作流配置
    const workflow = aiToolDoc.config?.workflow || {};
    
    // 使用提示词处理模块构建占位符映射
    const imagePlaceholderMap = buildImagePlaceholderMap(images, toolKey, workflow);
    
    // 处理 body 中的 prompt 字段（如果存在），添加到占位符中
    const tempPlaceholders = { ...imagePlaceholderMap };
    if (body.prompt && typeof body.prompt === 'string' && body.prompt.trim() !== '') {
      tempPlaceholders['提示词'] = body.prompt.trim();
    }
    
    // 构建所有占位符
    const allPlaceholders = buildAllPlaceholders(tempPlaceholders, options, defaultOptions, placeholderOptions);
    
    // 分离模板提示词和用户输入的提示词
    const userPrompt = body.prompt && body.prompt.trim() ? body.prompt.trim() : '';
    
    // 使用提示词处理模块处理模板
    const promptResult = processPromptTemplate(dbPromptTemplate, userPrompt, allPlaceholders, options, defaultOptions);
    finalPrompt = promptResult.finalPrompt;
    const templatePrompt = promptResult.templatePrompt;
    
    // 获取比例（从options中获取ratio或比例，用于API参数和提示词替换）
    const aspectRatio = options.ratio || options['比例'] || null;
    
    // 注意：toolModelConfig 已在积分计算时获取，这里直接使用
    // 如果 toolModelConfig 为 null，说明积分计算时获取失败，需要重新获取
    if (!toolModelConfig) {
      const qualityForModel = (options.quality !== undefined || options['质量'] !== undefined) ? quality : null;
      toolModelConfig = await getToolModelConfig(aiToolDoc, qualityForModel, options);
    }
    
    // 确定使用的配置源（模型配置优先，否则使用工具配置）
    const requestStruct = toolModelConfig.requestStruct || aiToolDoc?.config?.request_struct;
    
    // 从模型配置中获取 endpoint（必须存在）
    let apiEndpoint = null;
    if (toolModelConfig.apiConfig?.endpoint) {
      apiEndpoint = toolModelConfig.apiConfig.endpoint;
    } else if (toolModelConfig.model?.api_config?.endpoint) {
      apiEndpoint = toolModelConfig.model.api_config.endpoint;
    } else {
      throw new AppError(
        `工具 ${aiToolDoc?.identifier || toolKey} 的绑定模型未配置 API endpoint，请在"AI模型管理"中配置模型的 API endpoint`,
        400,
        ERROR_CODES.VALIDATION_ERROR
      );
    }
    
    const responseMapping = toolModelConfig.responseMapping || aiToolDoc?.config?.response_mapping || {
      image_path: 'data.images[0].url',
      error_path: 'error.message'
    };
    
    // 强制要求所有工具必须配置HTTP API（request_struct）
    if (!requestStruct) {
      const toolIdentifier = toolKey || aiToolDoc?.identifier || '未知工具';
      const hasBinding = toolModelConfig.binding && toolModelConfig.model;
      if (hasBinding) {
        throw new AppError(
          `工具 ${toolIdentifier} 的绑定模型未配置请求体结构模板（request_struct），请在"AI模型管理"中配置模型的请求体结构模板，或在"模型绑定"中配置覆盖项`,
          400,
          ERROR_CODES.VALIDATION_ERROR
        );
      } else {
        throw new AppError(
          `工具 ${toolIdentifier} 未绑定模型且未配置请求体结构模板，请先在"模型管理"标签页中绑定模型，模型会自动提供API配置`,
          400,
          ERROR_CODES.VALIDATION_ERROR
        );
      }
    }
    
    // 使用API调用模块获取密钥
    const apiKey = await getApiKey(toolModelConfig, apiEndpoint, aiToolDoc, toolKey);
      
      // 构建业务参数（先使用工具参数）
      // 重要：必须包含工具ID和用户ID，避免参数污染
      // 注意：tempImageFiles 已在函数作用域中声明，这里直接使用
      const businessParams = {
      prompt: finalPrompt, // 合并后的提示词（建议使用template_prompt和user_prompt）
      template_prompt: templatePrompt, // 仅后台配置的模板提示词
      user_prompt: userPrompt, // 仅用户输入的提示词
        n: validImageCount, // 使用经过验证的图片数量
        aspectRatio: aspectRatio,
        // 工具和用户标识（用于API调用时避免参数污染）
        tool_id: aiToolDoc._id?.toString() || aiToolDoc.identifier || toolKey,
        tool_identifier: aiToolDoc.identifier || toolKey,
        user_id: userId?.toString() || userId,
        ...options
      };
      
      // 第一步：将工具参数转换为模型标准参数
      const toolToStandardParamMapping = toolModelConfig.toolToStandardParamMapping || [];
      
      if (toolToStandardParamMapping.length > 0) {
        const standardParams = convertToolParamsToStandardParams(options, toolToStandardParamMapping);
        
        // 兼容性处理：如果转换后生成了 imageQuality，同时设置 quality 参数（用于模板中的 {{quality}} 占位符）
        if (standardParams.imageQuality !== undefined && standardParams.quality === undefined) {
          standardParams.quality = standardParams.imageQuality;
        }
        
        // 将标准参数合并到businessParams中（标准参数优先级高于工具参数）
        Object.assign(businessParams, standardParams);
      }
      
      // 修复拼写错误：moedl -> model（兼容性处理）
      if (businessParams.moedl && !businessParams.model) {
        businessParams.model = businessParams.moedl;
        delete businessParams.moedl;
      }
      
      // 确保 model 参数存在（如果请求体模板中有 {{model}} 占位符）
      // 优先使用绑定的模型名称，如果没有则使用默认值
      if (!businessParams.model && requestStruct) {
        const needsModel = (typeof requestStruct === 'string' && (requestStruct.includes('{{model}}') || requestStruct.includes('{model}')))
                          || (typeof requestStruct === 'object' && JSON.stringify(requestStruct).includes('model'));
        
        if (needsModel) {
          // 优先使用绑定的模型 identifier（这是用于 API 调用的模型 ID）
          if (toolModelConfig.model && toolModelConfig.model.identifier) {
            businessParams.model = toolModelConfig.model.identifier;
          } else if (toolModelConfig.model && toolModelConfig.model.name) {
            // 如果没有 identifier，使用 name 作为后备（不推荐）
            businessParams.model = toolModelConfig.model.name;
          } else {
            // 如果没有绑定模型，抛出错误（现在所有工具都必须绑定模型）
            throw new Error(`工具 ${toolKey} 未绑定模型，无法获取模型 identifier`);
          }
        }
      }
      
      // 自动转换常见参数的类型（如果它们是字符串但应该是数字）
      // temperature 应该是数字类型
      if (businessParams.temperature !== undefined && businessParams.temperature !== null) {
        if (typeof businessParams.temperature === 'string') {
          const numValue = parseFloat(businessParams.temperature);
          if (!isNaN(numValue)) {
            businessParams.temperature = numValue;
          }
        }
      }
      
      // imageQuality 保持字符串格式（"标准版"、"高清版"），由管理员在配置中决定格式
      
    // 构建content数组（支持多模态输入）
      const content = [];
      
      // 添加文本提示词
      content.push({
        type: "text",
        text: finalPrompt
      });
      
    // 添加图片（base64格式：data:image/jpeg;base64,xxx）
      if (images && images.length > 0) {
        images.forEach((image) => {
          let imageBase64 = image.data || image.base64;
          const mimeType = image.mime_type || 'image/jpeg';
          
          // 🔒 修复：清理 base64 数据中的换行符和空格，避免 API 调用失败
          try {
            imageBase64 = cleanBase64Data(imageBase64);
          } catch (error) {
            logger.warn(`⚠️ [Base64清理] 清理失败，使用原始数据: ${error.message}`);
          }
          
          content.push({
            type: "image_url",
            image_url: {
              url: `data:${mimeType};base64,${imageBase64}`
            }
          });
        });
      }
      
      // 将content数组添加到业务参数
      businessParams.content = content;
      
      // 同时保留单独的图片参数（用于其他格式的API）
      // 新增功能：将 image 字段的 base64 转换为公开 URL（保存为原始格式，不压缩）
      
      if (images && images.length > 0) {
        // 检查参数映射配置中 images 参数的 image_format 设置
        const paramMapping = toolModelConfig.paramMapping || [];
        const imagesMapping = Array.isArray(paramMapping) 
          ? paramMapping.find(m => m?.business_param === 'images')
          : null;
        const imagesImageFormat = imagesMapping?.image_format || 'base64'; // 默认使用 base64
        
        // 声明变量，用于存储处理后的图片数组
        let imagesUrlArray = null;
        
        // 根据配置决定 images 数组的格式
        if (imagesImageFormat === 'url') {
          // URL 格式：将所有图片保存为原始格式并转换为公开URL（并发处理，提升性能，不压缩）
          
          // 生成完整的API基础URL
          // 优先级：PUBLIC_API_URL（用于外部API访问的公开地址） > API_BASE_URL > VITE_API_URL > 生产环境默认值
          // 注意：如果图片URL需要被外部API访问（如阿里云API），必须使用公网可访问的地址
          // 优化：使用缓存的环境变量（注意：这里需要使用 kairos.xingjuai.icu 而不是 api.kairos.xingjuai.icu，确保外部API能访问）
          const apiBaseUrl = PUBLIC_FILE_URL;
          
          // 并发处理所有图片
          const imagePromises = images.map(async (image, index) => {
            const imageBase64 = image.data || image.base64;
            
            try {
              const savedImage = await saveImageForAPI(imageBase64, toolKey, userId);
              
              // 生成完整的公开URL（包含域名）
              const fullPublicUrl = `${apiBaseUrl}${savedImage.publicUrl}`;
              
              // 记录临时文件，用于后续删除
              tempImageFiles.push({
                filePath: savedImage.filePath,
                publicUrl: savedImage.publicUrl
              });
              
              return fullPublicUrl;
            } catch (saveError) {
              logger.error(`❌ [图片处理] 图片 ${index + 1}/${images.length} 保存失败，使用原始base64:`, saveError.message);
              // 如果保存失败，使用原始base64（向后兼容）
              return imageBase64;
            }
          });
          
          // 等待所有图片处理完成
          imagesUrlArray = await Promise.all(imagePromises);
          
          businessParams.images = imagesUrlArray;
        } else {
          // Base64 格式（默认）：直接使用 base64 数组
          const imagesArray = images.map((image) => {
            return image.data || image.base64;
          });
          businessParams.images = imagesArray;
        }
        
        // 同时保留单个图片参数（向后兼容）
        // 对于第一个图片（index === 0），如果存在 image 字段，保存为原始格式并转换为公开URL（不压缩）
        // 注意：如果 image_format 是 'url'，第一个图片已经在并发处理中处理过了，直接使用结果
        if (imagesImageFormat === 'url' && imagesUrlArray && imagesUrlArray.length > 0) {
          // URL格式：第一个图片已经在并发处理中处理过了，直接使用
          const firstImageUrl = imagesUrlArray[0];
          businessParams.image = firstImageUrl;
          businessParams.mainImage = firstImageUrl;
          businessParams.image1 = firstImageUrl;
          
          // 其他图片参数（向后兼容）
          for (let index = 1; index < images.length; index++) {
            if (index === 1) {
              // 第二个图片：如果转换成功则使用URL，否则使用base64
              const secondImageUrl = imagesUrlArray[index];
              businessParams.referenceImage = secondImageUrl;
              businessParams.image2 = secondImageUrl;
            } else {
              const imageUrl = imagesUrlArray[index];
              businessParams[`image${index + 1}`] = imageUrl;
            }
          }
        } else {
          // Base64格式：需要单独处理第一个图片
          for (let index = 0; index < images.length; index++) {
            const image = images[index];
            const imageBase64 = image.data || image.base64;
            
            if (index === 0) {
              // 第一个图片：保存为原始格式并转换为公开URL（不压缩）
              try {
                const savedImage = await saveImageForAPI(imageBase64, toolKey, userId);
                
                // 生成完整的公开URL（包含域名）
                // 优先级：PUBLIC_API_URL（用于外部API访问的公开地址） > API_BASE_URL > VITE_API_URL > 生产环境默认值
                // 注意：如果图片URL需要被外部API访问（如阿里云API），必须使用公网可访问的地址
                // 优化：使用缓存的环境变量（注意：这里需要使用 kairos.xingjuai.icu 而不是 api.kairos.xingjuai.icu，确保外部API能访问）
                const apiBaseUrl = PUBLIC_FILE_URL;
                const fullPublicUrl = `${apiBaseUrl}${savedImage.publicUrl}`;
                
                // 将 image 字段设置为公开URL（而不是base64）
                businessParams.image = fullPublicUrl;
                businessParams.mainImage = fullPublicUrl;
                businessParams.image1 = fullPublicUrl;
                
                // 记录临时文件，用于后续删除（如果还没有记录）
                const alreadyRecorded = tempImageFiles.some(f => f.publicUrl === savedImage.publicUrl);
                if (!alreadyRecorded) {
                  tempImageFiles.push({
                    filePath: savedImage.filePath,
                    publicUrl: savedImage.publicUrl
                  });
                }
                
              } catch (saveError) {
                logger.error(`❌ [图片处理] 保存图片失败，使用原始base64:`, saveError.message);
                // 如果保存失败，使用原始base64（向后兼容）
                businessParams.image = imageBase64;
                businessParams.mainImage = imageBase64;
                businessParams.image1 = imageBase64;
              }
            } else if (index === 1) {
              businessParams.referenceImage = imageBase64;
              businessParams.image2 = imageBase64;
            } else {
              businessParams[`image${index + 1}`] = imageBase64;
            }
          }
        }
      }
      
      // 调用HTTP API服务（使用模型配置或工具配置）
      // 创建一个包含配置的工具文档对象，供httpApiService使用
      // 确保 paramMapping 是数组
      const paramMapping = toolModelConfig.paramMapping || aiToolDoc.config?.extra_params_mapping || [];
      const paramMappingArray = Array.isArray(paramMapping) ? paramMapping : [];
      
      // 确保 toolDocWithConfig 包含所有必要的字段，特别是 identifier 和 _id
      // 注意：aiToolDoc 来自 ensureAiToolRecord，是 .lean() 结果（普通对象）
      const toolDocWithConfig = {
        _id: aiToolDoc._id,
        identifier: aiToolDoc.identifier || toolKey, // 确保 identifier 存在
        name: aiToolDoc.name,
        enabled: aiToolDoc.enabled,
        prompt_template: aiToolDoc.prompt_template,
        api_endpoint: apiEndpoint,
        config: {
          ...(aiToolDoc.config || {}),
          request_struct: requestStruct,
          response_mapping: responseMapping,
          extra_params_mapping: paramMappingArray
        }
      };
      
      // 使用API调用模块调用HTTP API
      const apiResult = await callHttpApi({
        toolDocWithConfig,
        businessParams,
        apiKey,
        apiEndpoint,
        apiConfig: toolModelConfig.apiConfig
      });
      
      // API调用完成后，延迟删除临时保存的图片文件
      if (uploadedTempFiles.length > 0) {
        const filePaths = uploadedTempFiles.filter(filePath => fs.existsSync(filePath));
        if (filePaths.length > 0) {
          scheduleFilesDeletion(filePaths, DELAY_DELETE_MS, '上传临时文件');
          logger.log(`⏰ [延迟删除] 已安排 ${filePaths.length} 个上传临时文件在1小时后删除`);
        }
      }
      
      if (tempImageFiles.length > 0) {
        const filePaths = tempImageFiles
          .map(tempFile => tempFile.filePath)
          .filter(filePath => filePath && fs.existsSync(filePath));
        if (filePaths.length > 0) {
          scheduleFilesDeletion(filePaths, DELAY_DELETE_MS, 'API临时文件');
          logger.log(`⏰ [延迟删除] 已安排 ${filePaths.length} 个API临时文件在1小时后删除`);
        }
      }
      
      // 计算单张图片积分成本（用于后续扣费）
      let singleImageCost = 0;
      try {
        if (typeof singleImageCreditCost !== 'undefined' && singleImageCreditCost !== null && !isNaN(singleImageCreditCost) && singleImageCreditCost > 0) {
          singleImageCost = singleImageCreditCost;
        } else if (actualCreditCost > 0 && validImageCount > 0) {
          singleImageCost = actualCreditCost / validImageCount;
          logger.warn('⚠️ [积分计算] singleImageCreditCost 未正确设置，已从 actualCreditCost 计算:', {
            toolKey,
            actualCreditCost,
            validImageCount,
            calculatedSingleImageCreditCost: singleImageCost
          });
        } else {
          singleImageCost = aiToolDoc.credit_cost || 0;
          logger.warn('⚠️ [积分计算] singleImageCreditCost 和 actualCreditCost 都为 0，使用工具默认值:', {
            toolKey,
            defaultCreditCost: singleImageCost
          });
        }
      } catch (varError) {
        logger.error('❌ [积分计算] 访问 singleImageCreditCost 时出错，使用默认值:', {
          toolKey,
          error: varError.message,
          actualCreditCost,
          validImageCount
        });
        if (actualCreditCost > 0 && validImageCount > 0) {
          singleImageCost = actualCreditCost / validImageCount;
        } else {
          singleImageCost = aiToolDoc.credit_cost || 0;
        }
      }
      
      // 处理DashScope异步任务
      const processedApiResult = await handleDashScopeAsyncTask(apiResult, apiEndpoint, apiKey);
      
      // 使用响应处理模块提取图片
      let resultImages = extractImagesFromResponse(processedApiResult, responseMapping);
      
      // 确认生成成功（提取到图片）后，使用事务确保积分扣减、记录创建和统计更新的原子性
      // 注意：开发环境单节点 MongoDB 不支持事务，需要检测并回退到非事务模式
      let session = null;
      let useTransaction = false;
      
      // 尝试检测是否支持事务（使用一次性测试会话，并在事务内执行实际查询来验证）
      let testSession = null;
      try {
        testSession = await mongoose.startSession();
        await testSession.startTransaction();
        // 在事务内执行一个简单的查询操作来验证是否真的支持事务
        // 在单节点MongoDB上，startTransaction()可能不会立即失败，但查询时会失败
        await User.findById(userId).session(testSession).lean();
        await testSession.abortTransaction(); // 立即中止测试事务
        await testSession.endSession(); // 结束测试会话
        useTransaction = true; // 如果测试成功，说明支持事务
        if (!isProduction || isDebugMode) {
          logger.log('✅ [事务检测] MongoDB 支持事务，将使用事务模式');
        }
        // 创建实际使用的事务会话
        session = await mongoose.startSession();
        session.startTransaction();
      } catch (transactionError) {
        // 清理测试会话
        if (testSession) {
          try {
            // 如果事务已启动，尝试中止
            if (testSession.inTransaction()) {
              await testSession.abortTransaction();
            }
            await testSession.endSession();
          } catch (e) {
            // 忽略清理错误
          }
        }
        // 检测到不支持事务（单节点模式）
        if (transactionError.message && transactionError.message.includes('Transaction numbers are only allowed on a replica set member or mongos')) {
          useTransaction = false;
          if (!isProduction || isDebugMode) {
            logger.warn('⚠️ [事务检测] MongoDB 不支持事务（单节点模式），将使用非事务模式');
          }
        } else {
          // 其他错误，重新抛出
          throw transactionError;
        }
      }
      
      try {
        // 1. 保存图片（先保存图片，失败时不会影响数据库状态）
        savedImages = await saveImages(resultImages, toolKey);
        
        // 2. 扣除积分（如果使用事务时失败，尝试回退到非事务模式）
        let creditDeductionStatus = 'success';
        let creditDeductionError = null;
        try {
        await CreditService.consumeCredits(userId, actualCreditCost, {
          description: `${aiToolDoc.name} 生成扣减（${quality}质量 × ${validImageCount}张）- 生成成功`,
          metadata: {
            tool_id: aiToolDoc._id,
            tool_key: toolKey,
            credit_cost: actualCreditCost,
            single_image_cost: singleImageCost,
            image_count: validImageCount,
            result_image_count: resultImages.length, // 实际生成的图片数量
            quality: quality,
            charge_timing: 'after_generation_success' // 标记为生成成功后扣费
          },
          session: useTransaction ? session : null // 仅在支持事务时传递 session
        });
        creditsCharged = true;
        } catch (creditError) {
          // 如果使用事务时遇到事务错误，尝试回退到非事务模式重试
          if (useTransaction && session && creditError.message && creditError.message.includes('Transaction numbers are only allowed on a replica set member or mongos')) {
            logger.warn('⚠️ [事务回退] 检测时通过但执行时失败，回退到非事务模式重试扣费');
            // 回滚当前事务
            try {
              if (session.inTransaction()) {
                await session.abortTransaction();
              }
            } catch (abortError) {
              // 忽略回滚错误
            }
            // 切换到非事务模式
            useTransaction = false;
            try {
              // 重新执行扣费（不使用事务）
              await CreditService.consumeCredits(userId, actualCreditCost, {
                description: `${aiToolDoc.name} 生成扣减（${quality}质量 × ${validImageCount}张）- 生成成功`,
                metadata: {
                  tool_id: aiToolDoc._id,
                  tool_key: toolKey,
                  credit_cost: actualCreditCost,
                  single_image_cost: singleImageCost,
                  image_count: validImageCount,
                  result_image_count: resultImages.length,
                  quality: quality,
                  charge_timing: 'after_generation_success'
                },
                session: null // 不使用事务
              });
              creditsCharged = true;
            } catch (retryError) {
              // 重试也失败，标记为待补偿
              creditDeductionStatus = 'pending';
              creditDeductionError = retryError.message || retryError.toString();
              logger.error('❌ [扣费失败] 事务回退后重试扣费也失败，标记为待补偿:', {
                userId,
                toolKey,
                actualCreditCost,
                error: creditDeductionError,
                stack: retryError.stack
              });
            }
          } else {
            // 其他错误，标记为待补偿（不再抛出异常，允许返回结果）
            creditDeductionStatus = 'pending';
            creditDeductionError = creditError.message || creditError.toString();
            logger.error('❌ [扣费失败] 积分扣费失败，标记为待补偿（将返回生成结果）:', {
              userId,
              toolKey,
              actualCreditCost,
              error: creditDeductionError,
              stack: creditError.stack,
              useTransaction: useTransaction
            });
          }
        }
        
        // 优化：添加日志条件判断
        if (!isProduction || isDebugMode) {
          logger.log(`✅ [积分扣除] 生成成功，已扣除积分: ${actualCreditCost}，生成图片数量: ${resultImages.length}`);
        }
        
        // 3. 创建生成记录（包含扣费状态）
        generationRecord = await createGenerationRecord({
          userId,
          aiToolDoc,
          toolKey,
          finalPrompt,
          images,
          options,
          businessParams,
          savedImages,
          actualCreditCost,
          creditDeductionStatus,
          creditDeductionError,
          session: useTransaction && session ? session : null // 仅在支持事务且session存在时传递 session
        });
        
        // 4. 提交事务（如果使用事务且session存在）
        if (useTransaction && session) {
          try {
          await session.commitTransaction();
          } catch (commitError) {
            // 如果提交失败，可能是事务已经不存在（比如在回退时已经中止）
            if (!commitError.message || !commitError.message.includes('Transaction')) {
              throw commitError;
            }
            logger.warn('⚠️ [事务提交] 事务提交失败，可能已经中止:', commitError.message);
          }
        }
        
        // 5. 更新使用统计（不在事务中，因为统计更新失败不影响核心功能）
        try {
          await updateUsageStats({
            aiToolDoc,
            toolModelConfig,
            success: true
          });
        } catch (statsError) {
          // 统计更新失败不影响主流程，但记录详细错误信息用于后续排查
          logger.warn('⚠️ [统计更新失败] 生成记录和积分扣减已成功，但统计更新失败:', {
            error: statsError.message,
            stack: statsError.stack,
            toolKey,
            toolId: aiToolDoc?._id,
            userId,
            timestamp: new Date().toISOString()
          });
        }
        
      } catch (error) {
        // 回滚事务（如果使用事务）
        if (useTransaction && session) {
          try {
            await session.abortTransaction();
          } catch (abortError) {
            // 忽略回滚错误
            logger.warn('⚠️ [事务回滚] 回滚失败:', abortError.message);
          }
        } else if (creditsCharged) {
          // 非事务模式：如果积分已扣除，记录详细错误信息用于后续补偿
          // 注意：在单节点MongoDB环境下，无法使用事务，如果记录创建失败，积分已扣减
          // 这里记录详细错误信息，由管理员手动处理或通过后台任务补偿
          logger.error('❌ [非事务模式错误] 积分已扣减但记录创建失败，需要手动补偿:', {
            userId,
            toolKey,
            actualCreditCost,
            singleImageCreditCost: singleImageCost,
            validImageCount,
            resultImageCount: resultImages.length,
            savedImagesCount: savedImages ? savedImages.length : 0,
            savedImagesPaths: savedImages ? savedImages.map(img => img.file_path).filter(Boolean) : [],
            error: error.message,
            stack: error.stack,
            timestamp: new Date().toISOString(),
            compensationNeeded: true
          });
          // 注意：不进行自动补偿，因为积分扣减可能已经完成，强制补偿可能导致数据不一致
          // 建议：通过后台任务定期检查并补偿此类错误
        }
        
        // 根据错误类型处理
        if (error instanceof AppError) {
          throw error;
        }
        
        // 如果是扣费失败，不再抛出异常，而是标记为待补偿并返回结果
        // 因为API已经返回了结果，图片已经生成，应该返回给用户
        if (error.message && (error.message.includes('积分') || error.message.includes('credit') || error.message.includes('扣费'))) {
          logger.error('❌ [扣费失败] 生成成功但积分扣费失败，标记为待补偿并返回生成结果:', {
            userId,
            toolKey,
            actualCreditCost,
            singleImageCreditCost: singleImageCost,
            validImageCount,
            resultImageCount: resultImages ? resultImages.length : 0,
            error: error.message,
            stack: error.stack,
            useTransaction: useTransaction
          });
          
          // 尝试创建记录并标记为待补偿
          try {
            generationRecord = await createGenerationRecord({
              userId,
              aiToolDoc,
              toolKey,
              finalPrompt,
              images,
              options,
              businessParams,
              savedImages,
              actualCreditCost,
              creditDeductionStatus: 'pending',
              creditDeductionError: error.message || error.toString(),
              session: null // 不使用事务
            });
          } catch (recordError) {
            logger.error('❌ [记录创建失败] 扣费失败后创建记录也失败:', {
              error: recordError.message,
              stack: recordError.stack
            });
          }
          
          // 确保有结果可以返回（如果resultImages和savedImages存在）
          if (resultImages && resultImages.length > 0 && savedImages && savedImages.length > 0) {
            try {
              // 格式化结果并返回
              const formattedImages = await formatImageResults(resultImages, savedImages, toolKey);
              
              // 更新使用统计（即使扣费失败，也要更新统计）
              try {
                await updateUsageStats({
                  aiToolDoc,
                  toolModelConfig,
                  success: true
                });
              } catch (statsError) {
                logger.warn('⚠️ [统计更新失败] 扣费失败但生成成功，统计更新失败:', statsError.message);
              }
              
              // 返回结果（不抛出异常）
              return {
                record: generationRecord || null,
                tool: aiToolDoc,
                creditsUsed: actualCreditCost,
                result: {
                  images: formattedImages,
                  text_outputs: [],
                  timing_ms: 0
                }
              };
            } catch (formatError) {
              logger.error('❌ [结果格式化失败] 扣费失败后格式化结果也失败:', {
                error: formatError.message,
                stack: formatError.stack
              });
              // 如果格式化失败，仍然抛出异常
              throw new AppError(
                `生成成功但积分扣费失败，且结果格式化失败：${formatError.message || '未知错误'}`,
                500,
                ERROR_CODES.DATABASE_ERROR
              );
            }
          } else {
            // 如果没有结果，抛出异常
            throw new AppError(
              `生成成功但积分扣费失败，且无法获取生成结果：${error.message || '未知错误'}`,
              500,
              ERROR_CODES.DATABASE_ERROR
            );
          }
        } else {
          // 其他错误，正常抛出
          throw error;
        }
      } finally {
        // 结束会话（如果使用事务）
        if (session) {
          try {
            session.endSession();
          } catch (endError) {
            // 忽略结束会话错误
            logger.warn('⚠️ [会话结束] 结束会话失败:', endError.message);
          }
        }
      }
      
      // 6. 使用结果格式化模块格式化图片结果（使用事务内已保存的图片）
      const formattedImages = await formatImageResults(resultImages, savedImages, toolKey);
      
      // 输出返回给前端的结果日志（开发环境）
      if (!isProduction || isDebugMode) {
        logger.log('✅ [生成完成] 准备返回结果给前端:', {
          imagesCount: formattedImages.length,
          images: formattedImages.map(img => ({
            url: img.url?.substring(0, 100) || 'null',
            public_url: img.public_url?.substring(0, 100) || 'null',
            hasFilePath: !!img.file_path,
            fileName: img.file_name || 'null'
          })),
          creditsUsed: actualCreditCost,
          toolKey: toolKey
        });
      }
      
      // 直接使用事务中创建的记录（事务已提交，数据已持久化）
      // 如果需要最新数据（如自动生成的字段），可以使用 populate 或重新查询
      // 但通常不需要，因为 generationRecord 已经包含了所有必要信息
      
      return {
        record: generationRecord,
        tool: aiToolDoc,
        creditsUsed: actualCreditCost,
        result: {
          images: formattedImages,
          text_outputs: [],
          timing_ms: 0
        }
      };
    } catch (error) {
      // 错误情况下也要延迟删除临时文件（1小时后删除）
      // 延迟删除时间：1小时（使用已定义的常量）
      
      // 1. 延迟删除上传的临时文件（diskStorage 模式）
      if (typeof uploadedTempFiles !== 'undefined' && Array.isArray(uploadedTempFiles) && uploadedTempFiles.length > 0) {
        const filePaths = uploadedTempFiles.filter(filePath => filePath && fs.existsSync(filePath));
        if (filePaths.length > 0) {
          scheduleFilesDeletion(filePaths, DELAY_DELETE_MS, '上传临时文件（错误处理）');
          logger.log(`⏰ [延迟删除-错误处理] 已安排 ${filePaths.length} 个上传临时文件在1小时后删除`);
        }
      }
      
      // 2. 延迟删除API临时文件
      // 注意：tempImageFiles 在 try 块中声明，但如果在 API 调用前就出错，可能不存在
      // 使用 try-catch 确保删除操作不会影响错误处理
      if (typeof tempImageFiles !== 'undefined' && Array.isArray(tempImageFiles) && tempImageFiles.length > 0) {
        const filePaths = tempImageFiles
          .map(tempFile => tempFile?.filePath)
          .filter(filePath => filePath && fs.existsSync(filePath));
        if (filePaths.length > 0) {
          scheduleFilesDeletion(filePaths, DELAY_DELETE_MS, 'API临时文件（错误处理）');
          logger.log(`⏰ [延迟删除-错误处理] 已安排 ${filePaths.length} 个API临时文件在1小时后删除`);
        }
      }
      
      logger.error('AI生成失败:', {
        message: error.message,
        stack: error.stack,
        code: error.code,
        status: error.response?.status,
        statusText: error.response?.statusText,
        data: error.response?.data,
        toolKey,
        userId,
        creditsCharged: typeof creditsCharged !== 'undefined' ? creditsCharged : false
      });
      
      // 即使生成失败，如果已经扣费，也要保存失败记录
      if (typeof creditsCharged !== 'undefined' && creditsCharged) {
        try {
          await createFailedRecord({
            userId,
            aiToolDoc,
            toolKey,
            finalPrompt: typeof finalPrompt !== 'undefined' ? finalPrompt : '',
            files: typeof files !== 'undefined' ? files : [],
            options: typeof options !== 'undefined' ? options : {},
            actualCreditCost: typeof actualCreditCost !== 'undefined' ? actualCreditCost : 0,
            errorMessage: error.message || 'AI生成失败'
          });
        } catch (saveError) {
          // 即使保存失败记录失败，也不影响错误抛出
          logger.warn('保存失败记录失败:', saveError.message);
        }
      }
      
      // 更新AI模型使用统计（失败情况）
      // 注意：只有在已经获取到模型配置的情况下才更新（避免在获取配置前就失败的情况）
      if (typeof toolModelConfig !== 'undefined' && toolModelConfig) {
        try {
          await updateUsageStats({
            aiToolDoc,
            toolModelConfig,
            success: false
          });
        } catch (statsError) {
          // 模型统计更新失败不影响错误抛出，只记录警告
          logger.warn('更新AI模型统计失败:', statsError.message);
        }
      }
      
      // 保留原始错误信息，确保不丢失任何错误细节
      const originalError = error instanceof Error ? error : new Error(String(error));
      const errorMessage = originalError.message || 'AI生成失败';
      const enhancedError = new Error(`AI生成失败: ${errorMessage}`);
      
      // 保留完整的错误信息
      enhancedError.originalError = originalError;
      enhancedError.stack = originalError.stack || enhancedError.stack;
      enhancedError.code = originalError.code;
      enhancedError.name = originalError.name;
      enhancedError.status = originalError.response?.status || originalError.status;
      enhancedError.statusText = originalError.response?.statusText || originalError.statusText;
      enhancedError.creditsCharged = typeof creditsCharged !== 'undefined' ? creditsCharged : false;
      
      // 如果有响应数据，也保留（但限制大小，避免内存问题）
      if (originalError.response?.data) {
        try {
          const responseDataStr = JSON.stringify(originalError.response.data);
          enhancedError.responseData = responseDataStr.length > 5000 
            ? responseDataStr.substring(0, 5000) + '... (truncated)' 
            : responseDataStr;
        } catch (e) {
          enhancedError.responseData = '[无法序列化响应数据]';
        }
      }
      
      throw enhancedError;
    }
};

/**
 * 使用工具生成图片（工具调用封装）
 * @param {Object} params - 生成参数
 * @param {string} params.toolKey - 工具标识
 * @param {string} params.userId - 用户ID
 * @param {Object} params.body - 请求体
 * @param {Array} params.files - 上传的文件
 * @returns {Promise<Object>} 生成结果
 */
const generateWithTool = async ({ toolKey, userId, body, files }) => {
  // 直接从数据库获取工具配置
  const aiToolDoc = await ensureAiToolRecord(toolKey);
  
  if (!aiToolDoc) {
    // 优化：使用统一的错误格式
    throw new AppError(`工具 ${toolKey} 不存在，请先在管理后台创建该工具`, 404, ERROR_CODES.NOT_FOUND);
  }

  // 优化：只查询需要的字段
  const userDoc = await User.findById(userId).select('is_active username');
  if (!userDoc) {
    // 优化：使用统一的错误格式
    throw new AppError('用户不存在', 404, ERROR_CODES.NOT_FOUND);
  }

  // 检查用户状态
  if (!userDoc.is_active) {
    throw new Error('账户已被封禁，无法使用生图服务');
  }

  // 获取生成数量（优先使用 n，如果没有则使用 quantity 向后兼容，默认为1）
  const options = body.options || {};
  const imageCount = options.n !== undefined ? parseInt(options.n) : (options.quantity !== undefined ? parseInt(options.quantity) : (options['数量'] ? parseInt(options['数量']) : 1));
  // 确保 imageCount 是有效的数字，至少为1
  const validImageCount = isNaN(imageCount) || imageCount < 1 ? 1 : imageCount;

  // 根据选择的质量计算单张图片的积分消耗
  const quality = options.quality || options['质量'] || '标准版';
  const qualityCredits = aiToolDoc.config?.quality_credits?.[quality];
  const singleImageCreditCost = qualityCredits !== undefined && qualityCredits !== null 
    ? qualityCredits 
    : aiToolDoc.credit_cost;
  
  // 计算总积分消耗：单张积分 × 生成张数
  const actualCreditCost = singleImageCreditCost * validImageCount;

  // 检查积分：使用 getAvailableCredits 确保冻结的订阅积分不能被使用
  const availableCredits = await CreditService.getAvailableCredits(userId);
  if (availableCredits < actualCreditCost) {
    // 检查是否有冻结积分，提供更详细的错误信息
    // 优化：使用 .lean() 和 .select() 提高查询性能
    const frozenCredits = await UserCredit.find({
      user_id: userId,
      credit_status: 'frozen',
      points: { $gt: 0 }
    })
    .select('points credit_status')
    .lean();
    const totalFrozen = frozenCredits.reduce((sum, credit) => sum + credit.points, 0);
    
    if (totalFrozen > 0) {
      throw new Error(`积分被冻结，无法使用。可用积分：${availableCredits}，冻结积分：${totalFrozen}`);
    }
    throw new Error(`积分不足，需要 ${actualCreditCost}（${quality}质量 × ${validImageCount}张），可用 ${availableCredits}`);
  }

  // 使用HTTP API配置生成图片
  return await generateAIImage({ toolKey, userId, body, files, aiToolDoc });
};

/**
 * 构建用户资产文档
 * @param {Array} savedImages - 已保存的图片数组
 * @param {Object} generationRecord - 生成记录
 * @param {string} toolKey - 工具标识
 * @returns {Array} 用户资产文档数组
 */
const buildUserAssetDocuments = (savedImages, generationRecord, toolKey) => {
  return savedImages.map((image) => ({
    generation_id: generationRecord._id,
    tool_key: toolKey,
    file_path: image.filePath,
    file_name: image.fileName,
    public_url: image.publicUrl,
    mime_type: image.mimeType,
    created_at: new Date()
  }));
};

module.exports = {
  generateAIImage,
  generateWithTool,
  buildUserAssetDocuments
};

