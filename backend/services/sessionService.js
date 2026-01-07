/**
 * 用户会话管理服务
 * 管理用户登录会话，限制同一用户最多3个并发登录
 */

const UserSession = require('../models/UserSession');
const TokenBlacklist = require('../utils/tokenBlacklist');
const logger = require('../utils/logger');

const MAX_SESSIONS_PER_USER = 3; // 每个用户最多3个并发会话

class SessionService {
  /**
   * 创建新会话
   * @param {Object} params - 会话参数
   * @param {string} params.userId - 用户ID
   * @param {string} params.jti - JWT ID
   * @param {string} params.token - 访问令牌
   * @param {string} params.refreshToken - 刷新令牌（可选）
   * @param {string} params.ipAddress - IP地址（可选）
   * @param {string} params.userAgent - 用户代理（可选）
   * @returns {Promise<Object>} 创建的会话
   */
  static async createSession({ userId, jti, token, refreshToken = null, ipAddress = null, userAgent = null }) {
    try {
      // 检查用户当前会话数量
      const sessionCount = await UserSession.getUserSessionCount(userId);
      
      // 如果超过限制，删除最早的会话（按最后活动时间）
      if (sessionCount >= MAX_SESSIONS_PER_USER) {
        const removedSessions = await UserSession.keepLatestSessions(userId, MAX_SESSIONS_PER_USER - 1);
        
        // 将被删除的会话的token加入黑名单
        for (const removedSession of removedSessions) {
          try {
            if (removedSession && removedSession.token) {
              await TokenBlacklist.add(removedSession.token);
              logger.info(`✅ [SessionService] 已将会话 ${removedSession.jti} 的token加入黑名单`);
            }
          } catch (error) {
            logger.warn(`⚠️ [SessionService] 将会话token加入黑名单失败:`, error.message);
          }
        }
        
        logger.info(`✅ [SessionService] 用户 ${userId} 会话数超过限制，已删除 ${removedSessions.length} 个旧会话`);
      }
      
      // 创建新会话
      const session = new UserSession({
        user_id: userId,
        jti,
        token,
        refresh_token: refreshToken,
        ip_address: ipAddress,
        user_agent: userAgent,
        last_activity_at: new Date()
      });
      
      await session.save();
      
      logger.debug(`✅ [SessionService] 创建新会话: ${jti} (用户: ${userId})`);
      return session;
    } catch (error) {
      logger.error(`❌ [SessionService] 创建会话失败:`, error);
      throw error;
    }
  }
  
  /**
   * 验证会话是否存在
   * @param {string} jti - JWT ID
   * @returns {Promise<boolean>} 会话是否存在
   */
  static async validateSession(jti) {
    try {
      const session = await UserSession.findOne({ jti }).lean();
      return !!session;
    } catch (error) {
      logger.error(`❌ [SessionService] 验证会话失败:`, error);
      return false;
    }
  }
  
  /**
   * 更新会话活动时间
   * @param {string} jti - JWT ID
   * @returns {Promise<boolean>} 是否更新成功
   */
  static async updateActivity(jti) {
    try {
      const result = await UserSession.updateActivity(jti);
      return result.modifiedCount > 0;
    } catch (error) {
      logger.warn(`⚠️ [SessionService] 更新会话活动时间失败:`, error.message);
      return false;
    }
  }
  
  /**
   * 删除会话（用户登出）
   * @param {string} jti - JWT ID
   * @returns {Promise<boolean>} 是否删除成功
   */
  static async removeSession(jti) {
    try {
      const session = await UserSession.findOne({ jti }).lean();
      if (session) {
        // 将token加入黑名单
        if (session.token) {
          await TokenBlacklist.add(session.token);
        }
        // 删除会话记录
        await UserSession.removeSession(jti);
        logger.info(`✅ [SessionService] 已删除会话: ${jti}`);
        return true;
      }
      return false;
    } catch (error) {
      logger.error(`❌ [SessionService] 删除会话失败:`, error);
      return false;
    }
  }
  
  /**
   * 删除用户的所有会话（强制下线）
   * @param {string} userId - 用户ID
   * @returns {Promise<number>} 删除的会话数量
   */
  static async removeAllUserSessions(userId) {
    try {
      // 🔒 修复：先查询会话（用于获取token加入黑名单），再删除
      const sessions = await UserSession.getUserSessions(userId);
      
      // 将所有token加入黑名单
      for (const session of sessions) {
        try {
          if (session.token) {
            await TokenBlacklist.add(session.token);
          }
        } catch (blacklistError) {
          logger.warn(`⚠️ [SessionService] 将会话token加入黑名单失败:`, blacklistError.message);
        }
      }
      
      // 删除所有会话记录
      const result = await UserSession.removeAllUserSessions(userId);
      logger.info(`✅ [SessionService] 已删除用户 ${userId} 的所有会话 (${sessions.length} 个)`);
      return sessions.length;
    } catch (error) {
      logger.error(`❌ [SessionService] 删除用户所有会话失败:`, error);
      throw error;
    }
  }
  
  /**
   * 获取用户的所有会话
   * @param {string} userId - 用户ID
   * @returns {Promise<Array>} 会话列表
   */
  static async getUserSessions(userId) {
    try {
      const sessions = await UserSession.getUserSessions(userId);
      // 移除敏感信息
      return sessions.map(session => ({
        jti: session.jti,
        ip_address: session.ip_address,
        user_agent: session.user_agent,
        last_activity_at: session.last_activity_at,
        created_at: session.created_at
      }));
    } catch (error) {
      logger.error(`❌ [SessionService] 获取用户会话失败:`, error);
      return [];
    }
  }
  
  /**
   * 清理过期会话（定期任务）
   * @param {number} maxAge - 最大年龄（毫秒），默认30天
   * @returns {Promise<number>} 清理的会话数量
   */
  static async cleanupExpiredSessions(maxAge = 30 * 24 * 60 * 60 * 1000) {
    try {
      const cutoffDate = new Date(Date.now() - maxAge);
      const result = await UserSession.deleteMany({
        last_activity_at: { $lt: cutoffDate }
      });
      
      logger.info(`✅ [SessionService] 清理过期会话: ${result.deletedCount} 个`);
      return result.deletedCount;
    } catch (error) {
      logger.error(`❌ [SessionService] 清理过期会话失败:`, error);
      return 0;
    }
  }
}

module.exports = SessionService;

