/**
 * 安全工具函数
 * 防止常见的空值、未定义错误
 */

// 在文件顶部 require mongoose，避免在函数内部重复 require
const mongoose = require('mongoose');

/**
 * 安全获取数组元素
 * @param {Array} arr - 数组
 * @param {Function} callback - map/filter回调
 * @returns {Array} 处理后的数组
 * @note filter(Boolean) 会过滤掉所有 falsy 值（null, undefined, false, 0, '', NaN）
 *       如果业务需要保留这些值，请使用 safeFilter 或在外层手动过滤
 */
function safeMap(arr, callback) {
  if (!Array.isArray(arr)) {
    return [];
  }
  try {
    return arr.map(callback).filter(Boolean);
  } catch (error) {
    console.warn('safeMap error:', error);
    return [];
  }
}

/**
 * 安全过滤数组
 * @param {Array} arr - 数组
 * @param {Function} callback - filter回调
 * @returns {Array} 过滤后的数组
 */
function safeFilter(arr, callback) {
  if (!Array.isArray(arr)) {
    return [];
  }
  try {
    return arr.filter(callback);
  } catch (error) {
    console.warn('safeFilter error:', error);
    return [];
  }
}

/**
 * 安全获取对象属性
 * @param {Object} obj - 对象
 * @param {string} path - 属性路径，如 'user.name'
 * @param {any} defaultValue - 默认值
 * @returns {any} 属性值或默认值
 */
function safeGet(obj, path, defaultValue = null) {
  if (!obj || typeof obj !== 'object') {
    return defaultValue;
  }
  
  const keys = path.split('.');
  let current = obj;
  
  for (const key of keys) {
    if (current == null || typeof current !== 'object') {
      return defaultValue;
    }
    current = current[key];
    if (current === undefined) {
      return defaultValue;
    }
  }
  
  return current;
}

/**
 * 安全转换为ObjectId
 * @param {any} value - 要转换的值
 * @returns {Object|null} ObjectId或null
 */
function safeObjectId(value) {
  if (!value) return null;
  
  try {
    if (mongoose.Types.ObjectId.isValid(value)) {
      return new mongoose.Types.ObjectId(value);
    }
    return null;
  } catch (error) {
    console.warn('safeObjectId error:', error);
    return null;
  }
}

/**
 * 安全转换为字符串
 * @param {any} value - 要转换的值
 * @param {string} defaultValue - 默认值
 * @returns {string} 字符串值
 */
function safeString(value, defaultValue = '') {
  if (value == null) return defaultValue;
  return String(value);
}

/**
 * 安全转换为数字
 * @param {any} value - 要转换的值
 * @param {number} defaultValue - 默认值
 * @param {number} min - 最小值
 * @param {number} max - 最大值
 * @returns {number} 数字值
 */
function safeNumber(value, defaultValue = 0, min = null, max = null) {
  if (value == null) return defaultValue;
  
  const num = Number(value);
  if (isNaN(num)) return defaultValue;
  
  if (min !== null && num < min) return min;
  if (max !== null && num > max) return max;
  
  return num;
}

/**
 * 安全获取数组长度
 * @param {Array} arr - 数组
 * @returns {number} 数组长度
 */
function safeLength(arr) {
  return Array.isArray(arr) ? arr.length : 0;
}

/**
 * 安全检查值是否存在
 * @param {any} value - 要检查的值
 * @returns {boolean} 是否存在
 */
function safeExists(value) {
  return value !== null && value !== undefined && value !== '';
}

/**
 * 安全处理Promise.all，忽略失败的promise
 * @param {Array<Promise>} promises - Promise数组
 * @returns {Promise<Array>} 成功的结果数组
 */
async function safePromiseAll(promises) {
  if (!Array.isArray(promises)) {
    return [];
  }
  
  const results = await Promise.allSettled(promises);
  return results
    .filter(result => result.status === 'fulfilled')
    .map(result => result.value);
}

/**
 * 安全执行函数，捕获错误
 * @param {Function} fn - 要执行的函数
 * @param {any} defaultValue - 默认返回值
 * @param {...any} args - 函数参数
 * @returns {any} 函数返回值或默认值
 */
function safeExecute(fn, defaultValue = null, ...args) {
  if (typeof fn !== 'function') {
    return defaultValue;
  }
  
  try {
    return fn(...args);
  } catch (error) {
    console.warn('safeExecute error:', error);
    return defaultValue;
  }
}

/**
 * 安全异步执行函数
 * @param {Function} fn - 异步函数
 * @param {any} defaultValue - 默认返回值
 * @param {...any} args - 函数参数
 * @returns {Promise<any>} 函数返回值或默认值
 */
async function safeExecuteAsync(fn, defaultValue = null, ...args) {
  if (typeof fn !== 'function') {
    return defaultValue;
  }
  
  try {
    return await fn(...args);
  } catch (error) {
    console.warn('safeExecuteAsync error:', error);
    return defaultValue;
  }
}

/**
 * 安全序列化对象为JSON字符串（带截断）
 * @param {any} obj - 要序列化的对象
 * @param {number} maxLength - 最大长度（默认2000）
 * @returns {string} JSON字符串（如果超过长度则截断）
 */
function safeStringify(obj, maxLength = 2000) {
  if (!obj) return 'null';
  try {
    const str = JSON.stringify(obj, null, 2);
    return str.length > maxLength ? str.substring(0, maxLength) + '... (truncated)' : str;
  } catch (e) {
    return `[无法序列化: ${e.message}]`;
  }
}

/**
 * 脱敏请求头中的敏感信息（用于日志输出）
 * @param {Object} headers - 请求头对象
 * @returns {Object} 脱敏后的请求头对象
 */
function sanitizeHeaders(headers) {
  if (!headers || typeof headers !== 'object') {
    return headers;
  }
  
  const sanitized = { ...headers };
  const sensitiveKeys = ['Authorization', 'authorization', 'x-goog-api-key', 'X-API-Key', 'x-api-key', 'X-Dashscope-AccessKey'];
  
  sensitiveKeys.forEach(key => {
    if (sanitized[key]) {
      const value = sanitized[key];
      if (typeof value === 'string' && value.length > 20) {
        sanitized[key] = `${value.substring(0, 20)}...${value.substring(value.length - 10)}`;
      }
    }
  });
  
  return sanitized;
}

module.exports = {
  safeMap,
  safeFilter,
  safeGet,
  safeObjectId,
  safeString,
  safeNumber,
  safeLength,
  safeExists,
  safePromiseAll,
  safeExecute,
  safeExecuteAsync,
  safeStringify,
  sanitizeHeaders
};

