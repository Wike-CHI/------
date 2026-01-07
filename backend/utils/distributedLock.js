const { v4: uuidv4 } = require('uuid');
const { getRedisClientSync, isRedisConnected } = require('../config/redis');

class DistributedLock {
  /**
   * 获取分布式锁
   * @param {string} lockKey 锁的键
   * @param {number} ttl 锁的过期时间（秒），默认10秒
   * @returns {Promise<{acquired: boolean, lockValue: string}>}
   */
  static async acquire(lockKey, ttl = 10) {
    try {
      const lockValue = uuidv4();
      const key = `lock:${lockKey}`;
      
      // 使用SET NX EX实现原子性加锁
      const client = getRedisClientSync();
      if (!client || !isRedisConnected()) {
        // Redis不可用时，直接返回false，业务逻辑可以处理
        return { acquired: false, lockValue: null };
      }

      // 🔒 使用对象格式的 SET 命令（兼容 redis@4.x 语法，已通过兼容层转换为 ioredis 格式）
      // 兼容层会自动转换为：SET key value NX EX ttl
      const result = await client.set(key, lockValue, {
        NX: true, // 仅在键不存在时设置
        EX: ttl   // 设置过期时间（秒）
      });

      if (result === 'OK') {
        return { acquired: true, lockValue };
      }

      return { acquired: false, lockValue: null };
    } catch (error) {
      console.error(`[Lock] 获取锁失败 ${lockKey}:`, error.message);
      return { acquired: false, lockValue: null };
    }
  }

  /**
   * 释放分布式锁（使用Lua脚本保证原子性）
   * @param {string} lockKey 锁的键
   * @param {string} lockValue 锁的值
   * @returns {Promise<boolean>}
   */
  static async release(lockKey, lockValue) {
    try {
      const key = `lock:${lockKey}`;
      const client = getRedisClientSync();
      
      if (!client || !isRedisConnected()) {
        return false;
      }

      // 使用Lua脚本保证原子性：只有锁的值匹配时才删除
      const luaScript = `
        if redis.call("get", KEYS[1]) == ARGV[1] then
          return redis.call("del", KEYS[1])
        else
          return 0
        end
      `;

      const result = await client.eval(luaScript, {
        keys: [key],
        arguments: [lockValue]
      });

      return result === 1;
    } catch (error) {
      console.error(`[Lock] 释放锁失败 ${lockKey}:`, error.message);
      return false;
    }
  }

  /**
   * 执行带锁的操作
   * @param {string} lockKey 锁的键
   * @param {Function} fn 要执行的函数
   * @param {number} ttl 锁的过期时间（秒）
   * @param {number} retries 重试次数
   * @param {number} retryDelay 重试延迟（毫秒）
   * @returns {Promise<any>}
   */
  static async withLock(lockKey, fn, ttl = 10, retries = 3, retryDelay = 100) {
    let lockValue = null;
    let attempt = 0;

    while (attempt < retries) {
      const { acquired, lockValue: acquiredLockValue } = await this.acquire(lockKey, ttl);
      
      if (acquired) {
        lockValue = acquiredLockValue;
        try {
          // 执行业务逻辑
          const result = await fn();
          return result;
        } finally {
          // 确保释放锁
          await this.release(lockKey, lockValue);
        }
      }

      // 锁获取失败，等待后重试
      attempt++;
      if (attempt < retries) {
        await new Promise(resolve => setTimeout(resolve, retryDelay * attempt));
      }
    }

    throw new Error(`无法获取锁 ${lockKey}，已重试 ${retries} 次`);
  }

  /**
   * 延长锁的过期时间
   * @param {string} lockKey 锁的键
   * @param {string} lockValue 锁的值
   * @param {number} additionalSeconds 额外的时间（秒）
   * @returns {Promise<boolean>}
   */
  static async extend(lockKey, lockValue, additionalSeconds) {
    try {
      const key = `lock:${lockKey}`;
      const client = getRedisClientSync();
      
      if (!client || !isRedisConnected()) {
        return false;
      }

      // 使用Lua脚本保证原子性
      const luaScript = `
        if redis.call("get", KEYS[1]) == ARGV[1] then
          return redis.call("expire", KEYS[1], ARGV[2])
        else
          return 0
        end
      `;

      const result = await client.eval(luaScript, {
        keys: [key],
        arguments: [lockValue, additionalSeconds]
      });

      return result === 1;
    } catch (error) {
      console.error(`[Lock] 延长锁失败 ${lockKey}:`, error.message);
      return false;
    }
  }
}

module.exports = DistributedLock;

