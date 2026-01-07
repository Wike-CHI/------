/**
 * 参数预处理模块
 * 提供参数验证、类型转换、预处理等功能
 */

/**
 * 验证参数
 * @param {String} paramName - 参数名
 * @param {*} value - 参数值
 * @param {Object} validation - 验证规则
 */
function validateParam(paramName, value, validation) {
  const { type, min, max, pattern, enum: enumValues } = validation;

  // 类型验证
  if (type) {
    const actualType = Array.isArray(value) ? 'array' : typeof value;
    // float 类型在 JavaScript 中也是 number 类型，需要特殊处理
    if (type === 'float' && actualType === 'number') {
      // float 类型验证通过（JavaScript 中 number 包含整数和浮点数）
    } else if (actualType !== type) {
      throw new Error(`参数 ${paramName} 类型错误：期望 ${type}，实际 ${actualType}`);
    }
  }

  // 数值范围验证（支持 number 和 float 类型）
  if ((type === 'number' || type === 'float') && value !== null && value !== undefined) {
    if (min !== undefined && value < min) {
      throw new Error(`参数 ${paramName} 值 ${value} 小于最小值 ${min}`);
    }
    if (max !== undefined && value > max) {
      throw new Error(`参数 ${paramName} 值 ${value} 大于最大值 ${max}`);
    }
  }

  // 字符串长度验证
  if (type === 'string' && typeof value === 'string') {
    if (min !== undefined && value.length < min) {
      throw new Error(`参数 ${paramName} 长度 ${value.length} 小于最小值 ${min}`);
    }
    if (max !== undefined && value.length > max) {
      throw new Error(`参数 ${paramName} 长度 ${value.length} 大于最大值 ${max}`);
    }
  }

  // 正则表达式验证
  if (pattern && typeof value === 'string') {
    const regex = new RegExp(pattern);
    if (!regex.test(value)) {
      throw new Error(`参数 ${paramName} 格式不匹配：${pattern}`);
    }
  }

  // 枚举值验证
  if (enumValues && Array.isArray(enumValues) && enumValues.length > 0) {
    if (!enumValues.includes(value)) {
      throw new Error(`参数 ${paramName} 值 ${value} 不在允许的枚举值中：${enumValues.join(', ')}`);
    }
  }
}

/**
 * 根据类型转换参数值
 * @param {*} value - 原始值
 * @param {String} targetType - 目标类型
 * @returns {*} 转换后的值
 */
function convertToType(value, targetType) {
  if (value === null || value === undefined) {
    return value;
  }

  switch (targetType) {
    case 'number':
      // 如果是字符串，尝试转换为整数
      if (typeof value === 'string') {
        const num = parseInt(value, 10);
        return isNaN(num) ? value : num;
      }
      // 如果已经是数字，直接返回
      if (typeof value === 'number') {
        return value;
      }
      return value;
    case 'float':
      // 如果是字符串，尝试转换为浮点数
      if (typeof value === 'string') {
        const num = parseFloat(value);
        return isNaN(num) ? value : num;
      }
      // 如果已经是数字，直接返回（保持浮点数精度）
      if (typeof value === 'number') {
        return value;
      }
      return value;
    case 'boolean':
      if (typeof value === 'string') {
        return value.toLowerCase() === 'true' || value === '1';
      }
      return Boolean(value);
    case 'string':
      return String(value);
    case 'array':
      if (Array.isArray(value)) {
        return value;
      }
      if (typeof value === 'string') {
        try {
          return JSON.parse(value);
        } catch {
          return value.split(',').map(item => item.trim());
        }
      }
      return [value];
    case 'object':
      if (typeof value === 'object' && value !== null) {
        return value;
      }
      if (typeof value === 'string') {
        try {
          return JSON.parse(value);
        } catch {
          return value;
        }
      }
      return value;
    default:
      return value;
  }
}

/**
 * 转换参数值
 * @param {*} value - 原始值
 * @param {String} transform - 转换函数名
 * @returns {*} 转换后的值
 */
function transformParam(value, transform) {
  switch (transform) {
    case 'toUpperCase':
      return typeof value === 'string' ? value.toUpperCase() : value;
    case 'toLowerCase':
      return typeof value === 'string' ? value.toLowerCase() : value;
    case 'parseInt':
      return parseInt(value, 10);
    case 'parseFloat':
      return parseFloat(value);
    case 'toString':
      return String(value);
    case 'split':
      return typeof value === 'string' ? value.split(',') : value;
    case 'join':
      return Array.isArray(value) ? value.join(',') : value;
    default:
      console.warn(`⚠️ 未知的转换函数: ${transform}`);
      return value;
  }
}

/**
 * 预处理参数：验证、转换、填充默认值
 * @param {Array} paramMappings - 参数映射配置
 * @param {Object} businessParams - 业务参数
 * @returns {Object} 处理后的参数
 */
function preprocessParams(paramMappings, businessParams) {
  const processed = { ...businessParams };

  // 确保 paramMappings 是数组
  if (!Array.isArray(paramMappings)) {
    console.warn(`⚠️ paramMappings 不是数组，类型: ${typeof paramMappings}, 值: ${paramMappings}`);
    return processed; // 如果没有参数映射配置，直接返回原始参数
  }

  // 特殊处理：对于图片URL字段，如果是数组，自动取第一个元素（因为阿里云等API只支持单个图片）
  // 这些字段通常期望字符串，但业务参数可能是数组（如 images）
  // 注意：image 字段也包含在内，因为豆包等API的 image 字段期望字符串而不是数组
  const imageUrlFields = ['base_image_url', 'mask_image_url', 'image_url', 'url', 'image'];
  imageUrlFields.forEach(field => {
    if (processed[field] !== undefined && processed[field] !== null) {
      if (Array.isArray(processed[field]) && processed[field].length > 0) {
        const firstValue = processed[field][0];
        if (typeof firstValue === 'string') {
          processed[field] = firstValue;
        } else {
          console.warn(`⚠️ [参数预处理] ${field} 是数组，但第一个元素不是字符串，保持原样`);
        }
      }
    }
  });

  // 遍历所有参数映射配置
  paramMappings.forEach(mapping => {
    const { business_param, default_value, required, validation, transform } = mapping;
    let paramValue = processed[business_param];

    // 特殊处理：如果参数值是数组或对象（如content数组、images数组），且不在映射配置中，保持原样
    // 但如果参数在映射配置中，需要按照配置处理
    const isComplexType = typeof paramValue === 'object' && paramValue !== null && !Array.isArray(paramValue) && !(paramValue instanceof Date);
    const isArrayType = Array.isArray(paramValue);
    
    // 如果参数是数组类型（如 images, content），且没有配置类型转换，保持原样
    if (isArrayType && (!validation || !validation.type)) {
      // 保持原样，不进行类型转换
      return;
    }
    
    // 如果参数是复杂类型（对象），且没有配置类型转换，保持原样
    if (isComplexType && (!validation || !validation.type)) {
      // 保持原样，不进行类型转换
      return;
    }

    // 1. 检查必需参数
    if (required && (paramValue === undefined || paramValue === null || paramValue === '')) {
      if (default_value !== undefined && default_value !== null) {
        // 如果配置了类型，先转换默认值的类型
        if (validation && validation.type) {
          paramValue = convertToType(default_value, validation.type);
        } else {
          paramValue = default_value;
        }
      } else {
        throw new Error(`必需参数 ${business_param} 未提供且无默认值`);
      }
    }

    // 2. 填充默认值（如果参数未提供）
    if (paramValue === undefined || paramValue === null || paramValue === '') {
      if (default_value !== undefined && default_value !== null) {
        // 如果配置了类型，先转换默认值的类型
        if (validation && validation.type) {
          paramValue = convertToType(default_value, validation.type);
        } else {
          paramValue = default_value;
        }
      } else {
        // 如果参数未提供且无默认值，跳过该参数
        return;
      }
    }

    // 3. 根据validation.type自动转换类型（在验证和转换之前）
    // 但如果是数组或对象类型，且已经在业务参数中，保持原样
    if (validation && validation.type) {
      const currentType = Array.isArray(paramValue) ? 'array' : typeof paramValue;
      // 如果当前类型已经是目标类型，且是复杂类型，不进行转换
      if (currentType === validation.type && (currentType === 'array' || currentType === 'object')) {
        // 保持原样
      } else {
        paramValue = convertToType(paramValue, validation.type);
      }
    }

    // 4. 参数验证
    if (validation) {
      validateParam(business_param, paramValue, validation);
    }

    // 5. 参数转换（如果指定了转换函数）
    // 但如果是数组或对象，不进行转换（避免破坏结构）
    if (transform && !isArrayType && !isComplexType) {
      paramValue = transformParam(paramValue, transform);
    }

    // 6. 更新处理后的参数
    processed[business_param] = paramValue;
  });

  return processed;
}

module.exports = {
  preprocessParams,
  validateParam,
  convertToType,
  transformParam
};

