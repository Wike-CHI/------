/**
 * 生成记录管理模块
 * 处理生成记录的创建、保存和统计更新
 */

const AIGeneration = require('../../models/AIGeneration');
const AiModel = require('../../models/AiModel');
const logger = require('../../utils/logger');

/**
 * 创建生成记录
 * @param {Object} params - 创建参数
 * @param {string} params.userId - 用户ID
 * @param {Object} params.aiToolDoc - 工具文档
 * @param {string} params.toolKey - 工具标识
 * @param {string} params.finalPrompt - 最终提示词
 * @param {Array} params.images - 输入图片数组
 * @param {Object} params.options - 选项
 * @param {Object} params.businessParams - 业务参数
 * @param {Array} params.savedImages - 已保存的图片数组
 * @param {number} params.actualCreditCost - 实际积分成本
 * @param {string} params.creditDeductionStatus - 扣费状态：'success' | 'pending' | 'failed'
 * @param {string} params.creditDeductionError - 扣费错误信息
 * @returns {Promise<Object>} 生成记录文档
 */
const createGenerationRecord = async ({
  userId,
  aiToolDoc,
  toolKey,
  finalPrompt,
  images,
  options,
  businessParams,
  savedImages,
  actualCreditCost,
  creditDeductionStatus = 'success',
  creditDeductionError = null,
  session = null
}) => {
  // 限制 input_data 的大小，避免 BSON 16MB 限制
  const sanitizedInputData = {
    prompt: finalPrompt,
    images_count: images ? images.length : 0,
    options: options,
    business_params: {
      prompt: businessParams.prompt,
      template_prompt: businessParams.template_prompt,
      user_prompt: businessParams.user_prompt,
      n: businessParams.n,
      aspectRatio: businessParams.aspectRatio,
      tool_id: businessParams.tool_id,
      tool_identifier: businessParams.tool_identifier,
      user_id: businessParams.user_id,
      content_count: businessParams.content ? businessParams.content.length : 0,
      has_images: !!(businessParams.image || businessParams.mainImage),
      image_count: images ? images.length : 0
    }
  };

  const generationRecord = new AIGeneration({
    user_id: userId,
    tool_id: aiToolDoc._id,
    tool_key: toolKey,
    input_data: sanitizedInputData,
    output_data: {
      images: savedImages
    },
    status: 'completed',
    credits_used: actualCreditCost,
    total_credits_charged: actualCreditCost,
    credit_deduction_status: creditDeductionStatus,
    credit_deduction_error: creditDeductionError,
    credit_deduction_retry_count: 0,
    processing_time: 0,
    created_at: new Date()
  });
  
  const saveOptions = session ? { session } : {};
  
  try {
    await generationRecord.save(saveOptions);
  } catch (saveError) {
    // 如果保存失败（可能是 BSON 大小限制），尝试保存简化版本
    if (saveError.message && saveError.message.includes('offset') && saveError.message.includes('out of range')) {
      generationRecord.input_data = {
        prompt: finalPrompt,
        images_count: images ? images.length : 0,
        options: options,
        business_params: {
          prompt: businessParams.prompt,
          n: businessParams.n,
          tool_id: businessParams.tool_id,
          user_id: businessParams.user_id
        }
      };
      await generationRecord.save(saveOptions);
    } else {
      throw saveError;
    }
  }
  
  return generationRecord;
};

/**
 * 更新工具和模型使用统计
 * @param {Object} params - 更新参数
 * @param {Object} params.aiToolDoc - 工具文档
 * @param {Object} params.toolModelConfig - 工具模型配置
 * @param {boolean} params.success - 是否成功
 * @returns {Promise<void>}
 */
const updateUsageStats = async ({ aiToolDoc, toolModelConfig, success = true }) => {
  // 更新工具使用统计
  if (aiToolDoc && typeof aiToolDoc.incrementUsage === 'function') {
    try {
      await aiToolDoc.incrementUsage();
    } catch (error) {
      logger.warn('更新工具使用统计失败:', error.message);
    }
  }
  
  // 更新AI模型使用统计（如果绑定了模型）
  if (toolModelConfig && toolModelConfig.model) {
    try {
      let modelDoc = toolModelConfig.model;
      if (!modelDoc.save || !modelDoc.incrementUsage) {
        // 如果不是 Mongoose 文档，重新查询
        modelDoc = await AiModel.findById(toolModelConfig.model._id || toolModelConfig.model.id)
          .select('_id name identifier usage_count');
      }
      
      if (modelDoc) {
        // 更新使用次数
        await modelDoc.incrementUsage();
        // 更新成功率
        if (typeof modelDoc.updateSuccessRate === 'function') {
          await modelDoc.updateSuccessRate(success);
        }
      }
    } catch (modelUpdateError) {
      logger.warn('更新AI模型统计失败:', modelUpdateError.message);
    }
  }
};

/**
 * 创建失败记录
 * @param {Object} params - 创建参数
 * @param {string} params.userId - 用户ID
 * @param {Object} params.aiToolDoc - 工具文档
 * @param {string} params.toolKey - 工具标识
 * @param {string} params.finalPrompt - 最终提示词
 * @param {Array} params.files - 输入文件
 * @param {Object} params.options - 选项
 * @param {number} params.actualCreditCost - 实际积分成本
 * @param {string} params.errorMessage - 错误消息
 * @returns {Promise<Object>} 失败记录文档
 */
const createFailedRecord = async ({
  userId,
  aiToolDoc,
  toolKey,
  finalPrompt,
  files,
  options,
  actualCreditCost,
  errorMessage
}) => {
  const failedRecord = new AIGeneration({
    user_id: userId,
    tool_id: aiToolDoc?._id,
    tool_key: toolKey,
    input_data: {
      prompt: finalPrompt || '',
      images_count: files ? files.length : 0,
      options: options || {},
      error: '生成失败'
    },
    output_data: null,
    status: 'failed',
    credits_used: actualCreditCost || 0,
    total_credits_charged: actualCreditCost || 0,
    error_message: errorMessage || 'AI生成失败',
    processing_time: 0,
    created_at: new Date()
  });
  
  try {
    await failedRecord.save();
  } catch (saveError) {
    // 即使保存失败记录失败，也不影响错误抛出
    logger.warn('保存失败记录失败:', saveError.message);
  }
  
  return failedRecord;
};

module.exports = {
  createGenerationRecord,
  updateUsageStats,
  createFailedRecord
};

