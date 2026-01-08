/**
 * AI生成服务常量配置
 * 集中管理所有常量，便于统一维护
 */

const path = require('path');

// 环境变量配置
const NODE_ENV = process.env.NODE_ENV || 'development';
const USER_ASSET_LIMIT = parseInt(process.env.USER_ASSET_LIMIT || '200', 10);
const USER_ASSET_SLICE = Number.isFinite(USER_ASSET_LIMIT) && USER_ASSET_LIMIT > 0 ? -USER_ASSET_LIMIT : -200;

// 目录配置
const GENERATED_DIR = process.env.GENERATED_DIR ||
  (NODE_ENV === 'production' ? '/www/wwwroot/kairos-backend/generated' : path.join(__dirname, '..', '..', 'generated'));
const UPLOADS_TEMP_DIR = NODE_ENV === 'production'
  ? '/www/wwwroot/kairos-backend/uploads/temp'
  : path.join(__dirname, '..', '..', 'uploads', 'temp');

// API URL配置
const PUBLIC_API_URL = process.env.PUBLIC_API_URL || process.env.API_BASE_URL || process.env.VITE_API_URL ||
  (NODE_ENV === 'production' ? 'https://api.kairos.xingjuai.icu' : 'http://localhost:10015');
// 注意：用于外部API访问的URL（需要使用 kairos.xingjuai.icu 而不是 api.kairos.xingjuai.icu，确保外部API能访问）
const PUBLIC_FILE_URL = process.env.PUBLIC_API_URL || process.env.API_BASE_URL || process.env.VITE_API_URL ||
  (NODE_ENV === 'production' ? 'https://kairos.xingjuai.icu' : 'https://kairos.xingjuai.icu');

// 日志配置
const isProduction = NODE_ENV === 'production';
const isDebugMode = process.env.DEBUG === 'true' || process.env.LOG_LEVEL === 'debug';

// DashScope异步任务配置
const DASHSCOPE_MAX_POLL_ATTEMPTS = 60; // DashScope 异步任务最多轮询次数（约3分钟）
const DASHSCOPE_POLL_INTERVAL_MS = 3000; // DashScope 轮询间隔（毫秒）
const DASHSCOPE_TASK_QUERY_TIMEOUT_MS = 10000; // DashScope 任务查询超时时间（毫秒）

// 文件删除配置
const DELAY_DELETE_MS = 60 * 60 * 1000; // 延迟删除文件时间（1小时）

// 重试配置
const RETRY_BASE_DELAY_MS = 1000; // 重试基础延迟（毫秒）
const RETRY_MAX_DELAY_MS = 5000; // 重试最大延迟（毫秒）

// API配置
const DEFAULT_API_TIMEOUT_MS = 60000; // 默认API超时时间（60秒）

// 图片文件大小限制（50MB，base64 编码后约 67MB）
const MAX_IMAGE_SIZE_BYTES = 50 * 1024 * 1024; // 50MB
const MAX_BASE64_SIZE = Math.ceil(MAX_IMAGE_SIZE_BYTES * 4 / 3); // Base64 编码后的大小（约 67MB）

module.exports = {
  NODE_ENV,
  USER_ASSET_LIMIT,
  USER_ASSET_SLICE,
  GENERATED_DIR,
  UPLOADS_TEMP_DIR,
  PUBLIC_API_URL,
  PUBLIC_FILE_URL,
  isProduction,
  isDebugMode,
  DASHSCOPE_MAX_POLL_ATTEMPTS,
  DASHSCOPE_POLL_INTERVAL_MS,
  DASHSCOPE_TASK_QUERY_TIMEOUT_MS,
  DELAY_DELETE_MS,
  RETRY_BASE_DELAY_MS,
  RETRY_MAX_DELAY_MS,
  DEFAULT_API_TIMEOUT_MS,
  MAX_IMAGE_SIZE_BYTES,
  MAX_BASE64_SIZE
};

