const rateLimit = require('express-rate-limit');
const { getRedisClientSync, isRedisConnected } = require('../config/redis');

// 自定义Redis存储适配器（符合express-rate-limit v6接口）
class RedisStore {
  constructor(options) {
    this.client = options.client;
    this.prefix = options.prefix || 'rate-limit:';
  }

  // express-rate-limit v6需要的接口
  async increment(key, options, weight = 1) {
    try {
      const fullKey = `${this.prefix}${key}`;
      const windowMs = options.windowMs || 15 * 60 * 1000;
      const ttl = Math.ceil(windowMs / 1000);
      
      // 获取当前计数
      let current = await this.client.get(fullKey);
      let count = current ? parseInt(current, 10) : 0;
      
      // 增加计数
      count += weight;
      
      // 如果是新键或需要更新过期时间
      if (!current) {
        await this.client.setEx(fullKey, ttl, String(count));
      } else {
        await this.client.set(fullKey, String(count));
        // 确保过期时间正确
        await this.client.expire(fullKey, ttl);
      }
      
      // 返回结果
      return {
        totalHits: count,
        resetTime: new Date(Date.now() + windowMs)
      };
    } catch (error) {
      console.error('[RateLimit] Redis increment失败:', error.message);
      // Redis失败时返回默认值，允许请求通过（降级）
      return {
        totalHits: 0,
        resetTime: new Date(Date.now() + (options.windowMs || 15 * 60 * 1000))
      };
    }
  }

  async decrement(key) {
    try {
      const fullKey = `${this.prefix}${key}`;
      const current = await this.client.get(fullKey);
      if (current) {
        const count = Math.max(0, parseInt(current, 10) - 1);
        if (count > 0) {
          await this.client.set(fullKey, String(count));
        } else {
          await this.client.del(fullKey);
        }
      }
    } catch (error) {
      console.error('[RateLimit] Redis decrement失败:', error.message);
    }
  }

  async resetKey(key) {
    try {
      const fullKey = `${this.prefix}${key}`;
      await this.client.del(fullKey);
    } catch (error) {
      console.error('[RateLimit] Redis resetKey失败:', error.message);
    }
  }

  async shutdown() {
    // 清理资源（如果需要）
    // Redis客户端由config/redis.js管理，这里不需要关闭
  }

  // 可选：获取当前计数
  async getValue(key) {
    try {
      const fullKey = `${this.prefix}${key}`;
      const value = await this.client.get(fullKey);
      return value ? parseInt(value, 10) : 0;
    } catch (error) {
      console.error('[RateLimit] Redis getValue失败:', error.message);
      return 0;
    }
  }
}

// 通用限流配置
const createLimiter = (options) => {
  const {
    windowMs = 15 * 60 * 1000, // 默认15分钟
    max = 100, // 默认100次
    message = '请求过于频繁，请稍后再试',
    skipSuccessfulRequests = false,
    skipFailedRequests = false,
    keyGenerator = (req) => {
      // 默认使用IP地址
      return req.ip || req.connection.remoteAddress || 'unknown';
    },
    store = null // 如果不提供，会自动选择
  } = options;

  // 如果Redis可用且未提供store，使用自定义Redis存储
  if (!store && isRedisConnected()) {
    const redisClient = getRedisClientSync();
    if (redisClient) {
      store = new RedisStore({
        client: redisClient,
        prefix: 'rate-limit:'
      });
    }
  }

  return rateLimit({
    windowMs,
    max,
    message: {
      success: false,
      message
    },
    standardHeaders: true, // 返回`RateLimit-*` headers
    legacyHeaders: false, // 禁用`X-RateLimit-*` headers
    skipSuccessfulRequests,
    skipFailedRequests,
    keyGenerator,
    store
  });
};

// 登录接口限流：5次/15分钟
const loginLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: '登录尝试次数过多，请15分钟后再试',
  skipSuccessfulRequests: true
});

// AI生成接口限流：20次/分钟
const aiGenerationLimiter = createLimiter({
  windowMs: 60 * 1000,
  max: 20,
  message: '生成请求过于频繁，请稍后再试',
  keyGenerator: (req) => {
    // 使用用户ID或IP地址
    if (req.user && req.user.id) {
      return `user:${req.user.id}`;
    }
    return req.ip || req.connection.remoteAddress || 'unknown';
  }
});

// 注册接口限流：3次/小时
const registerLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  max: 3,
  message: '注册请求过于频繁，请1小时后再试',
  skipSuccessfulRequests: true
});

// 密码重置限流：5次/小时
const passwordResetLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  max: 5,
  message: '密码重置请求过于频繁，请1小时后再试',
  skipSuccessfulRequests: true
});

// 验证码请求限流：10次/15分钟
const captchaLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: '验证码请求过于频繁，请稍后再试'
});

// 通用API限流：100次/15分钟
const apiLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: 'API请求过于频繁，请稍后再试'
});

// 管理员操作限流：50次/分钟
const adminLimiter = createLimiter({
  windowMs: 60 * 1000,
  max: 50,
  message: '管理员操作过于频繁，请稍后再试',
  keyGenerator: (req) => {
    if (req.user && req.user.id) {
      return `admin:${req.user.id}`;
    }
    return req.ip || 'unknown';
  }
});

module.exports = {
  loginLimiter,
  aiGenerationLimiter,
  registerLimiter,
  passwordResetLimiter,
  captchaLimiter,
  apiLimiter,
  adminLimiter,
  createLimiter
};

