/**
 * 后端API响应格式化工具
 * 统一所有API的响应格式
 * 
 * 审查人: 叶维哲
 */

/**
 * 创建成功响应
 * @param {*} data - 响应数据
 * @param {string} message - 成功消息
 * @returns {Object} 标准响应格式
 */
function successResponse(data, message = '操作成功') {
  return {
    success: true,
    data,
    message
  };
}

/**
 * 创建错误响应
 * @param {string} message - 错误消息
 * @param {string} code - 错误代码
 * @param {*} details - 错误详情
 * @returns {Object} 标准响应格式
 */
function errorResponse(message, code = 'ERROR', details = null) {
  return {
    success: false,
    error: message,
    code,
    details
  };
}

/**
 * 创建分页响应
 * @param {Array} items - 数据项
 * @param {Object} pagination - 分页信息
 * @param {string} message - 消息
 * @returns {Object} 标准分页响应
 */
function paginatedResponse(items, pagination, message = null) {
  return {
    success: true,
    data: {
      items: Array.isArray(items) ? items : [],
      pagination: {
        current_page: pagination.current_page || pagination.page || 1,
        total_pages: pagination.total_pages || Math.ceil((pagination.total || 0) / (pagination.limit || 20)),
        total_items: pagination.total_items || pagination.total || 0,
        items_per_page: pagination.items_per_page || pagination.limit || 20
      }
    },
    message
  };
}

/**
 * 标准化ID字段
 * 将MongoDB的_id转换为前端友好的id
 * @param {Object} obj - 包含_id的对象
 * @returns {Object} 包含id字段的对象
 */
function normalizeId(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  
  if (obj._id) {
    return {
      ...obj,
      id: obj._id.toString ? obj._id.toString() : obj._id,
      _id: obj._id
    };
  }
  
  return obj;
}

/**
 * 标准化对象数组的ID字段
 * @param {Array} items - 对象数组
 * @returns {Array} 标准化后的数组
 */
function normalizeIds(items) {
  if (!Array.isArray(items)) return items;
  return items.map(item => normalizeId(item));
}

/**
 * 包装数据为标准响应格式
 * @param {*} data - 原始数据
 * @param {boolean} success - 是否成功
 * @param {string} message - 消息
 * @returns {Object} 标准响应
 */
function wrapResponse(data, success = true, message = null) {
  if (success) {
    return successResponse(data, message);
  } else {
    return errorResponse(message || '操作失败', 'ERROR', data);
  }
}

/**
 * 处理Mongoose错误
 * @param {Error} error - Mongoose错误对象
 * @returns {Object} 错误响应
 */
function handleMongooseError(error) {
  if (error.name === 'ValidationError') {
    return errorResponse(
      '数据验证失败',
      'VALIDATION_ERROR',
      Object.values(error.errors || {}).map(err => ({
        field: err.path,
        message: err.message
      }))
    );
  }
  
  if (error.name === 'CastError') {
    return errorResponse(
      '无效的数据格式',
      'INVALID_FORMAT',
      { field: error.path, message: error.message }
    );
  }
  
  if (error.code === 11000) {
    return errorResponse(
      '数据已存在',
      'DUPLICATE_KEY',
      { message: '该数据已存在，无法重复创建' }
    );
  }
  
  return errorResponse(
    error.message || '操作失败',
    'DATABASE_ERROR',
    { error_type: error.name || 'Unknown' }
  );
}

/**
 * 安全地移除敏感字段
 * @param {Object} obj - 对象
 * @param {Array<string>} fields - 要移除的字段名数组
 * @returns {Object} 移除敏感字段后的对象
 */
function removeSensitiveFields(obj, fields = ['password_hash', 'password', 'reset_token', 'verification_token']) {
  if (!obj || typeof obj !== 'object') return obj;
  
  // 如果是数组，递归处理每个元素
  if (Array.isArray(obj)) {
    return obj.map(item => removeSensitiveFields(item, fields));
  }
  
  // 复制对象
  const cleaned = { ...obj };
  
  // 移除敏感字段
  fields.forEach(field => {
    delete cleaned[field];
  });
  
  return cleaned;
}

/**
 * 格式化订阅套餐响应
 * @param {Object|Array} plans - 套餐或套餐数组
 * @returns {Object} 标准响应
 */
function formatSubscriptionPlansResponse(plans) {
  const normalizedPlans = Array.isArray(plans) 
    ? normalizeIds(plans) 
    : normalizeIds([plans]);
  
  return successResponse({ plans: normalizedPlans });
}

/**
 * 格式化积分套餐响应
 * @param {Object|Array} packages - 套餐或套餐数组
 * @returns {Object} 标准响应
 */
function formatCreditPackagesResponse(packages) {
  const normalizedPackages = Array.isArray(packages) 
    ? normalizeIds(packages) 
    : normalizeIds([packages]);
  
  return successResponse({ packages: normalizedPackages });
}

module.exports = {
  successResponse,
  errorResponse,
  paginatedResponse,
  normalizeId,
  normalizeIds,
  wrapResponse,
  handleMongooseError,
  removeSensitiveFields,
  formatSubscriptionPlansResponse,
  formatCreditPackagesResponse
};
