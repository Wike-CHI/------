const crypto = require('crypto');
const { getRedisClient, getRedisClientSync, isRedisConnected } = require('../config/redis');

/**
 * 🔒 校验 TTL 参数
 * @param {number|null|undefined} ttl - 过期时间（秒）
 * @param {string} context - 上下文信息（用于错误提示）
 * @returns {number|null} 校验后的 TTL 值，如果无效则返回 null
 */
function validateTTL(ttl, context = '') {
  if (ttl === null || ttl === undefined) {
    return null; // null/undefined 表示永不过期，这是合法的
  }
  
  if (typeof ttl !== 'number') {
    console.warn(`[Cache] TTL 参数类型错误 ${context}: 期望 number，实际 ${typeof ttl}，将跳过缓存操作`);
    return null;
  }
  
  if (ttl < 0) {
    console.warn(`[Cache] TTL 参数为负数 ${context}: ${ttl}，将跳过缓存操作（禁用缓存）`);
    return null; // 负数视为禁用缓存
  }
  
  if (ttl === 0) {
    // ttl = 0 明确表示禁用缓存，这是合法的业务需求
    return 0;
  }
  
  return ttl;
}

class CacheManager {
  /**
   * 生成缓存键
   */
  static generateKey(prefix, ...parts) {
    const keyParts = parts.filter(Boolean).map(part => String(part));
    return `${prefix}:${keyParts.join(':')}`;
  }

  /**
   * 获取缓存值
   */
  static async get(key, parseJson = true) {
    try {
      if (!isRedisConnected()) {
        return null;
      }

      const client = getRedisClientSync();
      if (!client) {
        return null;
      }

      const value = await client.get(key);
      
      if (!value) {
        return null;
      }
      
      // 🔒 修复：确保返回值是字符串（ioredis 可能返回 Buffer）
      // 如果 value 是 Buffer，转换为字符串；否则确保是字符串类型
      const stringValue = Buffer.isBuffer(value) ? value.toString('utf8') : String(value);

      if (parseJson) {
        try {
          return JSON.parse(stringValue);
        } catch (e) {
          return stringValue;
        }
      }

      return stringValue;
    } catch (error) {
      console.error(`[Cache] 获取缓存失败 ${key}:`, error.message);
      return null;
    }
  }

  /**
   * 设置缓存值
   * 🔒 修复：对于登录态 Key，确保写入后立即同步到所有节点
   * 🔒 优化：统一处理 ttl ≤ 0 的情况，跳过 Redis 操作（禁用缓存）
   * @param {string} key - 缓存键
   * @param {any} value - 缓存值
   * @param {number|null} ttl - 过期时间（秒），ttl ≤ 0 表示禁用缓存，跳过操作
   * @returns {Promise<boolean>} 是否设置成功
   */
  static async set(key, value, ttl = null) {
    try {
      // 🔒 业务层前置校验：校验 TTL 参数
      const validatedTTL = validateTTL(ttl, `set(${key})`);
      
      // 🔒 优化：统一处理 ttl ≤ 0 的情况，跳过 Redis 操作（禁用缓存）
      // ttl ≤ 0 或 null/undefined 表示禁用缓存，直接返回 true（不进行任何操作）
      if (validatedTTL !== null && validatedTTL <= 0) {
        return true; // 跳过操作，返回成功（表示"已处理"，虽然实际上没有操作）
      }
      
      // 使用校验后的 TTL 值
      ttl = validatedTTL;

      if (!isRedisConnected()) {
        return false;
      }

      const client = getRedisClientSync();
      if (!client) {
        return false;
      }

      const serializedValue = typeof value === 'string' ? value : JSON.stringify(value);
      
      // ttl > 0: 使用 SETEX 设置带过期时间的缓存
      // ttl === null/undefined: 使用 SET 设置永不过期的缓存
      if (ttl && ttl > 0) {
        await client.setEx(key, ttl, serializedValue);
      } else {
        await client.set(key, serializedValue);
      }

      return true;
    } catch (error) {
      // 处理Redis只读副本错误（遵循"如无必要 勿增实体"原则，优雅降级，不中断服务）
      if (error.message && error.message.includes('READONLY')) {
        console.warn(`[Cache] Redis只读模式，跳过写入 ${key}（系统继续运行）`);
        return false; // 返回false但不抛出异常
      }
      console.error(`[Cache] 设置缓存失败 ${key}:`, error.message);
      return false;
    }
  }

  /**
   * 删除缓存
   */
  static async del(...keys) {
    try {
      if (!isRedisConnected() || keys.length === 0) {
        return false;
      }

      const client = getRedisClientSync();
      if (!client) {
        return false;
      }

      await client.del(keys);
      return true;
    } catch (error) {
      // 处理Redis只读副本错误
      if (error.message && error.message.includes('READONLY')) {
        console.warn(`[Cache] Redis只读模式，跳过删除缓存（系统继续运行）`);
        return false;
      }
      console.error(`[Cache] 删除缓存失败:`, error.message);
      return false;
    }
  }

  /**
   * 删除匹配模式的缓存
   */
  static async delPattern(pattern) {
    try {
      if (!isRedisConnected()) {
        return false;
      }

      const client = getRedisClientSync();
      if (!client) {
        return false;
      }

      const keys = await client.keys(pattern);
      if (keys.length > 0) {
        await client.del(keys);
      }

      return true;
    } catch (error) {
      // 处理Redis只读副本错误
      if (error.message && error.message.includes('READONLY')) {
        console.warn(`[Cache] Redis只读模式，跳过删除模式缓存 ${pattern}（系统继续运行）`);
        return false;
      }
      console.error(`[Cache] 删除模式缓存失败 ${pattern}:`, error.message);
      return false;
    }
  }

  /**
   * 检查缓存是否存在
   */
  static async exists(key) {
    try {
      if (!isRedisConnected()) {
        return false;
      }

      const client = getRedisClientSync();
      if (!client) {
        return false;
      }

      const result = await client.exists(key);
      return result === 1;
    } catch (error) {
      console.error(`[Cache] 检查缓存失败 ${key}:`, error.message);
      return false;
    }
  }

  /**
   * 设置过期时间
   */
  static async expire(key, seconds) {
    try {
      if (!isRedisConnected()) {
        return false;
      }

      const client = getRedisClientSync();
      if (!client) {
        return false;
      }

      await client.expire(key, seconds);
      return true;
    } catch (error) {
      // 处理Redis只读副本错误
      if (error.message && error.message.includes('READONLY')) {
        console.warn(`[Cache] Redis只读模式，跳过设置过期时间 ${key}（系统继续运行）`);
        return false;
      }
      console.error(`[Cache] 设置过期时间失败 ${key}:`, error.message);
      return false;
    }
  }

  /**
   * 获取并设置（缓存穿透保护）
   * 🔒 优化：统一处理 ttl ≤ 0 的情况，跳过所有缓存操作
   * @param {string} key - 缓存键
   * @param {Function} fetchFn - 获取数据的函数
   * @param {number} ttl - 过期时间（秒），ttl ≤ 0 表示禁用缓存，直接执行获取函数
   * @returns {Promise<any>} 数据
   */
  static async getOrSet(key, fetchFn, ttl = 300) {
    try {
      // 🔒 业务层前置校验：校验 TTL 参数
      const validatedTTL = validateTTL(ttl, `getOrSet(${key})`);
      
      // 🔒 优化：统一处理 ttl ≤ 0 的情况，跳过所有缓存操作（包括读取和写入）
      if (validatedTTL !== null && validatedTTL <= 0) {
        return await fetchFn();
      }
      
      // 使用校验后的 TTL 值
      ttl = validatedTTL !== null ? validatedTTL : 300;

      // 先尝试获取缓存
      const cached = await this.get(key);
      if (cached !== null) {
        return cached;
      }

      // 缓存未命中，执行获取函数
      const value = await fetchFn();
      
      // 设置缓存（如果Redis是只读模式，会返回false但不影响数据返回）
      if (value !== null && value !== undefined) {
        await this.set(key, value, ttl);
      } else {
        // 防止缓存穿透：设置空值，但TTL较短
        await this.set(key, '', 60);
      }

      return value;
    } catch (error) {
      console.error(`[Cache] getOrSet失败 ${key}:`, error.message);
      // 如果缓存失败，仍然返回数据（遵循"如无必要 勿增实体"原则，优雅降级）
      try {
        return await fetchFn();
      } catch (fetchError) {
        console.error(`[Cache] 获取数据失败 ${key}:`, fetchError.message);
        throw fetchError; // 如果是数据获取失败，则抛出异常
      }
    }
  }

  /**
   * 递增计数器
   */
  static async incr(key, amount = 1) {
    try {
      if (!isRedisConnected()) {
        return null;
      }

      const client = getRedisClientSync();
      if (!client) {
        return null;
      }

      if (amount === 1) {
        return await client.incr(key);
      } else {
        return await client.incrBy(key, amount);
      }
    } catch (error) {
      // 处理Redis只读副本错误
      if (error.message && error.message.includes('READONLY')) {
        console.warn(`[Cache] Redis只读模式，跳过递增 ${key}（系统继续运行）`);
        return null;
      }
      console.error(`[Cache] 递增失败 ${key}:`, error.message);
      return null;
    }
  }

  /**
   * 递减计数器
   */
  static async decr(key, amount = 1) {
    try {
      if (!isRedisConnected()) {
        return null;
      }

      const client = getRedisClientSync();
      if (!client) {
        return null;
      }

      if (amount === 1) {
        return await client.decr(key);
      } else {
        return await client.decrBy(key, amount);
      }
    } catch (error) {
      // 处理Redis只读副本错误
      if (error.message && error.message.includes('READONLY')) {
        console.warn(`[Cache] Redis只读模式，跳过递减 ${key}（系统继续运行）`);
        return null;
      }
      console.error(`[Cache] 递减失败 ${key}:`, error.message);
      return null;
    }
  }

  /**
   * 获取计数器值
   */
  static async getCounter(key) {
    try {
      const value = await this.get(key, false);
      return value ? parseInt(value, 10) : 0;
    } catch (error) {
      return 0;
    }
  }

  /**
   * 哈希表操作 - 设置字段
   */
  static async hSet(key, field, value) {
    try {
      if (!isRedisConnected()) {
        return false;
      }

      const client = getRedisClientSync();
      if (!client) {
        return false;
      }

      const serializedValue = typeof value === 'string' ? value : JSON.stringify(value);
      await client.hSet(key, field, serializedValue);
      return true;
    } catch (error) {
      // 处理Redis只读副本错误
      if (error.message && error.message.includes('READONLY')) {
        console.warn(`[Cache] Redis只读模式，跳过hSet ${key}.${field}（系统继续运行）`);
        return false;
      }
      console.error(`[Cache] hSet失败 ${key}.${field}:`, error.message);
      return false;
    }
  }

  /**
   * 哈希表操作 - 获取字段
   */
  static async hGet(key, field, parseJson = true) {
    try {
      if (!isRedisConnected()) {
        return null;
      }

      const client = getRedisClientSync();
      if (!client) {
        return null;
      }

      const value = await client.hGet(key, field);
      
      if (!value) {
        return null;
      }

      if (parseJson) {
        try {
          return JSON.parse(value);
        } catch (e) {
          return value;
        }
      }

      return value;
    } catch (error) {
      console.error(`[Cache] hGet失败 ${key}.${field}:`, error.message);
      return null;
    }
  }

  /**
   * 哈希表操作 - 获取所有字段
   */
  static async hGetAll(key) {
    try {
      if (!isRedisConnected()) {
        return {};
      }

      const client = getRedisClientSync();
      if (!client) {
        return {};
      }

      return await client.hGetAll(key);
    } catch (error) {
      console.error(`[Cache] hGetAll失败 ${key}:`, error.message);
      return {};
    }
  }

  /**
   * 列表操作 - 左推入
   */
  static async lPush(key, ...values) {
    try {
      if (!isRedisConnected()) {
        return false;
      }

      const client = getRedisClientSync();
      if (!client) {
        return false;
      }

      const serializedValues = values.map(v => 
        typeof v === 'string' ? v : JSON.stringify(v)
      );
      await client.lPush(key, serializedValues);
      return true;
    } catch (error) {
      // 处理Redis只读副本错误
      if (error.message && error.message.includes('READONLY')) {
        console.warn(`[Cache] Redis只读模式，跳过lPush ${key}（系统继续运行）`);
        return false;
      }
      console.error(`[Cache] lPush失败 ${key}:`, error.message);
      return false;
    }
  }

  /**
   * 列表操作 - 右弹出（阻塞）
   */
  static async brPop(key, timeout = 10) {
    try {
      if (!isRedisConnected()) {
        return null;
      }

      const client = getRedisClientSync();
      if (!client) {
        return null;
      }

      const result = await client.brPop(timeout, key);
      if (result) {
        try {
          return JSON.parse(result.element);
        } catch (e) {
          return result.element;
        }
      }
      return null;
    } catch (error) {
      console.error(`[Cache] brPop失败 ${key}:`, error.message);
      return null;
    }
  }

  /**
   * 有序集合操作 - 增加分数
   */
  static async zIncrBy(key, score, member) {
    try {
      if (!isRedisConnected()) {
        return null;
      }

      const client = getRedisClientSync();
      if (!client) {
        return null;
      }

      return await client.zIncrBy(key, score, String(member));
    } catch (error) {
      // 处理Redis只读副本错误
      if (error.message && error.message.includes('READONLY')) {
        console.warn(`[Cache] Redis只读模式，跳过zIncrBy ${key}（系统继续运行）`);
        return null;
      }
      console.error(`[Cache] zIncrBy失败 ${key}:`, error.message);
      return null;
    }
  }

  /**
   * 有序集合操作 - 获取排名
   */
  static async zRevRange(key, start = 0, stop = -1, withScores = false) {
    try {
      if (!isRedisConnected()) {
        return [];
      }

      const client = getRedisClientSync();
      if (!client) {
        return [];
      }

      const options = withScores ? { REV: true, WITHSCORES: true } : { REV: true };
      return await client.zRange(key, start, stop, options);
    } catch (error) {
      console.error(`[Cache] zRevRange失败 ${key}:`, error.message);
      return [];
    }
  }

  /**
   * 生成Token哈希（用于黑名单）
   */
  static hashToken(token) {
    return crypto.createHash('sha256').update(token).digest('hex');
  }
}

module.exports = CacheManager;

