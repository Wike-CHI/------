/**
 * 统一错误处理工具类
 * 提供标准化的错误响应和错误分类
 */

const logger = require('./logger');

class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', details = null) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true; // 标记为可操作的错误
    
    Error.captureStackTrace(this, this.constructor);
  }
}

// 错误类型定义
const ERROR_CODES = {
  // 认证错误 (4xx)
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  ACCOUNT_BANNED: 'ACCOUNT_BANNED',
  MEMBERSHIP_LIMIT: 'MEMBERSHIP_LIMIT',
  
  // 业务错误 (4xx)
  INSUFFICIENT_CREDITS: 'INSUFFICIENT_CREDITS',
  RATE_LIMIT_EXCEEDED: 'RATE_LIMIT_EXCEEDED',
  DUPLICATE_ENTRY: 'DUPLICATE_ENTRY',
  
  // 服务器错误 (5xx)
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  DATABASE_ERROR: 'DATABASE_ERROR',
  EXTERNAL_API_ERROR: 'EXTERNAL_API_ERROR',
  TIMEOUT_ERROR: 'TIMEOUT_ERROR',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE'
};

// 创建标准错误响应
const createErrorResponse = (error, includeStack = false) => {
  const isAppError = error instanceof AppError;
  const statusCode = isAppError ? error.statusCode : 500;
  const code = isAppError ? error.code : ERROR_CODES.INTERNAL_ERROR;
  const message = error.message || '服务器内部错误';
  
  const response = {
    success: false,
    message,
    code,
    ...(error.details && { details: error.details })
  };
  
  // 开发环境包含堆栈信息
  if (includeStack && process.env.NODE_ENV !== 'production') {
    response.stack = error.stack;
  }
  
  return { response, statusCode };
};

// 全局错误处理中间件
const errorHandler = (err, req, res, next) => {
  const { response, statusCode } = createErrorResponse(err, true);
  
  // 记录错误日志（使用统一 logger）
  logger.error(`[Error] ${req.method} ${req.path}`, {
    statusCode,
    code: response.code,
    message: response.message,
    stack: process.env.NODE_ENV !== 'production' ? err.stack : undefined
  });
  
  res.status(statusCode).json(response);
};

// 异步错误包装器（用于catch块）
const asyncHandler = (fn) => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

// 验证错误格式化
const formatValidationError = (error) => {
  if (error.name === 'ValidationError') {
    const details = Object.keys(error.errors).map(key => ({
      field: key,
      message: error.errors[key].message
    }));
    return new AppError('数据验证失败', 400, ERROR_CODES.VALIDATION_ERROR, details);
  }
  return error;
};

// MongoDB错误处理
const handleMongoError = (error) => {
  if (error.name === 'MongoServerError') {
    // 重复键错误
    if (error.code === 11000) {
      const field = Object.keys(error.keyPattern)[0];
      return new AppError(
        `${field}已存在`,
        409,
        ERROR_CODES.DUPLICATE_ENTRY,
        { field, value: error.keyValue[field] }
      );
    }
    // 其他MongoDB错误
    return new AppError('数据库操作失败', 500, ERROR_CODES.DATABASE_ERROR);
  }
  return error;
};

module.exports = {
  AppError,
  ERROR_CODES,
  createErrorResponse,
  errorHandler,
  asyncHandler,
  formatValidationError,
  handleMongoError
};

