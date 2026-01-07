/**
 * 重试工具类
 * 提供统一的重试机制，支持指数退避和错误分类
 */

const logger = require('./logger');

/**
 * 重试配置
 * @typedef {Object} RetryConfig
 * @property {number} maxRetries - 最大重试次数
 * @property {number} initialDelay - 初始延迟（毫秒）
 * @property {number} maxDelay - 最大延迟（毫秒）
 * @property {number} factor - 退避因子（指数退避）
 * @property {Function} shouldRetry - 判断是否应该重试的函数
 * @property {Function} onRetry - 重试回调
 */

/**
 * 默认重试配置
 */
const DEFAULT_CONFIG = {
  maxRetries: 3,
  initialDelay: 1000, // 1秒
  maxDelay: 10000, // 10秒
  factor: 2, // 指数退避
  shouldRetry: (error) => {
    // 默认重试网络错误、超时错误和5xx错误
    if (!error) return false;
    
    // 网络错误
    if (error.code === 'ECONNREFUSED' || 
        error.code === 'ETIMEDOUT' || 
        error.code === 'ENOTFOUND' ||
        error.code === 'ECONNRESET') {
      return true;
    }
    
    // 超时错误
    if (error.code === 'ECONNABORTED' || error.message?.includes('timeout')) {
      return true;
    }
    
    // HTTP 5xx错误
    if (error.response?.status >= 500 && error.response?.status < 600) {
      return true;
    }
    
    // HTTP 429 (Too Many Requests) - 可以重试
    if (error.response?.status === 429) {
      return true;
    }
    
    return false;
  },
  onRetry: (attempt, error, delay) => {
    logger.log(`[Retry] 第 ${attempt} 次重试，延迟 ${delay}ms，错误: ${error.message}`);
  }
};

/**
 * 计算延迟时间（指数退避）
 */
const calculateDelay = (attempt, initialDelay, maxDelay, factor) => {
  const delay = initialDelay * Math.pow(factor, attempt - 1);
  return Math.min(delay, maxDelay);
};

/**
 * 执行带重试的异步操作
 * @param {Function} fn - 要执行的异步函数
 * @param {RetryConfig} config - 重试配置
 * @returns {Promise<any>}
 */
const retry = async (fn, config = {}) => {
  const finalConfig = { ...DEFAULT_CONFIG, ...config };
  let lastError = null;
  
  for (let attempt = 1; attempt <= finalConfig.maxRetries; attempt++) {
    try {
      const result = await fn();
      return result;
    } catch (error) {
      lastError = error;
      
      // 判断是否应该重试
      if (!finalConfig.shouldRetry(error)) {
        throw error;
      }
      
      // 如果是最后一次尝试，直接抛出错误
      if (attempt >= finalConfig.maxRetries) {
        break;
      }
      
      // 计算延迟时间
      const delay = calculateDelay(
        attempt,
        finalConfig.initialDelay,
        finalConfig.maxDelay,
        finalConfig.factor
      );
      
      // 执行重试回调
      if (finalConfig.onRetry) {
        finalConfig.onRetry(attempt, error, delay);
      }
      
      // 等待后重试
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
  
  // 所有重试都失败，抛出最后一个错误
  throw lastError;
};

/**
 * 快速重试配置（用于AI生成等耗时操作）
 */
const fastRetryConfig = {
  maxRetries: 2,
  initialDelay: 2000, // 2秒
  maxDelay: 5000, // 5秒
  factor: 1.5
};

/**
 * 标准重试配置（用于一般API调用）
 */
const standardRetryConfig = {
  maxRetries: 3,
  initialDelay: 1000, // 1秒
  maxDelay: 5000, // 5秒
  factor: 2
};

/**
 * 激进重试配置（用于关键操作）
 */
const aggressiveRetryConfig = {
  maxRetries: 5,
  initialDelay: 500, // 0.5秒
  maxDelay: 10000, // 10秒
  factor: 2
};

module.exports = {
  retry,
  fastRetryConfig,
  standardRetryConfig,
  aggressiveRetryConfig,
  DEFAULT_CONFIG
};

