const CacheManager = require('./cacheManager');
const jwt = require('jsonwebtoken');
const { isRedisConnected } = require('../config/redis');

class TokenBlacklist {
  /**
   * 将Token加入黑名单
   * @param {string} token JWT token
   * @param {number} expiresIn 过期时间（秒），如果未提供则从token中解析
   */
  static async add(token, expiresIn = null) {
    try {
      let decoded = null;
      
      // 如果没有提供过期时间，尝试从token中解析
      if (!expiresIn) {
        try {
          decoded = jwt.decode(token);
          if (decoded && decoded.exp) {
            const now = Math.floor(Date.now() / 1000);
            const tokenRemainingTime = decoded.exp - now;
            // 如果token已过期，不需要加入黑名单
            if (tokenRemainingTime <= 0) {
              return false;
            }
            // TTL = token剩余有效期 + 7天，避免黑名单提前失效
            expiresIn = tokenRemainingTime + (7 * 24 * 60 * 60);
          } else {
            // 默认7天（与JWT默认过期时间一致）
            expiresIn = 7 * 24 * 60 * 60;
          }
        } catch (error) {
          // 如果解析失败，使用默认值
          expiresIn = 7 * 24 * 60 * 60;
        }
      } else {
        // 如果提供了过期时间，也加上7天缓冲
        expiresIn = expiresIn + (7 * 24 * 60 * 60);
      }

      // 🔒 统一：只使用 jti (JWT ID) 添加到黑名单（新登录生成的 token 都有 jti）
      if (!decoded) {
        try {
          decoded = jwt.decode(token);
        } catch (error) {
          // 解析失败，无法添加到黑名单
          console.error('[TokenBlacklist] 无法解析token，添加黑名单失败:', error.message);
          return false;
        }
      }

      if (!decoded || !decoded.jti) {
        // 新 token 必须有 jti，如果没有则拒绝添加（避免兼容性导致校验混乱）
        console.warn('[TokenBlacklist] Token缺少jti字段，拒绝添加到黑名单（新token必须有jti）');
        return false;
      }

      // 🔒 修复：使用隔离的 Key 前缀，避免误删
      // token:blacklist:jti:xxx - Token 黑名单（使用 jti 精确标识）
      const jtiKey = CacheManager.generateKey('token', 'blacklist', 'jti', decoded.jti);
      await CacheManager.set(jtiKey, '1', expiresIn);
      
      return true;
    } catch (error) {
      console.error('[TokenBlacklist] 添加token到黑名单失败:', error.message);
      return false;
    }
  }

  /**
   * 检查Token是否在黑名单中
   * @param {string} token JWT token
   * @returns {Promise<boolean>}
   */
  static async isBlacklisted(token) {
    try {
      // 🔒 安全修复：Redis不可用时拒绝访问（安全优先）
      if (!isRedisConnected()) {
        console.error('❌ [TokenBlacklist] Redis不可用，拒绝token验证（安全优先）');
        // 生产环境必须要求Redis可用，开发环境可以通过环境变量降级
        const allowDegrade = process.env.NODE_ENV === 'development' && process.env.ALLOW_REDIS_DEGRADE === 'true';
        if (allowDegrade) {
          console.warn('⚠️ [TokenBlacklist] 开发环境降级模式：Redis不可用但允许token通过（仅开发环境）');
          return false;
        }
        // 生产环境或未启用降级模式：拒绝访问
        throw new Error('Redis不可用，无法验证token安全性');
      }

      // 🔒 统一：只使用 jti (JWT ID) 检查（新登录生成的 token 都有 jti）
      try {
        const decoded = jwt.decode(token);
        if (!decoded || !decoded.jti) {
          // 新 token 必须有 jti，如果没有则视为不在黑名单（避免兼容性导致校验混乱）
          // 注意：旧 token 可能没有 jti，但新系统只校验新 token
          return false;
        }

        // 使用jti精确检查
        const jtiKey = CacheManager.generateKey('token', 'blacklist', 'jti', decoded.jti);
        const exists = await CacheManager.exists(jtiKey);
        return exists;
      } catch (decodeError) {
        // 解析失败，视为不在黑名单
        console.warn('[TokenBlacklist] Token解析失败，视为不在黑名单:', decodeError.message);
        return false;
      }
    } catch (error) {
      console.error('[TokenBlacklist] 检查token黑名单失败:', error.message);
      // 如果是Redis不可用错误，重新抛出（让调用者处理）
      if (error.message.includes('Redis不可用')) {
        throw error;
      }
      // 其他错误：为了安全，假设token在黑名单中（拒绝访问）
      console.error('[TokenBlacklist] 安全检查失败，拒绝token访问（安全优先）');
      return true; // 返回true表示在黑名单中，拒绝访问
    }
  }

  /**
   * 从黑名单中移除Token（通常在token过期后清理）
   * @param {string} token JWT token
   */
  static async remove(token) {
    try {
      // 🔒 统一：只使用 jti (JWT ID) 移除（新登录生成的 token 都有 jti）
      const decoded = jwt.decode(token);
      if (!decoded || !decoded.jti) {
        // 新 token 必须有 jti，如果没有则无法移除
        console.warn('[TokenBlacklist] Token缺少jti字段，无法从黑名单移除（新token必须有jti）');
        return false;
      }

      const jtiKey = CacheManager.generateKey('token', 'blacklist', 'jti', decoded.jti);
      await CacheManager.del(jtiKey);
      return true;
    } catch (error) {
      console.error('[TokenBlacklist] 从黑名单移除token失败:', error.message);
      return false;
    }
  }

  /**
   * 批量添加Token到黑名单（用于强制下线用户的所有token）
   * @param {string[]} tokens Token数组
   */
  static async addBatch(tokens) {
    try {
      const promises = tokens.map(token => this.add(token));
      await Promise.all(promises);
      return true;
    } catch (error) {
      console.error('[TokenBlacklist] 批量添加token到黑名单失败:', error.message);
      return false;
    }
  }

}

module.exports = TokenBlacklist;

