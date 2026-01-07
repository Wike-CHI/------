// 后端日志工具类
// 在生产环境中禁用调试信息，在开发环境中保留
// 重要：error 和 warn 级别在生产环境也会记录，确保重要问题不被遗漏

const isDevelopment = process.env.NODE_ENV === 'development';
const isDebugMode = process.env.DEBUG === 'true' || process.env.LOG_LEVEL === 'debug';

const logger = {
  /**
   * 普通日志（开发环境）
   * @param {...any} args - 日志参数
   */
  log: (...args) => {
    if (isDevelopment || isDebugMode) {
      console.log(...args);
    }
  },
  
  /**
   * 警告日志（生产环境也记录，确保重要警告不被遗漏）
   * @param {...any} args - 日志参数
   */
  warn: (...args) => {
    // 警告信息在生产环境也需要记录，但可以控制详细程度
    console.warn(...args);
  },
  
  /**
   * 错误日志（生产环境也记录，确保错误不被遗漏）
   * @param {...any} args - 日志参数
   */
  error: (...args) => {
    // 错误信息在生产环境中也需要记录
    console.error(...args);
  },
  
  /**
   * 信息日志（生产环境也记录，用于重要信息）
   * @param {...any} args - 日志参数
   */
  info: (...args) => {
    // 重要信息在生产环境也需要记录
    console.info(...args);
  },
  
  /**
   * 调试日志（仅开发环境）
   * @param {...any} args - 日志参数
   */
  debug: (...args) => {
    if (isDevelopment || isDebugMode) {
      console.debug(...args);
    }
  }
};

module.exports = logger;