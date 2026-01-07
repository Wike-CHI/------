/**
 * 在线状态管理器
 * 使用 Redis Hash 存储用户在线状态
 * 
 * Redis 存储结构：
 * - Hash 表，key: user_id，value: 最后活跃时间戳（毫秒）
 * - 自动过期：5分钟无活动自动清除
 * 
 * 在线定义：5分钟内有活动的用户视为在线
 */

const redisConfig = require('../config/redis');
const logger = require('./logger');

// 🔒 修复：确保可以访问 isRedisConnected
const { isRedisConnected } = redisConfig;

const ONLINE_KEY_PREFIX = 'online:user:';
const ONLINE_TIMEOUT = 5 * 60 * 1000; // 5分钟（毫秒）

// 获取 Redis 客户端
const getRedis = async () => {
  return await redisConfig.getRedisClient();
};

class OnlineManager {
  /**
   * 获取 Redis key
   * @param {string} userId 用户ID
   * @returns {string}
   */
  static getOnlineKey(userId) {
    return `${ONLINE_KEY_PREFIX}${userId}`;
  }

  /**
   * 用户上线/更新活动时间
   * @param {string} userId 用户ID
   * @returns {Promise<boolean>}
   */
  static async setUserOnline(userId) {
    try {
      if (!userId) {
        logger.warn('[OnlineManager] 用户ID为空，无法设置在线状态');
        return false;
      }

      // 🔒 修复：先检查 Redis 连接状态，避免不必要的异步调用
      if (!redisConfig.isRedisConnected()) {
        logger.debug('[OnlineManager] Redis 未连接，跳过设置在线状态');
        return false;
      }

      const redis = await getRedis();
      if (!redis) {
        logger.warn('[OnlineManager] Redis 不可用，无法设置在线状态');
        return false;
      }

      const key = this.getOnlineKey(userId);
      const timestamp = Date.now();

      // 🔒 修复：使用 ioredis 的 set 方法，设置过期时间为 5 分钟
      // ioredis 语法：set(key, value, 'PX', milliseconds) 或 set(key, value, { PX: milliseconds })
      // 注意：ONLINE_TIMEOUT 是毫秒，需要转换为秒或直接使用 PX（毫秒）
      if (ONLINE_TIMEOUT && ONLINE_TIMEOUT > 0) {
      await redis.set(key, timestamp.toString(), 'PX', ONLINE_TIMEOUT);
      } else {
        // 如果 ONLINE_TIMEOUT 无效，使用默认值 5 分钟（300000 毫秒）
        const defaultTimeout = 5 * 60 * 1000;
        await redis.set(key, timestamp.toString(), 'PX', defaultTimeout);
        logger.warn('[OnlineManager] ONLINE_TIMEOUT 无效，使用默认值 5 分钟');
      }

      logger.debug('[OnlineManager] 用户上线/更新活动时间', {
        userId,
        timestamp,
        expiresIn: ONLINE_TIMEOUT
      });

      return true;
    } catch (error) {
      logger.error('[OnlineManager] 设置用户在线状态失败:', error);
      return false;
    }
  }

  /**
   * 用户下线
   * @param {string} userId 用户ID
   * @returns {Promise<boolean>}
   */
  static async setUserOffline(userId) {
    try {
      if (!userId) {
        logger.warn('[OnlineManager] 用户ID为空，无法清除在线状态');
        return false;
      }

      const redis = await getRedis();
      if (!redis) {
        logger.warn('[OnlineManager] Redis 不可用，无法清除在线状态');
        return false;
      }

      const key = this.getOnlineKey(userId);
      await redis.del(key);

      logger.debug('[OnlineManager] 用户下线', { userId });
      return true;
    } catch (error) {
      logger.error('[OnlineManager] 清除用户在线状态失败:', error);
      return false;
    }
  }

  /**
   * 检查用户是否在线
   * @param {string} userId 用户ID
   * @returns {Promise<boolean>}
   */
  static async isUserOnline(userId) {
    try {
      if (!userId) {
        return false;
      }

      const redis = await getRedis();
      if (!redis) {
        return false;
      }

      const key = this.getOnlineKey(userId);
      const timestamp = await redis.get(key);

      if (!timestamp) {
        return false;
      }

      // 检查时间戳是否在有效期内（5分钟内）
      const lastActive = parseInt(timestamp, 10);
      const now = Date.now();
      const timeDiff = now - lastActive;

      return timeDiff <= ONLINE_TIMEOUT;
    } catch (error) {
      logger.error('[OnlineManager] 检查用户在线状态失败:', error);
      return false;
    }
  }

  /**
   * 获取在线用户数量
   * @returns {Promise<number>}
   */
  static async getOnlineCount() {
    try {
      // 🔒 修复：先检查 Redis 连接状态，避免不必要的异步调用
      if (!redisConfig.isRedisConnected()) {
        logger.debug('[OnlineManager] Redis 未连接，返回在线人数为 0');
        return 0;
      }

      const redis = await getRedis();
      if (!redis) {
        logger.warn('[OnlineManager] Redis 不可用，返回在线人数为 0');
        return 0;
      }

      // 获取所有在线用户的 key
      const keys = await redis.keys(`${ONLINE_KEY_PREFIX}*`);
      
      if (!keys || keys.length === 0) {
        return 0;
      }

      // 检查每个用户是否真的在线（过滤掉已过期的）
      const now = Date.now();
      let onlineCount = 0;

      for (const key of keys) {
        try {
          const timestamp = await redis.get(key);
          if (timestamp) {
            const lastActive = parseInt(timestamp, 10);
            const timeDiff = now - lastActive;
            if (timeDiff <= ONLINE_TIMEOUT) {
              onlineCount++;
            }
          }
        } catch (error) {
          // 忽略单个key的错误，继续处理其他key
          logger.warn('[OnlineManager] 检查单个用户在线状态失败:', error);
        }
      }

      return onlineCount;
    } catch (error) {
      logger.error('[OnlineManager] 获取在线用户数量失败:', error);
      return 0;
    }
  }

  /**
   * 获取在线用户列表
   * @param {Object} options 选项
   * @param {number} options.page 页码（默认1）
   * @param {number} options.limit 每页数量（默认20）
   * @returns {Promise<{users: Array, total: number, page: number, limit: number}>}
   */
  static async getOnlineUsers(options = {}) {
    try {
      const redis = await getRedis();
      if (!redis) {
        return {
          users: [],
          total: 0,
          page: options.page || 1,
          limit: options.limit || 20
        };
      }

      const { page = 1, limit = 20 } = options;
      
      // 获取所有在线用户的 key
      const keys = await redis.keys(`${ONLINE_KEY_PREFIX}*`);
      
      if (!keys || keys.length === 0) {
        return {
          users: [],
          total: 0,
          page,
          limit
        };
      }

      // 检查每个用户是否真的在线，并获取用户信息
      const now = Date.now();
      const onlineUsers = [];

      for (const key of keys) {
        try {
          const timestamp = await redis.get(key);
          if (timestamp) {
            const lastActive = parseInt(timestamp, 10);
            const timeDiff = now - lastActive;
            
            if (timeDiff <= ONLINE_TIMEOUT) {
              // 从 key 中提取用户ID
              const userId = key.replace(ONLINE_KEY_PREFIX, '');
              onlineUsers.push({
                userId,
                lastActive,
                lastActiveTime: new Date(lastActive).toISOString()
              });
            }
          }
        } catch (error) {
          // 忽略单个key的错误，继续处理其他key
          logger.warn('[OnlineManager] 处理在线用户失败:', error);
        }
      }

      // 按最后活跃时间排序（最新的在前）
      onlineUsers.sort((a, b) => b.lastActive - a.lastActive);

      // 分页
      const total = onlineUsers.length;
      const start = (page - 1) * limit;
      const end = start + limit;
      const paginatedUsers = onlineUsers.slice(start, end);

      return {
        users: paginatedUsers,
        total,
        page,
        limit
      };
    } catch (error) {
      logger.error('[OnlineManager] 获取在线用户列表失败:', error);
      return {
        users: [],
        total: 0,
        page: options.page || 1,
        limit: options.limit || 20
      };
    }
  }

  /**
   * 批量清除用户在线状态
   * @param {Array<string>} userIds 用户ID数组
   * @returns {Promise<number>} 成功清除的数量
   */
  static async batchSetOffline(userIds) {
    try {
      if (!userIds || userIds.length === 0) {
        return 0;
      }

      const redis = await getRedis();
      if (!redis) {
        return 0;
      }

      const keys = userIds.map(userId => this.getOnlineKey(userId));
      const deleted = await redis.del(...keys);

      logger.debug('[OnlineManager] 批量清除用户在线状态', {
        count: userIds.length,
        deleted
      });

      return deleted;
    } catch (error) {
      logger.error('[OnlineManager] 批量清除用户在线状态失败:', error);
      return 0;
    }
  }

  /**
   * 清理所有过期的在线状态（可选，Redis会自动处理）
   * 这个方法主要用于手动清理，Redis的过期机制已经可以自动处理
   * @returns {Promise<number>} 清理的数量
   */
  static async cleanupExpired() {
    try {
      const redis = await getRedis();
      if (!redis) {
        return 0;
      }

      const keys = await redis.keys(`${ONLINE_KEY_PREFIX}*`);
      
      if (!keys || keys.length === 0) {
        return 0;
      }

      const now = Date.now();
      let cleanedCount = 0;

      for (const key of keys) {
        try {
          const timestamp = await redis.get(key);
          if (timestamp) {
            const lastActive = parseInt(timestamp, 10);
            const timeDiff = now - lastActive;
            
            // 如果超过5分钟，删除
            if (timeDiff > ONLINE_TIMEOUT) {
              await redis.del(key);
              cleanedCount++;
            }
          } else {
            // key 不存在或已过期，删除
            await redis.del(key);
            cleanedCount++;
          }
        } catch (error) {
          // 忽略单个key的错误
          logger.warn('[OnlineManager] 清理单个过期状态失败:', error);
        }
      }

      if (cleanedCount > 0) {
        logger.debug('[OnlineManager] 清理过期在线状态', { cleanedCount });
      }

      return cleanedCount;
    } catch (error) {
      logger.error('[OnlineManager] 清理过期在线状态失败:', error);
      return 0;
    }
  }
}

module.exports = OnlineManager;

