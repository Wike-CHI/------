// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });

/**
 * 获取强制要求存在的环境变量
 * @param {string} key 环境变量键名
 */
const getRequiredEnv = (key) => {
  const value = process.env[key];
  if (!value) {
    throw new Error(`[config/jwt] 缺少必要的环境变量：${key}`);
  }
  return value;
};

const JWT_SECRET = getRequiredEnv('JWT_SECRET');
const JWT_REFRESH_SECRET = getRequiredEnv('JWT_REFRESH_SECRET');
// Token分层配置：Access Token 3小时，Refresh Token 7天
const ACCESS_TOKEN_TTL = process.env.JWT_ACCESS_EXPIRES_IN || '3h'; // Access Token: 3小时（日常接口鉴权）
const REFRESH_TOKEN_TTL = process.env.JWT_REFRESH_EXPIRES_IN || '7d'; // Refresh Token: 7天（免登录/自动登录）

module.exports = {
  JWT_SECRET,
  JWT_REFRESH_SECRET,
  ACCESS_TOKEN_TTL,
  REFRESH_TOKEN_TTL
};
