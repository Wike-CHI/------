const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const User = require('../models/User');
const logger = require('../utils/logger');
const AdminUser = require('../models/AdminUser');
const TokenBlacklist = require('../utils/tokenBlacklist');
const smsService = require('../services/smsService');
const {
  JWT_SECRET,
  JWT_REFRESH_SECRET,
  ACCESS_TOKEN_TTL,
  REFRESH_TOKEN_TTL
} = require('../config/jwt');
const { changePasswordForAccount } = require('../services/passwordService');
const { normalizeUser } = require('../middleware/dataNormalization');
const AIGeneration = require('../models/AIGeneration');

/**
 * 将 TTL 字符串（如 '90d', '1h', '7d'）转换为秒数
 * @param {string} ttl - TTL 字符串，格式：数字+单位（d=天, h=小时, m=分钟, s=秒）
 * @returns {number} 秒数
 */
const parseTTLToSeconds = (ttl) => {
  // 先计算配置的默认值（ACCESS_TOKEN_TTL）的秒数，作为后备默认值
  const calculateDefaultSeconds = () => {
    const defaultTTL = ACCESS_TOKEN_TTL || '3h';
    const match = defaultTTL.match(/^(\d+)([dhms])$/i);
    if (match) {
      const value = parseInt(match[1], 10);
      const unit = match[2].toLowerCase();
      switch (unit) {
        case 'd': return value * 24 * 60 * 60;
        case 'h': return value * 60 * 60;
        case 'm': return value * 60;
        case 's': return value;
      }
    }
    // 如果配置的默认值也解析失败，使用 90 天作为最终后备（这种情况不应该发生）
    return 90 * 24 * 60 * 60;
  };
  
  const defaultSeconds = calculateDefaultSeconds();
  
  if (!ttl || typeof ttl !== 'string') {
    return defaultSeconds;
  }
  
  const match = ttl.match(/^(\d+)([dhms])$/i);
  if (!match) {
    return defaultSeconds;
  }
  
  const value = parseInt(match[1], 10);
  const unit = match[2].toLowerCase();
  
  switch (unit) {
    case 'd': return value * 24 * 60 * 60; // 天
    case 'h': return value * 60 * 60; // 小时
    case 'm': return value * 60; // 分钟
    case 's': return value; // 秒
    default: return defaultSeconds;
  }
};

// 构建访问令牌（3小时有效期，用于日常接口鉴权）
// 🔒 安全增强：添加jti (JWT ID) 字段，支持精确撤销单个token
const generateAccessToken = (userId, type = 'user', expiresIn = ACCESS_TOKEN_TTL) => {
  const crypto = require('crypto');
  // 生成唯一的JWT ID：用户ID + 时间戳 + 随机数
  const jti = crypto.randomBytes(16).toString('hex');
  return jwt.sign(
    { userId, type, jti }, // 添加jti字段
    JWT_SECRET,
    { expiresIn }
  );
};

// 构建刷新令牌（7天有效期，用于免登录/自动登录）
// 🔒 安全增强：添加jti (JWT ID) 字段，支持精确撤销单个token
const generateRefreshToken = (userId, type = 'user', expiresIn = REFRESH_TOKEN_TTL) => {
  const crypto = require('crypto');
  // 生成唯一的JWT ID：用户ID + 时间戳 + 随机数
  const jti = crypto.randomBytes(16).toString('hex');
  return jwt.sign(
    { userId, type, jti }, // 添加jti字段
    JWT_REFRESH_SECRET,
    { expiresIn }
  );
};

const sanitizeUser = (userDoc) => {
  // 使用normalizeUser确保微信字段正确标准化
  const normalized = normalizeUser(userDoc);
  // 删除敏感字段
  delete normalized.password_hash;
  delete normalized.verification_token;
  delete normalized.reset_password_token;
  return normalized;
};

const sanitizeAdmin = (adminDoc) => ({
  id: adminDoc._id,
  username: adminDoc.username || adminDoc.phone,
  phone: adminDoc.phone,
  role: adminDoc.role
});

const buildAuthPayload = async (accountDoc, type = 'user', req = null) => {
  const sanitizedUser = type === 'admin'
    ? sanitizeAdmin(accountDoc)
    : sanitizeUser(accountDoc);

  // 🔒 修复：登录成功后，生成登录态 Key（而非清理黑名单）
  // 添加日志溯源，记录登录来源
  const TokenBlacklist = require('../utils/tokenBlacklist');
  const logContext = req ? {
    reason: 'login_success',
    ip: req.ip || req.connection?.remoteAddress || 'unknown',
    path: req.path || req.url || 'unknown',
    method: req.method || 'unknown'
  } : {
    reason: 'login_success',
    ip: 'internal',
    path: 'buildAuthPayload',
    method: 'POST'
  };
  
  // 🔒 统一：确保 userId 格式一致（统一转换为字符串）
  const userIdString = accountDoc._id.toString();
  
  // 🔒 统一：纯JWT方案，不需要设置 Session，直接生成 Token
  const accessToken = generateAccessToken(userIdString, type);
  const refreshToken = generateRefreshToken(userIdString, type);
  
  // 从token中提取jti（JWT ID）
  const decoded = jwt.decode(accessToken);
  const jti = decoded?.jti;

  // 🔒 新增：创建用户会话（仅普通用户，管理员不限制会话数）
  if (type === 'user' && jti) {
    try {
      const SessionService = require('../services/sessionService');
      const ipAddress = req ? (req.ip || req.connection?.remoteAddress || null) : null;
      const userAgent = req ? (req.get('user-agent') || null) : null;
      
      await SessionService.createSession({
        userId: userIdString,
        jti,
        token: accessToken,
        refreshToken: refreshToken,
        ipAddress,
        userAgent
      });
      logger.debug('✅ [Login] 已创建用户会话:', { userId: userIdString, jti });
    } catch (error) {
      // 会话创建失败不影响登录流程，但记录警告
      logger.warn('⚠️ [Login] 创建用户会话失败:', error.message);
    }
  }

  // 🔒 新增：设置用户在线状态（仅普通用户，管理员不记录在线状态）
  if (type === 'user') {
    try {
      const OnlineManager = require('../utils/onlineManager');
      await OnlineManager.setUserOnline(userIdString);
      logger.debug('✅ [Login] 已设置用户在线状态:', { userId: userIdString });
    } catch (error) {
      // 在线状态设置失败不影响登录流程
      logger.warn('⚠️ [Login] 设置用户在线状态失败:', error.message);
    }
  }

  return {
    user: sanitizedUser,
    token: accessToken,
    refreshToken: refreshToken,
    // 🔒 修复：返回 Token 信息，用于设置 Cookie
    _tokens: {
      accessToken,
      refreshToken
    }
  };
};

// 用户注册（遵循奥卡姆剃刀原则，已废弃，仅保留手机号验证码注册）
// 注意：此接口已废弃，注册请使用 /api/auth/phone-login（自动判断登录/注册）
const registerUser = async (req, res) => {
  return res.status(410).json({
    success: false,
    message: '此注册方式已废弃，请使用手机号验证码注册'
  });
};

// 用户登录（调试用，仅用于开发环境）
const loginUser = async (req, res) => {
  // 只在开发环境启用账号密码登录
  if (process.env.NODE_ENV !== 'development') {
    return res.status(410).json({
      success: false,
      message: '此登录方式已废弃，请使用手机号验证码登录或微信登录'
    });
  }
  
  try {
    const { username, password } = req.body;

    const user = await User.findOne({ username });
    if (!user) {
      return res.status(401).json({
        success: false,
        message: '用户名或密码错误'
      });
    }

    const isValidPassword = await user.validatePassword(password);
    if (!isValidPassword) {
      return res.status(401).json({
        success: false,
        message: '用户名或密码错误'
      });
    }

    const authPayload = await buildAuthPayload(user, 'user');
    authPayload.expires_in = parseTTLToSeconds(ACCESS_TOKEN_TTL); // Access Token有效期（秒）
    authPayload.refresh_expires_in = parseTTLToSeconds(REFRESH_TOKEN_TTL); // Refresh Token有效期（秒）

    res.json({
      success: true,
      message: '登录成功',
      data: authPayload
    });
  } catch (error) {
    logger.error('User login error:', error);
    res.status(500).json({
      success: false,
      message: '登录失败，请稍后重试'
    });
  }
};

// 管理员登录（支持用户名密码和手机验证码两种方式）
const adminLogin = async (req, res) => {
  try {
    const { username, password, phone, code } = req.body;

    let adminUser = null;

    // 方式1：手机验证码登录
    if (phone && code) {
      // 验证手机号格式
      if (!/^1[3-9]\d{9}$/.test(phone)) {
        return res.status(400).json({
          success: false,
          message: '请输入有效的手机号码'
        });
      }

      // 验证验证码
      const verifyResult = await smsService.verifyCode(phone, code);
      if (!verifyResult.valid) {
        return res.status(400).json({
          success: false,
          message: verifyResult.message || '验证码错误或已过期',
          code: 'INVALID_CODE'
        });
      }

      // 查找管理员（优先通过手机号查找）
      adminUser = await AdminUser.findOne({ phone });
      
      if (!adminUser) {
        return res.status(401).json({
          success: false,
          message: '该手机号未绑定管理员账户'
        });
      }
    }
    // 方式2：用户名密码登录
    else if (username && password) {
      adminUser = await AdminUser.findOne({ username });
      if (!adminUser) {
        return res.status(401).json({
          success: false,
          message: '用户名或密码错误'
        });
      }

      const isValidPassword = await adminUser.validatePassword(password);
      if (!isValidPassword) {
        return res.status(401).json({
          success: false,
          message: '用户名或密码错误'
        });
      }
    } else {
      return res.status(400).json({
        success: false,
        message: '请提供用户名密码或手机验证码'
      });
    }

    // 检查账户状态
    if (!adminUser.is_active) {
      return res.status(403).json({
        success: false,
        message: '账户已被禁用'
      });
    }

    // 检查账户是否被锁定
    if (adminUser.isLocked()) {
      return res.status(403).json({
        success: false,
        message: '账户已被锁定，请稍后再试'
      });
    }

    // 更新最后登录时间
    await adminUser.updateLastLogin();

    const authPayload = await buildAuthPayload(adminUser, 'admin', req);
    authPayload.expires_in = parseTTLToSeconds(ACCESS_TOKEN_TTL); // Access Token有效期（秒）
    authPayload.refresh_expires_in = parseTTLToSeconds(REFRESH_TOKEN_TTL); // Refresh Token有效期（秒）

    // 🔒 统一：纯JWT方案，不设置 Cookie，只返回 token
    // 删除内部 Token 字段（不返回给前端）
    delete authPayload._tokens;

    res.json({
      success: true,
      message: '管理员登录成功',
      data: authPayload
    });
  } catch (error) {
    logger.error('Admin login error:', error);
    res.status(500).json({
      success: false,
      message: '登录失败，请稍后重试'
    });
  }
};

// 获取当前用户信息
const getCurrentUser = async (req, res) => {
  try {
    if (req.userType === 'admin') {
      const adminUser = await AdminUser.findById(req.user.id);
      if (!adminUser) {
        return res.error('管理员不存在', null, 404);
      }

      return res.success({
        user: sanitizeAdmin(adminUser)
      }, '获取管理员信息成功');
    }

    const targetUserId = req.user._id;
    const user = await User.findById(targetUserId);
    if (!user) {
      return res.error('用户不存在', null, 404);
    }

    const outputData = await AIGeneration.find({ user_id: targetUserId });
    const outputDataList = outputData.map(item => item.output_data);
      
    // 使用标准化用户数据
    const normalizedUser = normalizeUser(user);
    normalizedUser.outputDataList = outputDataList;
    return res.success({
      user: normalizedUser
    }, '获取用户信息成功');
  } catch (error) {
    logger.error('Get current user error:', error);
    return res.error('获取用户信息失败');
  }
};

// 刷新令牌
const refreshToken = async (req, res) => {
  const DistributedLock = require('../utils/distributedLock');
  let lockValue = null;
  
  try {
    // 🔒 统一：只从请求体读取 Refresh Token（纯JWT方案）
    const refreshTokenInput = req.body?.refreshToken;
    
    if (!refreshTokenInput) {
      return res.status(400).json({
        success: false,
        message: '缺少刷新令牌'
      });
    }

    // 🔒 修复：先验证 JWT 格式，获取 jti 用于锁的键
    let decoded;
    try {
      decoded = jwt.verify(refreshTokenInput, JWT_REFRESH_SECRET);
    } catch (jwtError) {
      logger.warn('⚠️ [RefreshToken] JWT 验证失败:', jwtError.message);
      if (jwtError.name === 'JsonWebTokenError' || jwtError.name === 'TokenExpiredError') {
        return res.status(401).json({
          success: false,
          message: '无效的刷新令牌'
        });
      }
      throw jwtError;
    }

    // 🔒 修复：使用分布式锁防止同一 refresh token 被并发使用
    // 锁的键使用 refresh token 的 jti（JWT ID），确保同一 token 只能被使用一次
    const lockKey = `refresh_token:${decoded.jti || refreshTokenInput.substring(0, 20)}`;
    const lockTTL = 5; // 锁的过期时间（秒），刷新操作应该在5秒内完成
    
    try {
      const lockResult = await DistributedLock.acquire(lockKey, lockTTL);
      if (!lockResult.acquired) {
        logger.warn('⚠️ [RefreshToken] 无法获取分布式锁，可能正在被其他请求使用');
        return res.status(429).json({
          success: false,
          message: '刷新令牌正在处理中，请稍后重试',
          code: 'REFRESH_IN_PROGRESS'
        });
      }
      lockValue = lockResult.lockValue;
      logger.debug('✅ [RefreshToken] 已获取分布式锁');
    } catch (lockError) {
      logger.error('❌ [RefreshToken] 获取分布式锁失败:', lockError.message);
      // 如果无法获取锁，拒绝请求（安全优先）
      return res.status(503).json({
        success: false,
        message: '服务暂时不可用，请稍后重试',
        code: 'SERVICE_UNAVAILABLE'
      });
    }

    try {
      // 🔒 安全检查1：在锁内再次检查 refresh token 是否在黑名单中（双重检查）
    try {
      const isBlacklisted = await TokenBlacklist.isBlacklisted(refreshTokenInput);
      if (isBlacklisted) {
          logger.warn('⚠️ [RefreshToken] Refresh token在黑名单中（锁内检查）');
        return res.status(401).json({
          success: false,
          message: '刷新令牌已失效，请重新登录'
        });
      }
    } catch (blacklistError) {
      // 🔒 安全修复：Redis不可用时拒绝访问
      if (blacklistError.message && blacklistError.message.includes('Redis不可用')) {
        logger.error('❌ [RefreshToken] Redis不可用，拒绝刷新token');
        return res.status(503).json({
          success: false,
          message: '服务暂时不可用，请稍后重试',
          code: 'SERVICE_UNAVAILABLE'
        });
      }
      // 其他错误：为了安全，拒绝访问
      logger.error('❌ [RefreshToken] Token黑名单检查失败:', blacklistError.message);
      return res.status(401).json({
        success: false,
        message: '刷新令牌验证失败，请重新登录'
      });
    }

    const isAdmin = decoded.type === 'admin';
    const targetModel = isAdmin ? AdminUser : User;
    const account = await targetModel.findById(decoded.userId);
    if (!account) {
      return res.status(401).json({
        success: false,
        message: '用户不存在'
      });
    }

    // 🔒 安全检查2：检查用户状态（是否被封禁）
    if (!account.is_active) {
      logger.warn('⚠️ [RefreshToken] 用户已被封禁:', decoded.userId);
      // 将refresh token加入黑名单，防止继续使用
      await TokenBlacklist.add(refreshTokenInput);
      
      return res.status(403).json({
        success: false,
        message: '账户已被封禁，无法刷新令牌',
        code: 'ACCOUNT_BANNED'
      });
    }

      // 🔒 统一：在锁内将旧的 Refresh Token 加入黑名单（原子性操作）
      // 如果加入黑名单失败，拒绝刷新（安全优先）
    try {
        const blacklistResult = await TokenBlacklist.add(refreshTokenInput);
        if (!blacklistResult) {
          logger.error('❌ [RefreshToken] 将旧 Refresh Token 加入黑名单失败');
          return res.status(500).json({
          success: false,
            message: '刷新令牌失败，请稍后重试',
            code: 'BLACKLIST_FAILED'
        });
      }
        logger.debug('✅ [RefreshToken] 旧 Refresh Token 已加入黑名单');
      } catch (blacklistError) {
        // 🔒 修复：如果加入黑名单失败，拒绝刷新（安全优先）
        logger.error('❌ [RefreshToken] 将旧 Refresh Token 加入黑名单异常:', blacklistError.message);
        return res.status(500).json({
          success: false,
          message: '刷新令牌失败，请稍后重试',
          code: 'BLACKLIST_ERROR'
        });
    }

    // 刷新Token：Access Token 3小时，Refresh Token 7天
    const nextToken = generateAccessToken(account._id, decoded.type, ACCESS_TOKEN_TTL);
    const nextRefreshToken = generateRefreshToken(account._id, decoded.type, REFRESH_TOKEN_TTL);
    
    // 🔒 新增：更新用户会话（仅普通用户）
    if (decoded.type === 'user' && decoded.jti) {
      try {
        const SessionService = require('../services/sessionService');
        const nextDecoded = jwt.decode(nextToken);
        const nextJti = nextDecoded?.jti;
        
        if (nextJti) {
          // 🔒 修复：先创建新会话，成功后再删除旧会话（避免丢失会话）
          const ipAddress = req ? (req.ip || req.connection?.remoteAddress || null) : null;
          const userAgent = req ? (req.get('user-agent') || null) : null;
          
          // 先创建新会话（如果已有3个会话，会自动删除最旧的1个）
          await SessionService.createSession({
            userId: account._id.toString(),
            jti: nextJti,
            token: nextToken,
            refreshToken: nextRefreshToken,
            ipAddress,
            userAgent
          });
          
          // 新会话创建成功后再删除旧会话（如果还存在）
          // 注意：如果旧会话在 createSession 时已被删除（因为是最旧的），这里会返回 false，但不影响
          const removed = await SessionService.removeSession(decoded.jti);
          if (removed) {
            logger.debug('✅ [RefreshToken] 已删除旧会话:', { oldJti: decoded.jti });
          } else {
            logger.debug('ℹ️ [RefreshToken] 旧会话已被自动删除（在创建新会话时）:', { oldJti: decoded.jti });
          }
          
          logger.debug('✅ [RefreshToken] 已更新用户会话:', { oldJti: decoded.jti, newJti: nextJti });
        }
      } catch (sessionError) {
        // 会话更新失败不影响token刷新流程，但记录警告
        logger.warn('⚠️ [RefreshToken] 更新用户会话失败:', sessionError.message);
      }
    }

      // 🔒 统一：纯JWT方案，不设置 Cookie，只返回 token

    res.json({
      success: true,
      data: {
        token: nextToken,
        refreshToken: nextRefreshToken,
        expires_in: parseTTLToSeconds(ACCESS_TOKEN_TTL), // Access Token有效期（秒）
        refresh_expires_in: parseTTLToSeconds(REFRESH_TOKEN_TTL) // Refresh Token有效期（秒）
      }
    });
    } finally {
      // 🔒 修复：确保释放分布式锁
      if (lockValue) {
        try {
          const lockKey = `refresh_token:${decoded.jti || refreshTokenInput.substring(0, 20)}`;
          await DistributedLock.release(lockKey, lockValue);
          logger.debug('✅ [RefreshToken] 已释放分布式锁');
        } catch (releaseError) {
          logger.error('❌ [RefreshToken] 释放分布式锁失败:', releaseError.message);
          // 锁释放失败不影响响应，但记录错误
        }
      }
    }
  } catch (error) {
    // 🔒 修复：确保在异常情况下也释放锁
    if (lockValue && refreshTokenInput) {
      try {
        const decoded = jwt.decode(refreshTokenInput);
        const lockKey = `refresh_token:${decoded?.jti || refreshTokenInput.substring(0, 20)}`;
        await DistributedLock.release(lockKey, lockValue);
      } catch (releaseError) {
        logger.error('❌ [RefreshToken] 异常情况下释放分布式锁失败:', releaseError.message);
      }
    }
    
    logger.error('Refresh token error:', error);
    // 区分JWT验证错误和其他错误
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: '无效的刷新令牌'
      });
    }
    res.status(500).json({
      success: false,
      message: '刷新令牌失败，请稍后重试'
    });
  }
};

// 修改密码
const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const isAdmin = req.userType === 'admin';
    const accountId = isAdmin ? req.user.id : req.user._id;

    await changePasswordForAccount({
      model: isAdmin ? AdminUser : User,
      accountId,
      currentPassword,
      newPassword
    });

    res.json({
      success: true,
      message: '密码修改成功'
    });
  } catch (error) {
    logger.error('Change password error:', error);
    res.status(error.status || 500).json({
      success: false,
      message: error.message || '修改密码失败'
    });
  }
};


// 登出
// 🔒 修复：添加日志溯源，确保只在用户主动登出时清理会话
const logout = async (req, res) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    const refreshTokenInput = req.body?.refreshToken;
    
    // 🔒 修复：记录日志溯源信息
    const logContext = {
      reason: 'user_logout', // 用户主动登出
      ip: req.ip || req.connection?.remoteAddress || 'unknown',
      path: req.path || req.url || 'unknown',
      method: req.method || 'unknown'
    };
    
    // 🔒 新增：删除用户会话（仅普通用户）
    if (token && req.userType === 'user') {
      try {
        // 🔒 修复：使用 jwt.verify 验证 token（而不是 decode），确保 token 有效
        try {
          const decoded = jwt.verify(token, JWT_SECRET);
          if (decoded && decoded.jti) {
            const SessionService = require('../services/sessionService');
            await SessionService.removeSession(decoded.jti);
            logger.debug('✅ [Logout] 已删除用户会话:', { jti: decoded.jti });
          }
        } catch (jwtError) {
          // Token 无效或已过期，尝试使用 decode 获取 jti（用于清理会话）
          const decoded = jwt.decode(token);
          if (decoded && decoded.jti) {
            const SessionService = require('../services/sessionService');
            await SessionService.removeSession(decoded.jti);
            logger.debug('✅ [Logout] 已删除用户会话（token已过期）:', { jti: decoded.jti });
          }
        }
      } catch (sessionError) {
        logger.warn('⚠️ [Logout] 删除用户会话失败:', sessionError.message);
      }
    }
    
    if (token) {
      // 将token加入黑名单
      await TokenBlacklist.add(token);
    }

    if (refreshTokenInput) {
      await TokenBlacklist.add(refreshTokenInput);
    }
    
    // 🔒 新增：清除用户在线状态
    if (req.user && req.user._id) {
      const OnlineManager = require('../utils/onlineManager');
      await OnlineManager.setUserOffline(req.user._id.toString());
      logger.debug('✅ [Logout] 已清除用户在线状态:', { userId: req.user._id.toString() });
    }
    
    logger.info('✅ [Logout] 用户主动登出:', {
      userId: req.user?.id || req.user?._id || 'unknown',
      ...logContext
    });
    
    res.json({
      success: true,
      message: '登出成功'
    });
  } catch (error) {
    logger.error('❌ [Logout] 登出失败:', {
      error: error.message,
      ip: req.ip || 'unknown',
      path: req.path || 'unknown'
    });
    res.status(500).json({
      success: false,
      message: '登出失败'
    });
  }
};

// 发送手机验证码
const sendSMSCode = async (req, res) => {
  try {
    const { phone } = req.body;

    // 验证手机号格式
    if (!phone || !/^1[3-9]\d{9}$/.test(phone)) {
      return res.status(400).json({
        success: false,
        message: '请输入有效的手机号码'
      });
    }

    // 检查是否在冷却期内（防止频繁发送，遵循奥卡姆剃刀原则，复用Redis）
    const cooldownKey = `sms:cooldown:${phone}`;
    const { getRedisClientSync, isRedisConnected } = require('../config/redis');
    if (isRedisConnected()) {
      try {
        const client = getRedisClientSync();
        const cooldown = await client.get(cooldownKey);
        if (cooldown) {
          const remaining = await client.ttl(cooldownKey);
          const remainingSeconds = remaining > 0 ? remaining : 60; // 如果TTL获取失败，默认60秒
          logger.warn(`验证码发送请求被冷却期拦截`, { phone, remaining: remainingSeconds });
          return res.status(429).json({
            success: false,
            message: `请求过于频繁，请${Math.ceil(remainingSeconds / 60)}分钟后再试`,
            code: 'RATE_LIMIT_EXCEEDED',
            remaining: remainingSeconds
          });
        }
      } catch (redisError) {
        // Redis错误时记录日志，但不阻止请求（降级处理）
        logger.error('检查冷却期时Redis错误', { error: redisError.message, phone });
        // 继续执行，不因为Redis错误而阻止发送验证码
      }
    }

    // 生成验证码
    const code = smsService.generateCode();

    // 存储验证码到Redis（5分钟过期）
    await smsService.storeCode(phone, code);

    // 发送短信（遵循"如无必要 勿增实体"原则，复用现有SMS服务）
    const sendResult = await smsService.sendCode(phone, code);

    if (!sendResult.success) {
      return res.status(500).json({
        success: false,
        message: sendResult.message || '发送验证码失败'
      });
    }

    // 设置冷却期（60秒，防止频繁发送）
    if (isRedisConnected()) {
      const client = getRedisClientSync();
      await client.setEx(cooldownKey, 60, '1'); // 60秒冷却期
    }

    res.json({
      success: true,
      message: sendResult.message || '验证码已发送',
      data: {
        expires_in: 300 // 5分钟
      }
    });
  } catch (error) {
    logger.error('Send SMS code error:', error);
    res.status(500).json({
      success: false,
      message: '发送验证码失败，请稍后重试'
    });
  }
};

// 手机号验证码登录/注册（遵循"如无必要 勿增实体"原则，单一接口处理登录和注册）
const phoneLogin = async (req, res) => {
  try {
    const { phone, code, username, referral_code } = req.body; // 移除 autoLogin 参数，统一使用 90 天有效期

    // 验证手机号格式
    if (!phone || !/^1[3-9]\d{9}$/.test(phone)) {
      return res.status(400).json({
        success: false,
        message: '请输入有效的手机号码'
      });
    }

    // 验证验证码
    if (!code || !/^\d{6}$/.test(code)) {
      return res.status(400).json({
        success: false,
        message: '请输入6位数字验证码'
      });
    }

    // 验证验证码是否正确（简化逻辑，移除过度复杂的失败计数）
    const verifyResult = await smsService.verifyCode(phone, code);
    if (!verifyResult.valid) {
      return res.status(400).json({
        success: false,
        message: verifyResult.message || '验证码错误或已过期',
        code: 'INVALID_CODE'
      });
    }

    // 查找用户
    let user = await User.findOne({ phone });

    if (user) {
      // 登录场景：用户已存在
      // 检查账户状态
      if (!user.is_active) {
        return res.status(403).json({
          success: false,
          message: '账户已被封禁，无法登录',
          code: 'ACCOUNT_BANNED'
        });
      }

      // 【修复】为老用户生成邀请码（如果还没有）
      if (!user.referral_code) {
        user.referral_code = await User.generateReferralCode();
        await user.save();
        logger.info(`手机号登录：为老用户生成邀请码: ${user.username} -> ${user.referral_code}`);
      }

      // 更新最后登录时间
      await user.updateLastLogin();

      // 生成Token：Access Token 3小时，Refresh Token 7天
      const authPayload = await buildAuthPayload(user, 'user', req);
      authPayload.expires_in = parseTTLToSeconds(ACCESS_TOKEN_TTL); // Access Token有效期（秒）
      authPayload.refresh_expires_in = parseTTLToSeconds(REFRESH_TOKEN_TTL); // Refresh Token有效期（秒）
      
      // 🔒 统一：纯JWT方案，不设置 Cookie，只返回 token
      // 删除内部 Token 字段（不返回给前端）
      delete authPayload._tokens;
      
      // 🔒 调试：记录登录返回的用户ID
      console.log('🔍 [登录] 返回用户信息:', {
        user_id: user._id.toString(),
        user_id_type: typeof user._id.toString(),
        normalized_id: authPayload.user?.id,
        normalized_id_type: typeof authPayload.user?.id,
        normalized__id: authPayload.user?._id?.toString(),
        timestamp: new Date().toISOString()
      });
      
      res.json({
        success: true,
        message: '登录成功',
        data: authPayload
      });
    } else {
      // 注册场景：用户不存在
      // 验证用户名（注册时必填，如果没有提供则自动生成）
      let finalUsername = username;
      if (!finalUsername || finalUsername.length < 2 || finalUsername.length > 50) {
        // 自动生成用户名（手机号后4位 + 随机数）
        finalUsername = `用户${phone.slice(-4)}_${Math.floor(Math.random() * 1000)}`;
      }

      // 检查用户名是否已存在，如果存在则添加后缀
      let uniqueUsername = finalUsername;
      let counter = 1;
      while (await User.findOne({ username: uniqueUsername })) {
        uniqueUsername = `${finalUsername}_${counter}`;
        counter++;
        if (counter > 100) { // 防止无限循环
          uniqueUsername = `用户${phone.slice(-4)}_${Date.now().toString().slice(-6)}`;
          break;
        }
      }

      // 获取系统配置的注册赠送积分
      const SystemConfig = require('../models/SystemConfig');
      const systemConfig = await SystemConfig.getConfig();
      const registerReward = systemConfig.register_reward || 100;

      // 创建新用户（遵循奥卡姆剃刀原则，手机号登录不需要密码）
      user = new User({
        phone,
        username: uniqueUsername,
        business_type: '个人', // 默认经营类目
        credits_balance: 0  // 初始化为0，由新的积分系统管理
      });

      await user.save();

      // 生成推广码
      user.referral_code = await User.generateReferralCode();
      await user.save();

      // 发放首次注册赠送积分（永久有效，奖励积分类型）- 使用新的积分系统
      if (registerReward > 0) {
        const CreditService = require('../services/creditService');
        await CreditService.grantRewardCredits(user._id, registerReward, {
          description: `首次注册奖励`,
          metadata: { 
            type: 'register_reward',
            reward_type: 'register'
          }
        });
      }

      // 处理推广关系
      const { handleReferralRewards } = require('../services/referralService');
      await handleReferralRewards(user, referral_code);

      // 更新最后登录时间
      await user.updateLastLogin();

      // 直接生成 90 天有效期的 token（统一长有效期）
      const authPayload = await buildAuthPayload(user, 'user', req);
      authPayload.expires_in = parseTTLToSeconds(ACCESS_TOKEN_TTL); // Access Token有效期（秒）
      authPayload.refresh_expires_in = parseTTLToSeconds(REFRESH_TOKEN_TTL); // Refresh Token有效期（秒）

      // 🔒 统一：纯JWT方案，不设置 Cookie，只返回 token
      // 删除内部 Token 字段（不返回给前端）
      delete authPayload._tokens;

      // 🔒 调试：记录注册返回的用户ID
      console.log('🔍 [注册] 返回用户信息:', {
        user_id: user._id.toString(),
        user_id_type: typeof user._id.toString(),
        normalized_id: authPayload.user?.id,
        normalized_id_type: typeof authPayload.user?.id,
        normalized__id: authPayload.user?._id?.toString(),
        timestamp: new Date().toISOString()
      });

      res.json({
        success: true,
        message: '注册成功',
        data: authPayload
      });
    }
  } catch (error) {
    logger.error('Phone login error:', error);
    res.status(500).json({
      success: false,
      message: error.message || '登录失败，请稍后重试'
    });
  }
};

// 检查手机号是否已注册
const checkPhoneExists = async (req, res) => {
  try {
    const { phone } = req.query;

    if (!phone || !/^1[3-9]\d{9}$/.test(phone)) {
      return res.status(400).json({
        success: false,
        message: '请输入有效的手机号码'
      });
    }

    const user = await User.findOne({ phone });
    
    res.json({
      success: true,
      data: {
        exists: !!user
      }
    });
  } catch (error) {
    logger.error('Check phone exists error:', error);
    res.status(500).json({
      success: false,
      message: '检查手机号失败'
    });
  }
};

// 获取当前用户的会话列表
const getSessions = async (req, res) => {
  try {
    if (req.userType !== 'user') {
      return res.status(403).json({
        success: false,
        message: '仅普通用户可查看会话列表'
      });
    }
    
    const SessionService = require('../services/sessionService');
    const sessions = await SessionService.getUserSessions(req.user._id.toString());
    
    res.json({
      success: true,
      message: '获取会话列表成功',
      data: {
        sessions,
        count: sessions.length,
        max_sessions: 3
      }
    });
  } catch (error) {
    logger.error('Get sessions error:', error);
    res.status(500).json({
      success: false,
      message: '获取会话列表失败'
    });
  }
};

// 删除指定会话（强制下线）
const removeSession = async (req, res) => {
  try {
    if (req.userType !== 'user') {
      return res.status(403).json({
        success: false,
        message: '仅普通用户可删除会话'
      });
    }
    
    const { jti } = req.body;
    if (!jti) {
      return res.status(400).json({
        success: false,
        message: '请提供会话ID (jti)'
      });
    }
    
    // 验证会话是否属于当前用户
    const SessionService = require('../services/sessionService');
    const sessions = await SessionService.getUserSessions(req.user._id.toString());
    const sessionExists = sessions.some(s => s.jti === jti);
    
    if (!sessionExists) {
      return res.status(404).json({
        success: false,
        message: '会话不存在或不属于当前用户'
      });
    }
    
    // 删除会话
    await SessionService.removeSession(jti);
    
    res.json({
      success: true,
      message: '会话已删除'
    });
  } catch (error) {
    logger.error('Remove session error:', error);
    res.status(500).json({
      success: false,
      message: '删除会话失败'
    });
  }
};

module.exports = {
  registerUser,
  loginUser,
  adminLogin,
  getCurrentUser,
  refreshToken,
  changePassword,
  logout,
  sendSMSCode,
  phoneLogin,
  checkPhoneExists,
  getSessions,
  removeSession,
  // 导出以供其他控制器复用（例如微信登录控制器）
  buildAuthPayload,
  parseTTLToSeconds
};
