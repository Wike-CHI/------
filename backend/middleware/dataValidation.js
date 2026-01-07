/**
 * 数据验证中间件
 * 提供数据类型验证和转换功能，防止类型错误
 * 
 * 创建人: AI助手
 * 日期: 2025-11-17
 */

const mongoose = require('mongoose');

/**
 * 数据类型验证器
 */
const validators = {
  /**
   * 验证字符串
   */
  string(value, options = {}) {
    const { required = false, minLength, maxLength, pattern } = options;
    
    if (value === undefined || value === null) {
      return required ? { valid: false, error: '字段是必需的' } : { valid: true, value: '' };
    }
    
    if (typeof value !== 'string') {
      return { valid: false, error: '必须是字符串类型' };
    }
    
    if (minLength && value.length < minLength) {
      return { valid: false, error: `长度不能少于${minLength}个字符` };
    }
    
    if (maxLength && value.length > maxLength) {
      return { valid: false, error: `长度不能超过${maxLength}个字符` };
    }
    
    if (pattern && !pattern.test(value)) {
      return { valid: false, error: '格式不正确' };
    }
    
    return { valid: true, value };
  },
  
  /**
   * 验证数字
   */
  number(value, options = {}) {
    const { required = false, min, max, integer = false } = options;
    
    if (value === undefined || value === null) {
      return required ? { valid: false, error: '字段是必需的' } : { valid: true, value: 0 };
    }
    
    const numValue = Number(value);
    if (isNaN(numValue)) {
      return { valid: false, error: '必须是数字类型' };
    }
    
    if (integer && !Number.isInteger(numValue)) {
      return { valid: false, error: '必须是整数' };
    }
    
    if (min !== undefined && numValue < min) {
      return { valid: false, error: `值不能小于${min}` };
    }
    
    if (max !== undefined && numValue > max) {
      return { valid: false, error: `值不能大于${max}` };
    }
    
    return { valid: true, value: numValue };
  },
  
  /**
   * 验证布尔值
   */
  boolean(value, options = {}) {
    const { required = false, defaultValue = false } = options;
    
    if (value === undefined || value === null) {
      return required ? { valid: false, error: '字段是必需的' } : { valid: true, value: defaultValue };
    }
    
    // 转换各种可能的布尔值表示
    if (typeof value === 'boolean') {
      return { valid: true, value };
    }
    
    if (typeof value === 'string') {
      const lowerValue = value.toLowerCase();
      if (['true', '1', 'yes', 'on'].includes(lowerValue)) {
        return { valid: true, value: true };
      }
      if (['false', '0', 'no', 'off'].includes(lowerValue)) {
        return { valid: true, value: false };
      }
    }
    
    if (typeof value === 'number') {
      return { valid: true, value: value !== 0 };
    }
    
    return { valid: false, error: '必须是布尔类型' };
  },
  
  /**
   * 验证数组
   */
  array(value, options = {}) {
    const { required = false, minLength, maxLength, itemType } = options;
    
    if (value === undefined || value === null) {
      return required ? { valid: false, error: '字段是必需的' } : { valid: true, value: [] };
    }
    
    if (!Array.isArray(value)) {
      return { valid: false, error: '必须是数组类型' };
    }
    
    if (minLength && value.length < minLength) {
      return { valid: false, error: `数组长度不能少于${minLength}` };
    }
    
    if (maxLength && value.length > maxLength) {
      return { valid: false, error: `数组长度不能超过${maxLength}` };
    }
    
    // 验证数组元素类型
    if (itemType) {
      for (let i = 0; i < value.length; i++) {
        const itemResult = this.validateByType(value[i], itemType);
        if (!itemResult.valid) {
          return { valid: false, error: `数组第${i + 1}个元素${itemResult.error}` };
        }
      }
    }
    
    return { valid: true, value };
  },
  
  /**
   * 验证对象
   */
  object(value, options = {}) {
    const { required = false, schema = {} } = options;
    
    if (value === undefined || value === null) {
      return required ? { valid: false, error: '字段是必需的' } : { valid: true, value: {} };
    }
    
    if (typeof value !== 'object' || Array.isArray(value)) {
      return { valid: false, error: '必须是对象类型' };
    }
    
    // 验证对象结构
    const validatedObject = {};
    const errors = [];
    
    for (const [key, fieldSchema] of Object.entries(schema)) {
      const fieldResult = this.validateByType(value[key], fieldSchema);
      if (fieldResult.valid) {
        validatedObject[key] = fieldResult.value;
      } else {
        if (fieldSchema.required) {
          errors.push(`${key}: ${fieldResult.error}`);
        }
      }
    }
    
    if (errors.length > 0) {
      return { valid: false, error: errors.join('; ') };
    }
    
    return { valid: true, value: validatedObject };
  },
  
  /**
   * 验证MongoDB ObjectId
   */
  objectId(value, options = {}) {
    const { required = false } = options;
    
    if (value === undefined || value === null) {
      return required ? { valid: false, error: '字段是必需的' } : { valid: true, value: null };
    }
    
    if (mongoose.Types.ObjectId.isValid(value)) {
      return { valid: true, value: new mongoose.Types.ObjectId(value) };
    }
    
    return { valid: false, error: '无效的ID格式' };
  },
  
  /**
   * 验证日期
   */
  date(value, options = {}) {
    const { required = false } = options;
    
    if (value === undefined || value === null) {
      return required ? { valid: false, error: '字段是必需的' } : { valid: true, value: null };
    }
    
    const dateValue = new Date(value);
    if (isNaN(dateValue.getTime())) {
      return { valid: false, error: '无效的日期格式' };
    }
    
    return { valid: true, value: dateValue };
  },
  
  /**
   * 根据类型验证
   */
  validateByType(value, typeSchema) {
    if (typeof typeSchema === 'string') {
      return this[typeSchema](value);
    }
    
    if (typeof typeSchema === 'object' && typeSchema.type) {
      return this[typeSchema.type](value, typeSchema);
    }
    
    return { valid: false, error: '未知的验证类型' };
  }
};

/**
 * 创建验证中间件
 * @param {Object} schema - 验证模式
 * @param {string} source - 数据来源 ('body', 'query', 'params')
 * @returns {Function} Express中间件
 */
function validate(schema, source = 'body') {
  return (req, res, next) => {
    const data = req[source];
    const errors = [];
    const validatedData = {};
    
    for (const [key, fieldSchema] of Object.entries(schema)) {
      const result = validators.validateByType(data[key], fieldSchema);
      
      if (result.valid) {
        validatedData[key] = result.value;
      } else {
        errors.push({
          field: key,
          message: result.error,
          value: data[key]
        });
      }
    }
    
    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: '数据验证失败',
        error: {
          type: 'VALIDATION_ERROR',
          details: errors
        }
      });
    }
    
    // 将验证后的数据替换原始数据
    req[source] = validatedData;
    next();
  };
}

/**
 * 类型安全的数据获取
 */
const safeGet = (obj, path, defaultValue = null) => {
  try {
    const result = path.split('.').reduce((current, key) => current[key], obj);
    return result !== undefined && result !== null ? result : defaultValue;
  } catch (error) {
    return defaultValue;
  }
};

/**
 * 类型转换工具
 */
const converters = {
  /**
   * 安全转换为数字
   */
  toNumber(value, defaultValue = 0) {
    const num = Number(value);
    return isNaN(num) ? defaultValue : num;
  },
  
  /**
   * 安全转换为整数
   */
  toInteger(value, defaultValue = 0) {
    const num = Number(value);
    return isNaN(num) || !Number.isInteger(num) ? defaultValue : num;
  },
  
  /**
   * 安全转换为布尔值
   */
  toBoolean(value, defaultValue = false) {
    if (value === undefined || value === null) {
      return defaultValue;
    }
    
    if (typeof value === 'boolean') {
      return value;
    }
    
    if (typeof value === 'string') {
      const lowerValue = value.toLowerCase();
      return ['true', '1', 'yes', 'on'].includes(lowerValue);
    }
    
    if (typeof value === 'number') {
      return value !== 0;
    }
    
    return defaultValue;
  },
  
  /**
   * 安全转换为字符串
   */
  toString(value, defaultValue = '') {
    if (value === undefined || value === null) {
      return defaultValue;
    }
    
    if (typeof value === 'string') {
      return value;
    }
    
    return String(value);
  }
};

module.exports = {
  validators,
  validate,
  safeGet,
  converters
};