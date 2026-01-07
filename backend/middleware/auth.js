const jwt = require('jsonwebtoken');
const User = require('../models/User');
const AdminUser = require('../models/AdminUser');
const TokenBlacklist = require('../utils/tokenBlacklist');
const { JWT_SECRET } = require('../config/jwt');
const logger = require('../utils/logger');

const authenticateToken = async (req, res, next) => {
  try {
    // 🔒 统一：只从 Authorization 头读取 Token（纯JWT方案）
    // 检查 Authorization 头格式（兼容不同大小写）
    // 注意：Express会将所有请求头转换为小写，所以应该主要检查小写版本
    const authHeader = req.headers['authorization'] || req.headers['Authorization'] || req.headers['AUTHORIZATION'];
    const token = authHeader && authHeader.split(' ')[1];

    // 🔒 修复：如果检测到Cookie中有token，记录警告并忽略（确保只使用Authorization头）
    if (req.cookies && (req.cookies.access_token || req.cookies.refresh_token || req.cookies.token)) {
      logger.warn('⚠️ [Auth Middleware] 检测到Cookie中有token，但已忽略（只使用Authorization头）', {
        url: req.url,
        method: req.method,
        hasCookieToken: !!(req.cookies.access_token || req.cookies.refresh_token || req.cookies.token),
        hasAuthHeader: !!authHeader
      });
      // 注意：不读取Cookie，继续使用Authorization头
    }

    if (!token) {
      // 🔒 安全修复：生产环境减少详细日志，避免泄露敏感信息
      if (process.env.NODE_ENV === 'development') {
        console.warn('⚠️ [Auth Middleware] Token缺失（未在Authorization头中找到）', {
        url: req.url,
        method: req.method,
        hasAuthHeader: !!authHeader,
        });
      } else {
        // 生产环境：最小化日志
        console.warn('⚠️ [Auth Middleware] Token缺失', {
          url: req.url,
          method: req.method
        });
      }
      return res.status(401).json({ success: false, message: '访问令牌缺失' });
    }

    // 🔒 统一：检查token是否在黑名单中（轻量级黑名单）
    try {
    const isBlacklisted = await TokenBlacklist.isBlacklisted(token);
    if (isBlacklisted) {
      console.warn('⚠️ [Auth Middleware] Token在黑名单中');
      return res.status(401).json({ success: false, message: '访问令牌已失效，请重新登录' });
      }
    } catch (blacklistError) {
      // 🔒 安全修复：Redis不可用时拒绝访问
      if (blacklistError.message && blacklistError.message.includes('Redis不可用')) {
        console.error('❌ [Auth Middleware] Redis不可用，拒绝token验证');
        return res.status(503).json({ 
          success: false, 
          message: '服务暂时不可用，请稍后重试',
          code: 'SERVICE_UNAVAILABLE'
        });
      }
      // 其他错误：为了安全，拒绝访问
      console.error('❌ [Auth Middleware] Token黑名单检查失败:', blacklistError.message);
      return res.status(401).json({ success: false, message: '访问令牌验证失败，请重新登录' });
    }

    // 🔒 统一：验证JWT token
    const decoded = jwt.verify(token, JWT_SECRET);
    
    // 🔒 新增：验证用户会话（仅普通用户，管理员不限制会话数）
    if (decoded.type === 'user' && decoded.jti) {
      try {
        const SessionService = require('../services/sessionService');
        const sessionExists = await SessionService.validateSession(decoded.jti);
        if (!sessionExists) {
          console.warn('⚠️ [Auth Middleware] 会话不存在或已失效:', decoded.jti);
          return res.status(401).json({ success: false, message: '会话已失效，请重新登录' });
        }
        // 更新会话活动时间（失败不影响认证，只记录警告）
        try {
          await SessionService.updateActivity(decoded.jti);
        } catch (updateError) {
          logger.warn('⚠️ [Auth Middleware] 更新会话活动时间失败:', updateError.message);
        }
      } catch (sessionError) {
        // 🔒 修复：会话验证失败应该拒绝访问（安全优先）
        logger.error('❌ [Auth Middleware] 会话验证异常:', sessionError.message);
        return res.status(401).json({ success: false, message: '会话验证失败，请重新登录' });
      }
    }

    if (decoded.type === 'admin') {
      const adminUser = await AdminUser.findById(decoded.userId);
      if (!adminUser) {
        console.warn('⚠️ [Auth Middleware] 管理员不存在:', decoded.userId);
        return res.status(401).json({ success: false, message: '管理员身份无效' });
      }
      req.user = {
        id: adminUser._id.toString(),
        type: 'admin',
        username: adminUser.username,
        role: adminUser.role
      };
      
      // 🔒 新增：管理员不更新在线状态（管理员不记录在线状态）
      req.userType = 'admin';
      return next();
    }

    const user = await User.findById(decoded.userId);
    if (!user) {
      console.warn('⚠️ [Auth Middleware] 用户不存在:', decoded.userId);
      return res.status(401).json({ success: false, message: '用户不存在或已注销' });
    }

    // 检查用户是否被封禁
    if (!user.is_active) {
      console.warn('⚠️ [Auth Middleware] 用户被封禁:', decoded.userId);
      // 将token加入黑名单，强制退出
      await TokenBlacklist.add(token);
      
      return res.status(403).json({ 
        success: false, 
        message: '账户已被封禁，无法使用。请重新注册账号',
        code: 'ACCOUNT_BANNED'
      });
    }

    req.user = user;
    req.userType = 'user';
    
    // 🔒 新增：更新用户活动时间（保持在线状态）
    try {
      const OnlineManager = require('../utils/onlineManager');
      await OnlineManager.setUserOnline(user._id.toString());
    } catch (error) {
      // 在线状态更新失败不影响请求处理
      logger.warn('⚠️ [Auth Middleware] 更新用户在线状态失败:', error.message);
    }
    
    next();
  } catch (error) {
    // 🔒 优化：Token过期是正常业务逻辑，不需要输出详细堆栈
    const isJWTError = error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError';
    
    if (isJWTError) {
      // JWT 错误（包括过期）：只记录简化信息
      if (error.name === 'TokenExpiredError') {
        // Token过期：只在开发环境记录，生产环境静默处理
        if (process.env.NODE_ENV === 'development') {
          logger.debug('⚠️ [Auth Middleware] Token已过期（正常业务逻辑）');
        }
      } else {
        // 其他JWT错误：记录简化信息
        logger.warn('⚠️ [Auth Middleware] Token验证失败:', error.message);
      }
    } else {
      // 非JWT错误：记录详细错误（可能是系统错误）
      logger.error('❌ [Auth Middleware] Token验证异常:', {
      message: error.message,
      name: error.name,
      errorCode: error.code,
        ...(process.env.NODE_ENV === 'development' && { stack: error.stack })
    });
    }
    
    // JWT 错误返回 401，其他错误返回 403
    const statusCode = isJWTError ? 401 : 403;
    return res.status(statusCode).json({ 
      success: false, 
      message: '访问令牌无效', 
      details: error.message,
      errorCode: error.name
    });
  }
};

const requireAdmin = (req, res, next) => {
  if (!req.user || req.userType !== 'admin') {
    return res.status(403).json({ success: false, message: '需要管理员权限' });
  }
  
  // 强制禁用缓存：所有管理员接口统一禁用缓存响应头
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');
  
  next();
};

const requireUserOrAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ success: false, message: '请先登录' });
  }

  if (req.userType === 'admin') {
    return next();
  }

  const targetUserId = req.params.id || req.params.userId || req.body.user_id;
  if (targetUserId && req.user._id.toString() !== targetUserId.toString()) {
    return res.status(403).json({ success: false, message: '无权访问此资源' });
  }

  next();
};

const optionalAuth = async (req, res, next) => {
  // 🔒 统一：只从 Authorization 头读取 Token（纯JWT方案）
  const authHeader = req.headers['authorization'] || req.headers['Authorization'] || req.headers['AUTHORIZATION'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return next();
  }

  try {
    // 🔒 统一：检查token是否在黑名单中（轻量级黑名单）
    try {
      const isBlacklisted = await TokenBlacklist.isBlacklisted(token);
      if (isBlacklisted) {
        // Token在黑名单中，但不阻止请求（因为是optional）
        console.warn('⚠️ [OptionalAuth] Token在黑名单中，但允许继续（optional模式）');
        return next();
      }
    } catch (blacklistError) {
      // Redis不可用或其他错误：记录但不阻止（optional模式）
      if (blacklistError.message && blacklistError.message.includes('Redis不可用')) {
        console.warn('⚠️ [OptionalAuth] Redis不可用，跳过黑名单检查（optional模式）');
      }
    }

    // 🔒 统一：验证JWT token
    const decoded = jwt.verify(token, JWT_SECRET);

    // 🔒 统一：从数据库加载用户信息（纯JWT方案，不需要Session检查）
    if (decoded.type === 'admin') {
      const adminUser = await AdminUser.findById(decoded.userId);
      if (adminUser && adminUser.is_active) {
        req.user = {
          id: adminUser._id.toString(),
          type: 'admin',
          username: adminUser.username,
          role: adminUser.role
        };
        req.userType = 'admin';
      }
      return next();
    }

    const user = await User.findById(decoded.userId);
    if (user && user.is_active) {
      req.user = user;
      req.userType = 'user';
    }
  } catch (error) {
    // 🔒 安全修复：记录错误但不阻止请求（optional模式）
    // 区分JWT错误和其他错误
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      // JWT错误：静默忽略（optional模式）
    } else {
      // 其他错误：记录日志
      // 🔒 优化：Token过期是正常业务逻辑，不需要详细日志
      if (error.name === 'TokenExpiredError') {
        // Token过期：只在开发环境记录
        if (process.env.NODE_ENV === 'development') {
          logger.debug('⚠️ [OptionalAuth] Token已过期（optional模式，正常业务逻辑）');
        }
      } else {
        // 其他错误：记录简化信息
        logger.warn('⚠️ [OptionalAuth] Token验证失败（optional模式）:', error.message);
      }
    }
  }

  next();
};

module.exports = { authenticateToken, requireAdmin, requireUserOrAdmin, optionalAuth };
