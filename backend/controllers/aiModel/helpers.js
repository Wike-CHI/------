/**
 * AI模型控制器共享辅助函数
 * 包含：API密钥处理、缓存管理、参数清理、响应头设置等
 */

const ApiKey = require('../../models/ApiKey');
const AdminUser = require('../../models/AdminUser');
const CacheService = require('../../services/cacheService');
const logger = require('../../utils/logger');

/**
 * 清理 prompt 参数的 default_value
 * 重要：prompt 是运行时动态组合的，不应存储实际值
 * prompt 的值 = 模板提示词 + 用户提示词，在运行时动态生成，避免提示词污染
 * 
 * @param {Array} mappings - 参数映射数组
 * @returns {Array} 清理后的参数映射数组
 */
function cleanPromptDefaultValue(mappings) {
  if (!Array.isArray(mappings)) return mappings;
  return mappings.map(mapping => {
    if (mapping?.business_param === 'prompt') {
      // 确保 prompt 的 default_value 始终为 null，不存储任何提示词值
      return {
        ...mapping,
        default_value: null // 强制设置为 null，避免存储提示词值
      };
    }
    return mapping;
  });
}

/**
 * 清理模型数据中的 prompt default_value
 * 处理 image_params 和 video_params 中的参数映射
 * 
 * @param {Object} modelData - 模型数据对象
 * @returns {Object} 清理后的模型数据对象
 */
function cleanModelPromptDefaults(modelData) {
  const cleaned = { ...modelData };
  
  // 清理生图参数映射中的 prompt default_value
  if (cleaned.image_params?.param_mapping) {
    cleaned.image_params.param_mapping = cleanPromptDefaultValue(cleaned.image_params.param_mapping);
  }
  
  // 清理视频参数映射中的 prompt default_value
  if (cleaned.video_params?.param_mapping) {
    cleaned.video_params.param_mapping = cleanPromptDefaultValue(cleaned.video_params.param_mapping);
  }
  
  return cleaned;
}

/**
 * 创建新的API密钥
 * 
 * @param {Object} params - 参数对象
 * @param {String} params.plainKey - 明文密钥
 * @param {String} params.modelName - 模型名称
 * @param {String} params.modelIdentifier - 模型标识符
 * @param {String} params.vendor - 厂商名称
 * @param {String} params.userId - 用户ID（创建者）
 * @returns {Promise<Object>} 创建的API密钥对象
 */
async function createApiKey({ plainKey, modelName, modelIdentifier, vendor, userId }) {
  // 获取当前管理员用户（用于记录创建者）
  const adminUser = await AdminUser.findOne({ username: 'system' }).catch(() => null);
  
  // 创建新的API密钥
  const apiKey = new ApiKey({
    name: `${modelName || 'AI模型'} - 专用密钥`,
    service: vendor === 'openai' ? 'openai' : 'other',
    description: `${modelName || 'AI模型'}（${modelIdentifier || '未知'}）的专用API密钥`,
    encrypted_key: plainKey.trim(),
    is_active: true,
    is_default: false,
    created_by: adminUser?._id || adminUser?.id || userId
  });
  
  await apiKey.save();
  
  // 验证加密是否成功
  const savedKey = await ApiKey.findById(apiKey._id);
  if (!savedKey.iv || !savedKey.authTag) {
    throw new Error('密钥加密失败：iv或authTag未正确设置');
  }
  
  return apiKey;
}

/**
 * 更新现有的API密钥
 * 
 * @param {Object} params - 参数对象
 * @param {Object} params.existingKey - 现有的API密钥对象
 * @param {String} params.plainKey - 新的明文密钥
 * @param {String} params.userId - 用户ID（更新者）
 * @param {Object} [params.reqUser] - 请求中的用户对象（可选，优先使用）
 * @returns {Promise<Object>} 更新后的API密钥对象
 */
async function updateApiKey({ existingKey, plainKey, userId, reqUser = null }) {
  // 获取当前管理员用户（优先使用 reqUser，否则查询系统用户）
  const adminUser = reqUser || await AdminUser.findOne({ username: 'system' }).catch(() => null);
  
  // 更新密钥（pre-save hook会自动加密）
  // 清除旧的加密数据，让pre-save hook重新加密
  existingKey.encrypted_key = plainKey.trim(); // 设置为明文，pre-save hook会自动加密
  existingKey.iv = undefined; // 清除旧的iv
  existingKey.authTag = undefined; // 清除旧的authTag
  existingKey.markModified('encrypted_key'); // 标记字段已修改
  existingKey.markModified('iv'); // 标记iv已修改
  existingKey.markModified('authTag'); // 标记authTag已修改
  existingKey.updated_by = adminUser?._id || adminUser?.id || userId;
  
  // 保存并验证
  await existingKey.save();
  
  // 重新查询以验证加密是否成功
  const savedKey = await ApiKey.findById(existingKey._id);
  if (!savedKey.iv || !savedKey.authTag) {
    throw new Error('密钥加密失败：iv或authTag未正确设置');
  }
  
  return savedKey;
}

/**
 * 处理API密钥（创建或更新）
 * 统一处理创建和更新场景下的API密钥逻辑
 * 
 * @param {Object} params - 参数对象
 * @param {String} params.plainKey - 明文密钥（如果为空或null则清空）
 * @param {Object} params.modelData - 模型数据对象
 * @param {Object} [params.existingModel] - 现有模型对象（更新时提供）
 * @param {String} params.userId - 用户ID
 * @param {Boolean} params.isUpdate - 是否为更新操作
 * @param {Object} [params.reqUser] - 请求中的用户对象（可选，优先使用）
 * @returns {Promise<Object>} 返回处理后的模型数据对象，包含 api_key_id
 */
async function handleApiKey({ plainKey, modelData, existingModel = null, userId, isUpdate = false, reqUser = null }) {
  const result = { ...modelData };
  
  // 如果没有提供密钥，或者密钥为空字符串/null，则清空密钥ID
  if (!plainKey || plainKey.trim() === '' || plainKey === null) {
    if (!result.api_config) {
      result.api_config = {};
    }
    result.api_config.api_key_id = null;
    // 删除 api_key 字段，因为已经转换为 api_key_id
    delete result.api_key;
    return result;
  }
  
  // 提供密钥时的处理逻辑
  try {
    let apiKey;
    
    if (isUpdate && existingModel?.api_config?.api_key_id) {
      // 更新场景：如果模型已有关联的密钥，更新它
      const existingKey = await ApiKey.findById(existingModel.api_config.api_key_id);
      
      if (existingKey) {
        // 更新现有密钥
        apiKey = await updateApiKey({
          existingKey,
          plainKey,
          userId,
          reqUser
        });
      } else {
        // 关联的密钥不存在，创建新的
        apiKey = await createApiKey({
          plainKey,
          modelName: existingModel.name,
          modelIdentifier: existingModel.identifier,
          vendor: existingModel.vendor,
          userId,
          reqUser
        });
      }
    } else {
      // 创建场景或没有关联密钥：创建新的API密钥
      apiKey = await createApiKey({
        plainKey,
        modelName: result.name || existingModel?.name,
        modelIdentifier: result.identifier || existingModel?.identifier,
        vendor: result.vendor || existingModel?.vendor,
        userId,
        reqUser
      });
    }
    
    // 将api_key_id添加到模型数据中
    if (!result.api_config) {
      result.api_config = {};
    }
    result.api_config.api_key_id = apiKey._id;
  } catch (keyError) {
    logger.error('处理API密钥失败:', keyError);
    throw new Error(`API密钥处理失败: ${keyError.message}`);
  }
  
  // 删除 api_key 字段，因为已经转换为 api_key_id
  delete result.api_key;
  
  return result;
}

/**
 * 清除模型配置缓存
 * 统一处理缓存清除逻辑，确保缓存一致性
 * 
 * @param {String} operation - 操作名称（用于日志）
 * @returns {Promise<void>}
 */
async function invalidateModelCache(operation = '操作') {
  try {
    await CacheService.invalidateModelConfig();
  } catch (cacheError) {
    logger.warn(`⚠️ [${operation}] 清除缓存失败（不影响操作）:`, cacheError.message);
  }
}

/**
 * 设置缓存响应头
 * 
 * @param {Object} res - Express响应对象
 * @param {Number} maxAge - 缓存时间（秒），默认600（10分钟）
 * @param {Boolean} forceRefresh - 是否强制刷新
 */
function setCacheHeaders(res, maxAge = 600, forceRefresh = false) {
  if (forceRefresh) {
    res.set('Cache-Control', 'no-cache');
  } else {
    res.set('Cache-Control', `public, max-age=${maxAge}, s-maxage=${maxAge * 2}`);
  }
}

/**
 * 构建模型查询对象
 * 
 * @param {Object} params - 查询参数
 * @param {String} [params.vendor] - 厂商
 * @param {String} [params.model_type] - 模型类型
 * @param {Boolean} [params.enabled] - 是否启用
 * @returns {Object} MongoDB查询对象
 */
function buildModelQuery({ vendor, model_type, enabled }) {
  const query = {};
  if (vendor) query.vendor = vendor;
  if (model_type) query.model_type = model_type;
  if (enabled !== undefined) query.enabled = enabled === 'true' || enabled === true;
  return query;
}

/**
 * 填充模型数据（populate相关字段）
 * 
 * @param {Object} query - Mongoose查询对象
 * @returns {Object} 填充后的查询对象
 */
function populateModelFields(query) {
  return query
    .populate('api_config.api_key_id', 'name service key_preview')
    .populate('created_by', 'username')
    .populate('updated_by', 'username');
}

/**
 * 合并 api_config 对象
 * 重要：如果更新 api_config 但没有提供 api_key_id，保留原有的 api_key_id
 * 这样可以避免在更新 request_struct、endpoint、headers 等字段时丢失密钥
 * 
 * @param {Object} existingConfig - 现有的 api_config 对象
 * @param {Object} newConfig - 新的 api_config 对象
 * @returns {Object} 合并后的 api_config 对象
 */
function mergeApiConfig(existingConfig, newConfig) {
  if (!newConfig) return existingConfig;
  if (!existingConfig) return newConfig;
  
  // 合并配置：保留原有字段，用新值覆盖
  const merged = {
    ...existingConfig,  // 保留原有的所有字段
    ...newConfig  // 用新数据覆盖
  };
  
  // 确保 api_key_id 始终保留（如果新数据中没有提供）
  if (!newConfig.hasOwnProperty('api_key_id') || newConfig.api_key_id === undefined) {
    if (existingConfig.api_key_id) {
      merged.api_key_id = existingConfig.api_key_id;
    }
  } else {
    merged.api_key_id = newConfig.api_key_id;
  }
  
  return merged;
}

/**
 * 创建标准错误响应
 * 统一错误处理格式
 * 
 * @param {Error} error - 错误对象
 * @param {String} defaultMessage - 默认错误消息
 * @returns {Object} 错误响应对象
 */
function createErrorResponse(error, defaultMessage = '操作失败') {
  // 处理 MongoDB 重复键错误
  if (error.code === 11000) {
    const duplicateField = error.keyPattern ? Object.keys(error.keyPattern)[0] : 'identifier';
    const duplicateValue = error.keyValue ? error.keyValue[duplicateField] : '未知';
    return {
      success: false,
      message: `${duplicateField === 'identifier' ? '模型标识符' : '字段'} "${duplicateValue}" 已存在，请使用其他值`,
      duplicateField: duplicateField,
      duplicateValue: duplicateValue,
      statusCode: 400
    };
  }
  
  // 处理验证错误
  if (error.name === 'ValidationError') {
    const errors = Object.values(error.errors).map(err => err.message);
    return {
      success: false,
      message: '数据验证失败',
      errors: errors,
      statusCode: 400
    };
  }
  
  // 默认错误响应
  return {
    success: false,
    message: defaultMessage,
    error: error.message,
    statusCode: 500
  };
}

module.exports = {
  cleanPromptDefaultValue,
  cleanModelPromptDefaults,
  handleApiKey,
  invalidateModelCache,
  setCacheHeaders,
  buildModelQuery,
  populateModelFields,
  mergeApiConfig,
  createErrorResponse
};

