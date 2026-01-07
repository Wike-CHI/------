/**
 * API契约验证工具
 * 用于验证API请求和响应的数据格式是否符合契约规范
 */

const { validateFieldType, ApiResponseType } = require('./typeDefs');

/**
 * 验证API响应格式
 * @param {Object} response - API响应对象
 * @param {Object} expectedSchema - 期望的数据结构（可选）
 * @returns {{valid: boolean, errors: string[]}}
 */
function validateApiResponse(response, expectedSchema = null) {
  const errors = [];
  
  // 1. 检查基本结构
  if (!response || typeof response !== 'object') {
    return {
      valid: false,
      errors: ['响应必须是对象类型']
    };
  }
  
  // 2. 检查 success 字段
  if (typeof response.success !== 'boolean') {
    errors.push('响应必须包含 success 字段（布尔类型）');
  }
  
  // 3. 检查成功响应的 data 字段
  if (response.success === true) {
    if (response.data === undefined) {
      errors.push('成功响应必须包含 data 字段');
    }
    
    // 如果提供了期望的schema，验证数据结构
    if (expectedSchema && response.data) {
      const schemaErrors = validateDataSchema(response.data, expectedSchema);
      errors.push(...schemaErrors);
    }
  }
  
  // 4. 检查错误响应的 error 或 message 字段
  if (response.success === false) {
    if (!response.error && !response.message) {
      errors.push('错误响应必须包含 error 或 message 字段');
    }
  }
  
  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * 验证数据结构是否符合schema
 * @param {any} data - 要验证的数据
 * @param {Object} schema - 数据schema定义
 * @returns {string[]} 错误列表
 */
function validateDataSchema(data, schema) {
  const errors = [];
  
  if (typeof schema === 'function') {
    // schema是验证函数
    const result = schema(data);
    if (result !== true) {
      errors.push(result || '数据验证失败');
    }
    return errors;
  }
  
  if (typeof schema !== 'object' || schema === null) {
    return errors;
  }
  
  // 验证必需字段
  if (schema.required) {
    for (const field of schema.required) {
      if (!(field in data)) {
        errors.push(`缺少必需字段: ${field}`);
      }
    }
  }
  
  // 验证字段类型
  if (schema.properties) {
    for (const [field, fieldSchema] of Object.entries(schema.properties)) {
      if (field in data) {
        const fieldErrors = validateField(data[field], fieldSchema, field);
        errors.push(...fieldErrors);
      }
    }
  }
  
  return errors;
}

/**
 * 验证单个字段
 * @param {any} value - 字段值
 * @param {Object|string} schema - 字段schema
 * @param {string} fieldName - 字段名（用于错误信息）
 * @returns {string[]} 错误列表
 */
function validateField(value, schema, fieldName) {
  const errors = [];
  
  if (typeof schema === 'string') {
    // 简单类型定义
    if (!validateFieldType(value, schema)) {
      errors.push(`字段 ${fieldName} 类型不匹配，期望: ${schema}`);
    }
    return errors;
  }
  
  if (typeof schema === 'object') {
    // 复杂类型定义
    if (schema.type) {
      if (!validateFieldType(value, schema.type)) {
        errors.push(`字段 ${fieldName} 类型不匹配，期望: ${schema.type}`);
      }
    }
    
    // 验证枚举值
    if (schema.enum && !schema.enum.includes(value)) {
      errors.push(`字段 ${fieldName} 值不在允许的枚举中: ${schema.enum.join(', ')}`);
    }
    
    // 验证最小值/最大值
    if (typeof value === 'number') {
      if (schema.min !== undefined && value < schema.min) {
        errors.push(`字段 ${fieldName} 值不能小于 ${schema.min}`);
      }
      if (schema.max !== undefined && value > schema.max) {
        errors.push(`字段 ${fieldName} 值不能大于 ${schema.max}`);
      }
    }
    
    // 验证字符串长度
    if (typeof value === 'string') {
      if (schema.minLength && value.length < schema.minLength) {
        errors.push(`字段 ${fieldName} 长度不能小于 ${schema.minLength}`);
      }
      if (schema.maxLength && value.length > schema.maxLength) {
        errors.push(`字段 ${fieldName} 长度不能大于 ${schema.maxLength}`);
      }
    }
    
    // 验证数组
    if (schema.items && Array.isArray(value)) {
      value.forEach((item, index) => {
        const itemErrors = validateField(item, schema.items, `${fieldName}[${index}]`);
        errors.push(...itemErrors);
      });
    }
    
    // 验证嵌套对象
    if (schema.properties && typeof value === 'object' && value !== null && !Array.isArray(value)) {
      const nestedErrors = validateDataSchema(value, schema);
      errors.push(...nestedErrors.map(e => `${fieldName}.${e}`));
    }
  }
  
  return errors;
}

/**
 * 用户数据Schema
 */
const UserSchema = {
  required: ['_id', 'username', 'credits_balance', 'role', 'is_active'],
  properties: {
    _id: { type: 'string' },
    username: { type: 'string', minLength: 2, maxLength: 50 },
    email: { type: 'string | null' },
    phone: { type: 'string | null' },
    avatar_url: { type: 'string | null' },
    credits_balance: { type: 'number', min: 0 },
    role: { enum: ['user', 'premium'] }, // 简化：只保留基础版和高级版
    is_active: { type: 'boolean' },
    email_verified: { type: 'boolean' },
    created_at: { type: 'Date | string' },
    updated_at: { type: 'Date | string' }
  }
};

/**
 * AI工具数据Schema
 */
const AIToolSchema = {
  required: ['_id', 'identifier', 'name', 'description', 'type', 'credit_cost', 'enabled'],
  properties: {
    _id: { type: 'string' },
    identifier: { type: 'string', maxLength: 60 },
    name: { type: 'string', maxLength: 100 },
    description: { type: 'string', maxLength: 500 },
    type: { enum: ['image_generation', 'image_editing', 'style_transfer', 'text_to_image', 'image_to_image'] },
    credit_cost: { type: 'number', min: 1 },
    enabled: { type: 'boolean' },
    usage_count: { type: 'number', min: 0 },
    success_rate: { type: 'number', min: 0, max: 100 },
    prompt_template: { type: 'string | null', maxLength: 2000 },
    created_at: { type: 'Date | string' },
    updated_at: { type: 'Date | string' }
  }
};

/**
 * 订阅数据Schema
 */
const SubscriptionSchema = {
  required: ['_id', 'user_id', 'plan_id', 'start_date', 'end_date', 'status', 'amount_paid'],
  properties: {
    _id: { type: 'string' },
    user_id: { type: 'string' },
    plan_id: { type: 'string' },
    start_date: { type: 'Date | string' },
    end_date: { type: 'Date | string' },
    status: { enum: ['active', 'expired', 'cancelled', 'suspended', 'trial'] },
    amount_paid: { type: 'number', min: 0 },
    currency: { enum: ['CNY', 'USD', 'EUR'] },
    payment_method: { enum: ['alipay', 'wechat', 'stripe', 'paypal', 'admin'] },
    credits_granted: { type: 'number', min: 0 },
    credits_used: { type: 'number', min: 0 },
    created_at: { type: 'Date | string' },
    updated_at: { type: 'Date | string' }
  }
};

/**
 * 分页响应Schema
 */
const PaginatedResponseSchema = {
  required: ['items', 'pagination'],
  properties: {
    items: {
      type: 'array',
      items: { type: 'object' }
    },
    pagination: {
      required: ['current_page', 'total_pages', 'total_items', 'items_per_page'],
      properties: {
        current_page: { type: 'number', min: 1 },
        total_pages: { type: 'number', min: 0 },
        total_items: { type: 'number', min: 0 },
        items_per_page: { type: 'number', min: 1 }
      }
    }
  }
};

/**
 * 预定义的Schema映射
 */
const SCHEMAS = {
  User: UserSchema,
  AITool: AIToolSchema,
  Subscription: SubscriptionSchema,
  PaginatedResponse: PaginatedResponseSchema
};

/**
 * 验证响应（使用预定义Schema）
 * @param {Object} response - API响应
 * @param {string} schemaName - Schema名称（如 'User', 'AITool'）
 * @returns {{valid: boolean, errors: string[]}}
 */
function validateResponseWithSchema(response, schemaName) {
  const schema = SCHEMAS[schemaName];
  if (!schema) {
    return {
      valid: false,
      errors: [`未知的Schema名称: ${schemaName}`]
    };
  }
  
  // 首先验证响应格式
  const responseValidation = validateApiResponse(response);
  if (!responseValidation.valid) {
    return responseValidation;
  }
  
  // 然后验证数据Schema
  if (response.success && response.data) {
    const dataErrors = validateDataSchema(response.data, schema);
    return {
      valid: dataErrors.length === 0,
      errors: dataErrors
    };
  }
  
  return { valid: true, errors: [] };
}

/**
 * 验证分页响应
 * @param {Object} response - API响应
 * @param {Object} itemSchema - 单个数据项的Schema
 * @returns {{valid: boolean, errors: string[]}}
 */
function validatePaginatedResponse(response, itemSchema = null) {
  // 验证响应格式
  const responseValidation = validateApiResponse(response);
  if (!responseValidation.valid) {
    return responseValidation;
  }
  
  if (!response.success || !response.data) {
    return { valid: true, errors: [] };
  }
  
  // 验证分页结构
  const paginationErrors = validateDataSchema(response.data, PaginatedResponseSchema);
  if (paginationErrors.length > 0) {
    return {
      valid: false,
      errors: paginationErrors
    };
  }
  
  // 验证数据项（如果提供了itemSchema）
  if (itemSchema && Array.isArray(response.data.items)) {
    const itemErrors = [];
    response.data.items.forEach((item, index) => {
      const errors = validateDataSchema(item, itemSchema);
      itemErrors.push(...errors.map(e => `items[${index}].${e}`));
    });
    
    if (itemErrors.length > 0) {
      return {
        valid: false,
        errors: itemErrors
      };
    }
  }
  
  return { valid: true, errors: [] };
}

/**
 * 中间件：验证API响应
 * @param {string} schemaName - Schema名称
 * @returns {Function} Express中间件
 */
function validateResponseMiddleware(schemaName) {
  return (req, res, next) => {
    // 保存原始的json方法
    const originalJson = res.json.bind(res);
    
    // 重写json方法以验证响应
    res.json = function(data) {
      const validation = validateResponseWithSchema(data, schemaName);
      
      if (!validation.valid && process.env.NODE_ENV === 'development') {
        console.warn('API响应验证失败:', {
          schema: schemaName,
          errors: validation.errors,
          response: data
        });
      }
      
      // 调用原始的json方法
      return originalJson(data);
    };
    
    next();
  };
}

module.exports = {
  validateApiResponse,
  validateDataSchema,
  validateField,
  validateResponseWithSchema,
  validatePaginatedResponse,
  validateResponseMiddleware,
  SCHEMAS,
  UserSchema,
  AIToolSchema,
  SubscriptionSchema,
  PaginatedResponseSchema
};

