/**
 * 通用HTTP API调用服务
 * 使用可视化参数映射配置，动态构建HTTP请求体
 */

const axios = require('axios');
const httpRequestBuilder = require('./httpRequestBuilder');
const { safeStringify, sanitizeHeaders } = require('../utils/safeHelpers');
const logger = require('../utils/logger');

// 优化：缓存环境变量，避免重复读取
const NODE_ENV = process.env.NODE_ENV || 'development';
const isProduction = NODE_ENV === 'production';
const isDebugMode = process.env.DEBUG === 'true' || process.env.LOG_LEVEL === 'debug';

// 常量定义：提取魔法数字
const DEFAULT_API_TIMEOUT = 60000; // 默认API超时时间（60秒）
const REQUEST_BODY_PREVIEW_MAX_LENGTH = 2000; // 请求体预览最大长度
const ERROR_DATA_PREVIEW_MAX_LENGTH = 500; // 错误数据预览最大长度
const GENERATION_CONFIG_PREVIEW_MAX_LENGTH = 500; // 生成配置预览最大长度
const ENDPOINT_PREVIEW_LENGTH = 60; // 端点预览长度
const ENDPOINT_LOG_PREVIEW_LENGTH = 50; // 端点日志预览长度

class HttpApiService {
  /**
   * 调用HTTP API
   * @param {Object} toolDoc - 工具文档（包含配置）
   * @param {Object} businessParams - 业务参数
   * @param {String} apiKey - API密钥
   * @param {Object} options - 额外选项（如超时时间等）
   * @returns {Promise<Object>} API响应
   */
  async callApi(toolDoc, businessParams = {}, apiKey = null, options = {}) {
    // 配置隔离验证：确保每次调用都使用传入的工具配置，不会读取全局配置
    // 在 try 块外定义所有变量，确保在 catch 块中也可用
    const toolIdentifier = toolDoc?.identifier || toolDoc?._id?.toString() || businessParams?.tool_identifier || '未知工具';
    // 在 try 块外初始化 apiEndpoint 和 timeout，提供默认值以避免 catch 块中未定义
    let apiEndpoint = options.apiEndpoint || '';
    const timeout = options.timeout || DEFAULT_API_TIMEOUT;
    
    try {
      
      // 验证工具配置完整性
      if (!toolDoc) {
        throw new Error(`工具配置缺失：未提供工具文档`);
      }
      
      // 检查是否配置了参数映射
      const hasRequestStruct = toolDoc?.config?.request_struct;
      
      if (!hasRequestStruct) {
        throw new Error(`工具 ${toolIdentifier} 未配置请求体结构模板（request_struct），无法使用HTTP API调用`);
      }

      // 获取API端点（从模型配置中获取，通过 options 传入）
      apiEndpoint = options.apiEndpoint || '';
      if (!apiEndpoint) {
        throw new Error(`工具 ${toolIdentifier} 的API端点未配置，请在"AI模型管理"中配置绑定模型的 API endpoint`);
      }
      
      // 处理 endpoint URL 中的 {key} 占位符（如果存在）
      // 注意：对于 Gemini API，key 应该通过请求头传递，而不是路径参数
      // 但如果配置中包含了 {key}，这里会替换它（向后兼容）
      if (apiEndpoint && typeof apiEndpoint === 'string' && apiEndpoint.includes('{key}')) {
        if (apiKey) {
          // 使用 encodeURIComponent 确保 API key 中的特殊字符被正确编码
          // 但只编码 key 本身，不编码整个 URL（因为 URL 结构应该已经正确）
          const encodedKey = encodeURIComponent(apiKey);
          apiEndpoint = apiEndpoint.replace(/{key}/g, encodedKey);
          console.log(`⚠️ [endpoint修复] 检测到 endpoint 中包含 {key} 占位符，已替换为 API key（已编码）`);
        } else {
          console.error(`❌ [endpoint错误] endpoint 中包含 {key} 占位符，但未提供 API key`);
          throw new Error('API端点路径中包含 {key} 占位符，但未提供 API 密钥');
        }
      }
      
      // 验证API密钥（如果提供了）
      // 优化：生产环境减少详细日志
      if (!isProduction || isDebugMode) {
        // 调试：立即记录 apiKey 的值（在最早的位置）
        console.log(`🔍 [httpApiService] 接收到的配置:`, {
          hasApiKey: !!apiKey,
          apiKeyType: typeof apiKey,
          apiKeyLength: apiKey ? apiKey.length : 0,
          apiKeyValue: apiKey ? (apiKey.length > 50 ? `${apiKey.substring(0, 20)}...${apiKey.substring(apiKey.length - 10)}` : apiKey) : 'null',
          endpoint: apiEndpoint,
          endpointLength: apiEndpoint ? apiEndpoint.length : 0,
          hasKeyPlaceholder: apiEndpoint && typeof apiEndpoint === 'string' ? apiEndpoint.includes('{key}') : false
        });
      }
      
      if (!apiKey && !options.skipApiKeyCheck) {
        console.warn(`⚠️ 工具 ${toolIdentifier} 未提供API密钥，某些API可能需要认证`);
      }
      
      // 优化：生产环境只记录关键信息，调试模式记录详细信息
      if (!isProduction || isDebugMode) {
        console.log(`🔧 [工具隔离] 工具 "${toolIdentifier}" 使用独立配置:`, {
          apiEndpoint: apiEndpoint.substring(0, ENDPOINT_LOG_PREVIEW_LENGTH) + '...',
          hasRequestStruct: !!hasRequestStruct,
          hasApiKey: !!apiKey,
          requestStructLength: typeof hasRequestStruct === 'string' ? hasRequestStruct.length : 'object'
        });
      }

      // 1. 使用httpRequestBuilder构建请求体（传递apiKey用于替换{key}占位符）
      // 注意：每个工具使用自己的 request_struct 配置，完全隔离
      const requestBody = httpRequestBuilder.buildRequest(toolDoc, businessParams, apiKey);
      
      // 验证请求体格式
      if (typeof requestBody === 'string') {
        console.error(`❌ 工具 ${toolIdentifier} 构建的请求体是字符串格式，应该是对象:`, requestBody.substring(0, 200));
        throw new Error('请求体格式错误：构建的请求体是字符串而不是对象');
      }
      if (!requestBody || typeof requestBody !== 'object') {
        console.error(`❌ 工具 ${toolIdentifier} 构建的请求体格式错误:`, typeof requestBody, requestBody);
        throw new Error('请求体格式错误：构建的请求体不是有效对象');
      }
      
      // 优化：生产环境减少详细日志
      if (!isProduction || isDebugMode) {
        console.log(`📤 [工具隔离] 工具 "${toolIdentifier}" 准备发送HTTP请求:`, {
          url: apiEndpoint.substring(0, ENDPOINT_LOG_PREVIEW_LENGTH) + '...',
          requestBodyType: typeof requestBody,
          requestBodyKeys: Object.keys(requestBody),
          hasContent: !!requestBody.messages?.[0]?.content,
          contentType: Array.isArray(requestBody.messages?.[0]?.content) ? 'array' : typeof requestBody.messages?.[0]?.content,
          contentLength: Array.isArray(requestBody.messages?.[0]?.content) ? requestBody.messages[0].content.length : (typeof requestBody.messages?.[0]?.content === 'string' ? requestBody.messages[0].content.length : 0),
          contentPreview: Array.isArray(requestBody.messages?.[0]?.content) 
          ? requestBody.messages[0].content.map(item => ({ type: item.type, hasText: !!item.text, hasImageUrl: !!item.image_url }))
          : (typeof requestBody.messages?.[0]?.content === 'string' ? requestBody.messages[0].content.substring(0, 100) : 'N/A')
        });
      }

      // 3. 构建请求头
      // 重要：在请求头中添加工具ID和用户ID，避免参数污染
      // 优先级：用户自定义 headers > 平台配置 > 工具配置 > 默认配置
      const headers = {
        'Content-Type': 'application/json',
        // 添加工具和用户标识到请求头，避免参数污染
        'X-Tool-ID': businessParams.tool_id || businessParams.tool_identifier || toolIdentifier,
        'X-User-ID': businessParams.user_id || '',
      };

      // 如果提供了API密钥，添加到请求头
      if (apiKey) {
        // 优化：添加日志条件判断
        if (!isProduction || isDebugMode) {
          console.log(`🔍 [请求头] API密钥检查:`, {
            hasApiKey: !!apiKey,
            apiKeyType: typeof apiKey,
            apiKeyLength: apiKey ? apiKey.length : 0,
            apiKeyPreview: apiKey ? `${apiKey.substring(0, 20)}...` : 'null',
            apiKeyEnd: apiKey && apiKey.length > 20 ? `...${apiKey.substring(apiKey.length - 10)}` : apiKey,
            endpoint: apiEndpoint?.substring(0, 50)
          });
        }
        
        // 验证 apiKey 格式
        if (typeof apiKey !== 'string' || apiKey.trim() === '') {
          console.error(`❌ [请求头] API密钥格式无效:`, {
            apiKeyType: typeof apiKey,
            apiKeyValue: apiKey,
            apiKeyLength: apiKey ? apiKey.length : 0
          });
          throw new Error('API密钥格式无效：密钥不能为空');
        }
        
        // 优先级：用户自定义 headers（模型配置/绑定配置） > 平台配置映射 > 默认配置
        // 注意：现在采用工具绑定模型模式，headers 从模型配置（model.api_config.headers）中获取
        // 工具绑定配置（binding.http_config_override.headers 或 binding.custom_http_config.headers）可以覆盖模型配置
        const { buildPlatformHeaders } = require('../config/platformConfig');
        
        // 检查用户是否在自定义 headers 中已经设置了认证相关的 header
        const userHeaders = options.headers || {};
        const hasUserAuthHeader = userHeaders['Authorization'] || 
                                  userHeaders['authorization'] || 
                                  userHeaders['X-API-Key'] || 
                                  userHeaders['x-api-key'] ||
                                  Object.keys(userHeaders).some(key => 
                                    key.toLowerCase().includes('api') && key.toLowerCase().includes('key')
                                  );
        
        // 方案1：尝试使用平台配置映射（根据 endpoint URL 自动识别平台）
        // 但只有在管理员没有自定义认证 header 时才使用平台配置（作为辅助）
        // 注意：现在采用工具绑定模型模式，headers 应该完全由管理员在模型配置中定义
        const platformHeaders = buildPlatformHeaders(apiEndpoint, apiKey);
        if (platformHeaders && Object.keys(platformHeaders).length > 0 && !hasUserAuthHeader) {
          // 使用平台配置的请求头格式（但不会覆盖管理员自定义的 headers）
          // 这只是一个辅助功能，帮助管理员快速配置常见平台
          Object.assign(headers, platformHeaders);
          // 优化：添加日志条件判断
          if (!isProduction || isDebugMode) {
            console.log(`✅ [请求头] 使用平台配置映射（辅助）:`, {
              headers: Object.keys(platformHeaders),
              headerValuePreview: Object.values(platformHeaders)[0]?.substring(0, 30) + '...'
            });
          }
        } else if (!hasUserAuthHeader) {
          // 方案2：如果平台无法识别，且管理员没有配置认证 header，不自动添加
          // 完全由管理员在模型配置中定义 headers，包括认证方式
          // 如果管理员没有配置，系统不会自动添加认证 header，需要管理员手动配置
          console.warn(`⚠️ [请求头] 平台无法识别，且管理员未配置认证 header。请在"AI模型管理"中配置模型的 headers，包括认证方式（如 Authorization: Bearer YOUR_KEY）`);
        } else {
          // 优化：添加日志条件判断
          if (!isProduction || isDebugMode) {
            console.log(`✅ [请求头] 检测到管理员自定义认证 header，跳过平台配置的自动认证`);
          }
        }
      } else {
        console.warn(`⚠️ [请求头] 未提供API密钥，某些API可能需要认证`);
      }
      
      // 最后合并用户自定义的 headers（最高优先级，会覆盖平台配置）
      // headers 来源：模型配置（model.api_config.headers）或工具绑定配置（binding.http_config_override.headers / binding.custom_http_config.headers）
      // 这样可以确保管理员在"AI模型管理"中配置的自定义 headers 能够生效
      // 注意：如果用户 headers 中包含了认证 header，它会覆盖系统自动添加的认证 header（这是预期的行为）
      if (options.headers && typeof options.headers === 'object' && Object.keys(options.headers).length > 0) {
        // 合并用户自定义 headers，但保留系统添加的基础 headers（如 X-Tool-ID, X-User-ID）
        // 用户 headers 会覆盖平台配置和工具配置的 headers，包括认证 header（如果用户配置了）
        Object.assign(headers, options.headers);
        // 优化：添加日志条件判断
        if (!isProduction || isDebugMode) {
          console.log(`✅ [请求头] 应用用户自定义 headers:`, {
            headerKeys: Object.keys(options.headers),
            hasAuthHeader: !!(options.headers['Authorization'] || options.headers['authorization'] || options.headers['X-API-Key'] || options.headers['x-api-key']),
            totalHeaders: Object.keys(headers).length
          });
        }
      }

      // 4. 发送HTTP请求（使用工具自己的API端点，完全隔离）
      // timeout 已在函数顶部定义，这里确保值是最新的
      
      // 优化：生产环境只记录关键信息，调试模式记录详细信息
      if (!isProduction || isDebugMode) {
        console.log(`🚀 [工具隔离] 工具 "${toolIdentifier}" 发送请求到独立端点:`, apiEndpoint.substring(0, ENDPOINT_PREVIEW_LENGTH) + '...');
        
        // 优化：使用工具函数 safeStringify
        const requestBodyPreview = safeStringify(requestBody, REQUEST_BODY_PREVIEW_MAX_LENGTH);
        console.log(`📤 [请求体调试] 实际发送的请求体:`, requestBodyPreview);
        console.log(`📤 [请求体调试] 请求体大小: ${JSON.stringify(requestBody).length} 字符`);
        console.log(`📤 [请求体调试] generationConfig:`, requestBody.generationConfig ? safeStringify(requestBody.generationConfig, GENERATION_CONFIG_PREVIEW_MAX_LENGTH) : '未找到');
        console.log(`📤 [请求体调试] generation_config:`, requestBody.generation_config ? safeStringify(requestBody.generation_config, GENERATION_CONFIG_PREVIEW_MAX_LENGTH) : '未找到');
        console.log(`📤 [请求体调试] imageSize:`, requestBody.generationConfig?.imageSize || requestBody.generationConfig?.imageConfig?.imageSize || requestBody.image_config?.imageSize || requestBody.image_config?.image_size || requestBody.generation_config?.image_size || requestBody.generation_config?.imageConfig?.imageSize || '未找到');
        // 检查 temperature 参数（可能在多个位置）
        const temperatureValue = requestBody.temperature 
          || requestBody.generationConfig?.temperature 
          || requestBody.generation_config?.temperature
          || requestBody.parameters?.temperature
          || requestBody.config?.temperature
          || (requestBody.generationConfig?.imageConfig?.temperature)
          || (requestBody.generation_config?.imageConfig?.temperature);
        console.log(`📤 [请求体调试] temperature:`, temperatureValue !== undefined ? `${temperatureValue} (类型: ${typeof temperatureValue})` : '未找到');
        if (temperatureValue !== undefined) {
          console.log(`📤 [请求体调试] temperature 位置:`, 
            requestBody.temperature ? '根级别' :
            requestBody.generationConfig?.temperature ? 'generationConfig' :
            requestBody.generation_config?.temperature ? 'generation_config' :
            requestBody.parameters?.temperature ? 'parameters' :
            requestBody.config?.temperature ? 'config' :
            (requestBody.generationConfig?.imageConfig?.temperature || requestBody.generation_config?.imageConfig?.temperature) ? 'generationConfig/generation_config.imageConfig' :
            '未知位置'
          );
        }
        console.log(`📤 [请求体调试] messages[0].content 类型:`, Array.isArray(requestBody.messages?.[0]?.content) ? 'array' : typeof requestBody.messages?.[0]?.content);
        if (Array.isArray(requestBody.messages?.[0]?.content)) {
          console.log(`📤 [请求体调试] messages[0].content 长度:`, requestBody.messages[0].content.length);
          console.log(`📤 [请求体调试] messages[0].content 内容:`, requestBody.messages[0].content.map(item => ({
            type: item.type,
            hasText: !!item.text,
            hasImageUrl: !!item.image_url,
            imageUrlPreview: item.image_url?.url ? item.image_url.url.substring(0, 50) + '...' : null
          })));
        } else if (typeof requestBody.messages?.[0]?.content === 'string') {
          console.log(`📤 [请求体调试] messages[0].content 字符串长度:`, requestBody.messages[0].content.length);
          console.log(`📤 [请求体调试] messages[0].content 字符串预览:`, requestBody.messages[0].content.substring(0, 200));
        }
        
        // 优化：使用工具函数 sanitizeHeaders
        const headersForLog = sanitizeHeaders(headers);
        console.log(`🔍 [请求头] 实际发送的请求头:`, headersForLog);
      } else {
        // 生产环境只记录关键信息
        console.log(`🚀 [API请求] 工具 "${toolIdentifier}" 发送请求到: ${apiEndpoint.substring(0, ENDPOINT_LOG_PREVIEW_LENGTH)}...`);
      }
      
      // 🔒 修复：添加详细的请求和响应日志
      console.log(`📤 [API请求] 准备发送请求到: ${apiEndpoint ? apiEndpoint.substring(0, 60) + '...' : '(未配置)'}`);
      console.log(`⏰ [API请求] 超时设置: ${timeout}ms`);
      
      const response = await axios({
        method: options.method || 'POST',
        url: apiEndpoint, // 使用工具自己的API端点
        data: requestBody,
        headers,
        timeout
      });
      
      // 🔒 修复：立即记录响应接收情况
      console.log(`✅ [API响应] 收到响应:`, {
        status: response.status,
        statusText: response.statusText,
        hasData: !!response.data,
        dataType: typeof response.data,
        dataKeys: response.data && typeof response.data === 'object' ? Object.keys(response.data) : 'N/A'
      });
      
      // 优化：生产环境减少详细日志
      if (!isProduction || isDebugMode) {
        console.log(`✅ [工具隔离] 工具 "${toolIdentifier}" 收到响应:`, {
          status: response.status,
          statusText: response.statusText
        });
      } else {
        console.log(`✅ [API响应] 工具 "${toolIdentifier}" 成功: ${response.status}`);
      }

      // 5. 统一化响应格式
      console.log(`🔄 [响应处理] 开始统一化响应格式...`);
      const responseMapping = toolDoc.config?.response_mapping;
      console.log(`🔄 [响应处理] 响应映射配置:`, responseMapping ? JSON.stringify(responseMapping) : '未配置');
      
      let normalizedResponse;
      try {
        normalizedResponse = httpRequestBuilder.normalizeResponse(
          response.data,
          responseMapping
        );
        
        console.log(`✅ [响应处理] 响应统一化完成:`, {
          success: normalizedResponse?.success,
          hasImages: !!(normalizedResponse?.data?.images && normalizedResponse.data.images.length > 0),
          imageCount: normalizedResponse?.data?.images?.length || 0
        });
      } catch (normalizeError) {
        console.error(`❌ [响应处理] 统一化响应格式失败:`, {
          error: normalizeError.message,
          stack: normalizeError.stack,
          responseDataPreview: JSON.stringify(response.data).substring(0, 500)
        });
        // 如果统一化失败，返回原始响应
        normalizedResponse = response.data;
      }

      console.log(`📤 [API返回] 准备返回处理后的响应...`);
      const result = {
        success: true,
        data: normalizedResponse,
        raw: response.data, // 保留原始响应用于调试
        status: response.status,
        headers: response.headers
      };
      console.log(`✅ [API返回] 响应已返回，success: ${result.success}`);
      
      return result;
    } catch (error) {
      console.error('❌ HTTP API调用失败:', error.message);
      
      // 处理axios错误
      if (error.response) {
        // 服务器返回了错误响应
        const errorData = error.response.data;
        const responseMapping = toolDoc?.config?.response_mapping;
        
        // 调试：打印完整的错误响应
        console.error('🔍 [错误响应] 完整的错误信息:', {
          status: error.response.status,
          statusText: error.response.statusText,
          headers: error.response.headers,
          data: errorData,
          dataType: typeof errorData,
          dataString: typeof errorData === 'string' ? errorData : safeStringify(errorData, 1000)
        });
        
        // 尝试从响应中提取错误信息
        let errorMessage = 'API调用失败';
        if (responseMapping?.error_path) {
          const errorPath = httpRequestBuilder.getNestedValue(errorData, responseMapping.error_path);
          if (errorPath) {
            errorMessage = errorPath;
          }
        } else if (errorData?.error?.message) {
          errorMessage = errorData.error.message;
        } else if (errorData?.message) {
          errorMessage = errorData.message;
        } else if (typeof errorData === 'string') {
          errorMessage = errorData;
        }

        // 改进错误信息：添加详细日志便于排查
        console.error('❌ [API调用失败] 服务器返回错误响应:', {
          toolIdentifier,
          apiEndpoint: apiEndpoint ? apiEndpoint.substring(0, ENDPOINT_PREVIEW_LENGTH) + '...' : '(未配置)',
          status: error.response.status,
          statusText: error.response.statusText,
          errorMessage: errorMessage,
          errorData: typeof errorData === 'object' ? safeStringify(errorData, ERROR_DATA_PREVIEW_MAX_LENGTH) : errorData
        });
        
        throw new Error(`API调用失败 (${error.response.status}): ${errorMessage}。工具: "${toolIdentifier}"`);
      } else if (error.request) {
        // 请求已发送但没有收到响应（超时或网络错误）
        const timeoutInfo = error.code === 'ECONNABORTED' 
          ? `请求超时（${timeout}ms）`
          : error.code === 'ETIMEDOUT'
          ? '连接超时'
          : error.code === 'ECONNREFUSED'
          ? '连接被拒绝'
          : error.code === 'ENOTFOUND'
          ? 'DNS解析失败'
          : error.code === 'ECONNRESET'
          ? '连接被重置'
          : '网络错误';
        
        console.error('❌ [API超时/网络错误] 详细信息:', {
          toolIdentifier,
          apiEndpoint: apiEndpoint ? apiEndpoint.substring(0, ENDPOINT_PREVIEW_LENGTH) + '...' : '(未配置)',
          errorCode: error.code,
          errorMessage: error.message,
          timeout: timeout,
          timeoutInfo
        });
        
        throw new Error(`API调用失败（${timeoutInfo}）：工具 "${toolIdentifier}" 请求超时或网络错误，请检查网络连接或联系管理员`);
      } else {
        // 请求配置错误
        console.error('❌ [API配置错误] 详细信息:', {
          toolIdentifier,
          apiEndpoint: apiEndpoint ? apiEndpoint.substring(0, ENDPOINT_PREVIEW_LENGTH) + '...' : '(未配置)',
          errorMessage: error.message,
          errorStack: error.stack
        });
        throw new Error(`API调用配置错误（工具 "${toolIdentifier}"）：${error.message}`);
      }
    }
  }

  /**
   * 验证工具配置是否完整
   * @param {Object} toolDoc - 工具文档
   * @returns {Object} 验证结果 { valid: boolean, errors: string[] }
   */
  validateToolConfig(toolDoc) {
    const errors = [];

    if (!toolDoc?.config?.request_struct) {
      errors.push('缺少请求体结构模板（request_struct）');
    }

    // 验证请求体结构是否为有效的JSON
    if (toolDoc?.config?.request_struct) {
      try {
        const struct = toolDoc.config.request_struct;
        if (typeof struct === 'string') {
          JSON.parse(struct);
        }
      } catch (error) {
        errors.push(`请求体结构模板格式错误: ${error.message}`);
      }
    }

    // 验证参数映射配置
    if (toolDoc?.config?.extra_params_mapping) {
      const mappings = toolDoc.config.extra_params_mapping;
      if (!Array.isArray(mappings)) {
        errors.push('参数映射配置（extra_params_mapping）必须是数组');
      } else {
        mappings.forEach((mapping, index) => {
          if (!mapping.business_param) {
            errors.push(`参数映射 ${index + 1} 缺少业务参数名（business_param）`);
          }
          if (!mapping.vendor_param) {
            errors.push(`参数映射 ${index + 1} 缺少厂商参数路径（vendor_param）`);
          }
        });
      }
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }
}

module.exports = new HttpApiService();

