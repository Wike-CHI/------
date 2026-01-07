/**
 * API调用模块
 * 处理API密钥获取、HTTP API调用、异步任务处理
 */

const ApiKey = require('../../models/ApiKey');
const { AppError, ERROR_CODES } = require('../../utils/errorHandler');
const httpApiService = require('../httpApiService');
const { identifyPlatform, getPlatformKeyByEndpoint } = require('../../config/platformConfig');
const { pollDashScopeTask } = require('./dashscopeService');
const { DEFAULT_API_TIMEOUT_MS, isProduction, isDebugMode } = require('./constants');

/**
 * 获取API密钥
 * @param {Object} toolModelConfig - 工具模型配置
 * @param {string} apiEndpoint - API端点
 * @param {Object} aiToolDoc - 工具文档
 * @param {string} toolKey - 工具标识
 * @returns {Promise<string>} API密钥
 */
const getApiKey = async (toolModelConfig, apiEndpoint, aiToolDoc, toolKey) => {
  let apiKey = null;
  const apiKeyId = toolModelConfig.apiConfig?.api_key_id || toolModelConfig.model?.api_config?.api_key_id;
  
  // 方案1：优先从数据库的 ApiKey 模型读取（向后兼容）
  if (apiKeyId) {
    const keyDoc = await ApiKey.findById(apiKeyId).select('is_active encrypted_key iv authTag');
    if (keyDoc && keyDoc.is_active) {
      apiKey = keyDoc.getDecryptedKey();
    }
  }
  
  // 方案2：如果数据库中没有，根据 endpoint URL 从环境变量读取
  if (!apiKey && apiEndpoint) {
    const platformKey = getPlatformKeyByEndpoint(apiEndpoint);
    if (platformKey) {
      apiKey = platformKey;
    }
  }
  
  // 验证密钥格式
  if (apiKey) {
    if (typeof apiKey !== 'string' || apiKey.trim() === '') {
      apiKey = null;
    } else {
      apiKey = apiKey.trim();
    }
  }
  
  // 如果仍然没有密钥，抛出错误
  if (!apiKey) {
    const toolIdentifier = aiToolDoc?.identifier || toolKey;
    const hasBinding = toolModelConfig.binding && toolModelConfig.model;
    if (hasBinding) {
      throw new AppError(
        `工具 ${toolIdentifier} 的绑定模型未配置API密钥，请在"AI模型管理"中配置模型的API密钥，或在 .env 文件中配置平台密钥`,
        400,
        ERROR_CODES.VALIDATION_ERROR
      );
    } else {
      throw new AppError(
        `工具 ${toolIdentifier} 未绑定模型且未配置API密钥，请先在"模型管理"标签页中绑定模型，或在 .env 文件中配置平台密钥`,
        400,
        ERROR_CODES.VALIDATION_ERROR
      );
    }
  }
  
  return apiKey;
};

/**
 * 调用HTTP API
 * @param {Object} params - 调用参数
 * @param {Object} params.toolDocWithConfig - 工具文档配置
 * @param {Object} params.businessParams - 业务参数
 * @param {string} params.apiKey - API密钥
 * @param {string} params.apiEndpoint - API端点
 * @param {Object} params.apiConfig - API配置
 * @returns {Promise<Object>} API响应结果
 */
const callHttpApi = async ({ toolDocWithConfig, businessParams, apiKey, apiEndpoint, apiConfig }) => {
  // 🔒 修复：确保超时配置正确传递
  // 优先级：apiConfig.timeout > DEFAULT_API_TIMEOUT_MS
  // 注意：如果 apiConfig.timeout 是 0 或 false，应该使用默认值，所以需要检查 undefined/null
  const timeout = (apiConfig?.timeout !== undefined && apiConfig?.timeout !== null) 
    ? apiConfig.timeout 
    : DEFAULT_API_TIMEOUT_MS;
  
  // 调试：记录超时配置
  if (!isProduction || isDebugMode) {
    console.log(`⏰ [超时配置] 工具 "${toolDocWithConfig?.identifier || '未知'}" 超时设置:`, {
      apiConfigTimeout: apiConfig?.timeout,
      defaultTimeout: DEFAULT_API_TIMEOUT_MS,
      finalTimeout: timeout,
      apiEndpoint: apiEndpoint ? apiEndpoint.substring(0, 50) + '...' : '未配置'
    });
  }
  
  const apiResult = await httpApiService.callApi(toolDocWithConfig, businessParams, apiKey, {
    apiEndpoint: apiEndpoint,
    timeout: timeout,
    headers: apiConfig?.headers || { 'Content-Type': 'application/json' }
  });
  
  return apiResult;
};

/**
 * 处理DashScope异步任务
 * @param {Object} apiResult - API响应结果
 * @param {string} apiEndpoint - API端点
 * @param {string} apiKey - API密钥
 * @returns {Promise<Object>} 处理后的API结果
 */
const handleDashScopeAsyncTask = async (apiResult, apiEndpoint, apiKey) => {
  let processedApiResult = apiResult;
  const platform = identifyPlatform(apiEndpoint);
  const isDashScope = platform && (platform.platform === 'dashscope.aliyuncs.com' || apiEndpoint.includes('dashscope.aliyuncs.com'));
  
  if (isDashScope && apiResult?.raw) {
    const rawResponse = apiResult.raw;
    const taskId = rawResponse?.output?.task_id;
    const taskStatus = rawResponse?.output?.task_status;
    
    if (taskId && taskStatus === 'PENDING') {
      processedApiResult = await pollDashScopeTask(taskId, apiKey);
    }
  }
  
  return processedApiResult;
};

module.exports = {
  getApiKey,
  callHttpApi,
  handleDashScopeAsyncTask
};

