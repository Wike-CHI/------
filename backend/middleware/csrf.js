const crypto = require('crypto');
const { getRedisClientSync, isRedisConnected } = require('../config/redis');

/**
 * CSRF防护中间件
 * 为关键操作（修改密码、支付、删除等）提供CSRF保护
 */
class CSRFProtection {
  /**
   * 生成CSRF Token
   * @param {string} userId 用户ID
   * @returns {Promise<string>} CSRF Token
   */
  static async generateToken(userId) {
    try {
      if (!isRedisConnected()) {
        // Redis不可用时，使用内存存储（仅开发环境）
        if (process.env.NODE_ENV === 'development') {
          const token = crypto.randomBytes(32).toString('hex');
          // 开发环境：使用简单的内存存储（重启后失效）
          if (!this._memoryStore) {
            this._memoryStore = new Map();
          }
          this._memoryStore.set(`csrf:${userId}`, token);
          return token;
        }
        throw new Error('Redis不可用，无法生成CSRF Token');
      }

      const token = crypto.randomBytes(32).toString('hex');
      const client = getRedisClientSync();
      const key = `csrf:${userId}`;
      // CSRF Token有效期：1小时
      await client.setEx(key, 3600, token);
      return token;
    } catch (error) {
      console.error('[CSRF] 生成Token失败:', error.message);
      throw error;
    }
  }

  /**
   * 验证CSRF Token
   * @param {string} userId 用户ID
   * @param {string} token CSRF Token
   * @returns {Promise<boolean>}
   */
  static async verifyToken(userId, token) {
    try {
      if (!token) {
        return false;
      }

      if (!isRedisConnected()) {
        // Redis不可用时，使用内存存储（仅开发环境）
        if (process.env.NODE_ENV === 'development' && this._memoryStore) {
          const storedToken = this._memoryStore.get(`csrf:${userId}`);
          return storedToken === token;
        }
        // 生产环境Redis不可用：拒绝验证
        throw new Error('Redis不可用，无法验证CSRF Token');
      }

      const client = getRedisClientSync();
      const key = `csrf:${userId}`;
      const storedToken = await client.get(key);
      return storedToken === token;
    } catch (error) {
      console.error('[CSRF] 验证Token失败:', error.message);
      return false;
    }
  }

  /**
   * 删除CSRF Token（使用后删除，防止重用）
   * @param {string} userId 用户ID
   */
  static async deleteToken(userId) {
    try {
      if (!isRedisConnected()) {
        if (process.env.NODE_ENV === 'development' && this._memoryStore) {
          this._memoryStore.delete(`csrf:${userId}`);
        }
        return;
      }

      const client = getRedisClientSync();
      const key = `csrf:${userId}`;
      await client.del(key);
    } catch (error) {
      console.error('[CSRF] 删除Token失败:', error.message);
    }
  }

  /**
   * 检查Origin/Referer头（辅助CSRF防护）
   * @param {Request} req Express请求对象
   * @returns {boolean}
   */
  static checkOrigin(req) {
    const origin = req.headers.origin || req.headers.referer;
    const allowedOrigins = [
      process.env.FRONTEND_URL,
      process.env.VITE_API_URL,
      'http://localhost:5173',
      'http://localhost:3000',
      'https://kairos.xingjuai.icu',
      'https://www.kairos.xingjuai.icu'
    ].filter(Boolean);

    if (!origin) {
      // 没有Origin/Referer头，可能是同源请求或直接访问
      // 对于API请求，允许通过（但需要CSRF Token）
      return true;
    }

    // 检查Origin是否在允许列表中
    const originUrl = new URL(origin);
    return allowedOrigins.some(allowed => {
      try {
        const allowedUrl = new URL(allowed);
        return originUrl.origin === allowedUrl.origin;
      } catch {
        return false;
      }
    });
  }
}

/**
 * CSRF防护中间件
 * 用于需要CSRF保护的路由（修改密码、支付、删除等关键操作）
 */
const requireCSRF = async (req, res, next) => {
  try {
    // 检查Origin/Referer
    if (!CSRFProtection.checkOrigin(req)) {
      console.warn('⚠️ [CSRF] Origin检查失败:', {
        origin: req.headers.origin,
        referer: req.headers.referer,
        url: req.url
      });
      return res.status(403).json({
        success: false,
        message: '请求来源无效',
        code: 'INVALID_ORIGIN'
      });
    }

    // 获取CSRF Token（从请求头或请求体）
    const csrfToken = req.headers['x-csrf-token'] || req.body.csrfToken || req.query.csrfToken;
    
    if (!csrfToken) {
      return res.status(403).json({
        success: false,
        message: '缺少CSRF Token',
        code: 'MISSING_CSRF_TOKEN'
      });
    }

    // 验证用户身份（必须已认证）
    if (!req.user || !req.user.id) {
      return res.status(401).json({
        success: false,
        message: '请先登录'
      });
    }

    const userId = req.user.id || req.user._id?.toString();
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: '用户身份无效'
      });
    }

    // 验证CSRF Token
    const isValid = await CSRFProtection.verifyToken(userId, csrfToken);
    if (!isValid) {
      console.warn('⚠️ [CSRF] Token验证失败:', {
        userId,
        url: req.url,
        method: req.method
      });
      return res.status(403).json({
        success: false,
        message: 'CSRF Token无效或已过期',
        code: 'INVALID_CSRF_TOKEN'
      });
    }

    // 验证通过，删除Token（防止重用）
    await CSRFProtection.deleteToken(userId);

    next();
  } catch (error) {
    console.error('❌ [CSRF] 验证失败:', error.message);
    return res.status(500).json({
      success: false,
      message: 'CSRF验证失败，请稍后重试'
    });
  }
};

/**
 * 获取CSRF Token的接口（需要认证）
 */
const getCSRFToken = async (req, res) => {
  try {
    if (!req.user || !req.user.id) {
      return res.status(401).json({
        success: false,
        message: '请先登录'
      });
    }

    const userId = req.user.id || req.user._id?.toString();
    const token = await CSRFProtection.generateToken(userId);

    res.json({
      success: true,
      data: {
        csrfToken: token
      }
    });
  } catch (error) {
    console.error('❌ [CSRF] 生成Token失败:', error.message);
    res.status(500).json({
      success: false,
      message: '生成CSRF Token失败'
    });
  }
};

module.exports = {
  requireCSRF,
  getCSRFToken,
  CSRFProtection
};

