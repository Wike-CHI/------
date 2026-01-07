/**
 * 微信公众号关注登录控制器
 * 处理用户扫码关注后的登录逻辑
 */

const logger = require('../utils/logger');
const { handleFollowEvent } = require('./wechatAuthController');
const WechatMpLoginService = require('../services/wechatMpLoginService');
const CacheManager = require('../utils/cacheManager');

// Redis key 前缀（与wechatAuthController保持一致）
const REDIS_KEY_PREFIX = {
  WECHAT_LOGIN_STATE: 'wechat:login:state',
  WECHAT_LOGIN_RESULT: 'wechat:login:result'
};

// 常量定义
const SCENE_ID_RANGE = {
  MIN: 1,
  MAX: 100000
};

const MAX_SCENE_ID_ATTEMPTS = 10; // 生成唯一sceneId的最大尝试次数
const QR_CODE_EXPIRE_SECONDS = 2592000; // 二维码有效期（30天）
const LOGIN_RESULT_TTL = 300; // 登录结果在Redis中的有效期（5分钟）

/**
 * 处理用户关注事件（扫码关注服务号）
 * @param {Number|String} sceneId - 场景值（二维码参数，数字类型）
 * @param {String} openid - 用户OpenID
 * @param {String} eventKey - 原始EventKey（用于获取用户信息）
 * @param {String} eventType - 事件类型：'subscribe'（关注事件）或 'SCAN'（扫码事件）
 * @param {String} bindToUserId - 可选：如果提供，将openid绑定到指定的已登录用户ID（用于已登录用户绑定微信）
 */
const handleUserSubscribe = async (sceneId, openid, eventKey, eventType = 'subscribe', bindToUserId = null) => {
  // 将 sceneId 转换为数字类型（微信推送的 EventKey 可能是字符串格式）
  // 在函数开头定义，确保在 catch 块中也可访问
  let numericSceneId = null;
  
  try {
    numericSceneId = typeof sceneId === 'string' ? parseInt(sceneId, 10) : sceneId;
    
    logger.info('处理用户关注事件开始', { 
      sceneId: numericSceneId,
      openid: openid ? openid.substring(0, 10) + '...' : 'unknown'
    });

    // 校验 sceneId 格式：必须是正整数
    if (!numericSceneId || isNaN(numericSceneId) || numericSceneId < SCENE_ID_RANGE.MIN || numericSceneId > SCENE_ID_RANGE.MAX) {
      logger.warn('关注事件缺少有效的sceneId', { sceneId, openid, numericSceneId });
      return { success: false, message: `缺少有效的场景值（必须是${SCENE_ID_RANGE.MIN}-${SCENE_ID_RANGE.MAX}的正整数）` };
    }

    // 验证openid有效性（基本格式检查）
    const trimmedOpenid = openid?.trim();
    if (!trimmedOpenid || typeof trimmedOpenid !== 'string' || trimmedOpenid.length < 10) {
      logger.error('OpenID格式无效', { openid: openid ? openid.substring(0, 10) + '...' : 'null' });
      return { success: false, message: 'OpenID格式无效，无法处理登录' };
    }

    // 1. 调用微信「获取用户基本信息」接口，实时校验关注状态
    // 核心原则：必须获取到用户信息并校验subscribe字段，才能决定是否允许登录
    let userInfo = null; // 在外部定义，确保后续调用时不会undefined
    
    /**
     * 获取用户信息（带重试逻辑）
     * @param {Number} retryCount - 当前重试次数
     * @param {Number} maxRetries - 最大重试次数
     * @returns {Promise<Object>} 用户信息对象
     */
    const getUserInfoWithRetry = async (retryCount = 0, maxRetries = 2) => {
      try {
        const info = await WechatMpLoginService.getUserInfo(openid);
        logger.info('获取到用户信息（实时校验关注状态）', { 
          openid: openid.substring(0, 10) + '...',
          nickname: info.nickname ? info.nickname.substring(0, 10) + '...' : 'null',
          subscribe: info.subscribe,
          eventType: eventType,
          retryCount
        });
        
        // 验证API返回的openid与传入的openid一致（如果API返回了openid）
        if (info.openid && info.openid !== openid) {
          logger.warn('API返回的openid与传入不一致，使用API返回的openid', {
            original: openid.substring(0, 10) + '...',
            apiReturned: info.openid.substring(0, 10) + '...'
          });
          // 使用API返回的openid（更可靠）
          openid = info.openid;
        }
        
        // 根据subscribe字段判定关注状态
        // 核心原则：只有关注状态（subscribe: 1）才能登录
        // subscribe: 1 -> 已关注，允许登录，如果没有用户就创建新用户
        // subscribe: 0 -> 未关注，不允许登录，需要先关注
        // 注意：微信API返回的subscribe字段是数字类型（0 或 1），需要确保类型正确
        const subscribeStatus = Number(info.subscribe);
        
        // 检查subscribe字段是否有效（必须是0或1）
        if (isNaN(subscribeStatus) || (subscribeStatus !== 0 && subscribeStatus !== 1)) {
          logger.error('subscribe字段格式无效', { 
            openid: openid.substring(0, 10) + '...',
            subscribe: info.subscribe,
            subscribeStatus,
            eventType
          });
          throw new Error('subscribe字段格式无效');
        }
        
        // 特殊处理：如果是关注事件（subscribe）但API返回subscribe=0，可能是微信接口状态同步延迟
        // 增加重试机制（最多重试2次，每次延迟1秒）
        if (subscribeStatus === 0 && eventType === 'subscribe' && retryCount < maxRetries) {
          logger.warn('关注事件但API返回subscribe=0，可能是状态同步延迟，准备重试', { 
            openid: openid.substring(0, 10) + '...',
            retryCount,
            maxRetries,
            delay: '1秒'
          });
          
          // 延迟1秒后重试
          await new Promise(resolve => setTimeout(resolve, 1000));
          return await getUserInfoWithRetry(retryCount + 1, maxRetries);
        }
        
        if (subscribeStatus === 0) {
          // 未关注，不允许登录，需要先关注
          logger.warn('用户未关注公众号，不允许登录', { 
            openid: openid.substring(0, 10) + '...',
            eventType,
            subscribe: subscribeStatus,
            retryCount
          });
          throw new Error('NOT_SUBSCRIBED');
        }
        
        // subscribe: 1，已关注，允许登录
        // 如果没有用户，会自动创建新用户
        logger.info('关注状态校验通过（subscribe: 1），允许登录', { 
          openid: openid.substring(0, 10) + '...',
          subscribe: subscribeStatus,
          eventType,
          retryCount
        });
        
        return info;
      } catch (error) {
        // 如果是重试逻辑中的NOT_SUBSCRIBED错误，直接抛出
        if (error.message === 'NOT_SUBSCRIBED') {
          throw error;
        }
        
        // 如果是重试次数未达到上限，且是关注事件，继续重试
        if (retryCount < maxRetries && eventType === 'subscribe') {
          const errorCode = error.code || '';
          const errorMessage = error.message || '';
          
          // 非严重错误才重试（网络错误等）
          const criticalErrors = [
            'OPENID_INVALID',
            'ACCESS_TOKEN_INVALID',
            'INVALID_APPID',
            'INVALID_ACCESS_TOKEN',
            'API_UNAUTHORIZED'
          ];
          
          if (!criticalErrors.includes(errorCode)) {
            logger.warn('获取用户信息失败，准备重试', { 
              openid: openid ? openid.substring(0, 10) + '...' : 'null',
              error: errorMessage,
              retryCount,
              maxRetries,
              delay: '1秒'
            });
            
            // 延迟1秒后重试
            await new Promise(resolve => setTimeout(resolve, 1000));
            return await getUserInfoWithRetry(retryCount + 1, maxRetries);
          }
        }
        
        // 其他情况，抛出错误
        throw error;
      }
    };
    
    try {
      userInfo = await getUserInfoWithRetry();
    } catch (error) {
      // 获取用户信息失败，根据错误类型决定是否继续
      const errorCode = error.code || '';
      const errorMessage = error.message || '';
      
      // 如果是NOT_SUBSCRIBED错误（未关注），直接返回
      if (errorMessage === 'NOT_SUBSCRIBED') {
        return { 
          success: false, 
          message: '请先关注公众号后再登录',
          code: 'NOT_SUBSCRIBED',
          subscribe: 0
        };
      }
      
      // 如果是openid无效或access_token失效等严重错误，不允许登录
      const criticalErrors = [
        'OPENID_INVALID',
        'ACCESS_TOKEN_INVALID',
        'INVALID_APPID',
        'INVALID_ACCESS_TOKEN',
        'API_UNAUTHORIZED'
      ];
      
      if (criticalErrors.includes(errorCode)) {
        logger.error('获取用户信息失败，错误严重，不允许登录', { 
          openid: openid ? openid.substring(0, 10) + '...' : 'null',
          errorCode,
          error: errorMessage 
        });
        return { 
          success: false, 
          message: `微信登录失败: ${errorMessage.split(':')[0] || errorMessage}`,
          code: errorCode
        };
      }
      
      // 其他错误（如网络错误），不允许登录（必须获取到用户信息才能校验关注状态）
      logger.error('获取用户信息失败，无法校验关注状态，不允许登录', { 
        openid: openid ? openid.substring(0, 10) + '...' : 'null',
        error: errorMessage,
        errorCode
      });
      
      return { 
        success: false, 
        message: '无法获取用户信息，请稍后重试',
        code: 'GET_USER_INFO_FAILED'
      };
    }
    
    // 确保userInfo已成功获取（防御性检查）
    if (!userInfo) {
      logger.error('userInfo未定义，无法继续处理', { 
        openid: openid ? openid.substring(0, 10) + '...' : 'null'
      });
      return { 
        success: false, 
        message: '获取用户信息失败，请稍后重试',
        code: 'USER_INFO_UNDEFINED'
      };
    }

    // 2. 检查是否是绑定微信的场景（从stateData中获取bindToUserId，如果函数参数中提供了则优先使用）
    let finalBindToUserId = bindToUserId;
    if (!finalBindToUserId) {
      const stateKey = CacheManager.generateKey(REDIS_KEY_PREFIX.WECHAT_LOGIN_STATE, numericSceneId.toString());
      const stateData = await CacheManager.get(stateKey);
      finalBindToUserId = stateData?.bindToUserId || null;
    }
    
    // 3. 调用关注事件处理函数（使用数字类型的 sceneId，传递事件类型和bindToUserId）
    const result = await handleFollowEvent(openid, numericSceneId, userInfo, eventType, finalBindToUserId);

    if (result.success) {
      logger.info('用户关注登录处理成功', { 
        openid: openid.substring(0, 10) + '...',
        userId: result.userId,
        isNewUser: result.isNewUser
      });
    } else {
      logger.error('用户关注登录处理失败', { 
        openid: openid.substring(0, 10) + '...',
        error: result.message 
      });
    }

    return result;

  } catch (error) {
    logger.error('处理用户关注事件异常', { 
      error: error.message, 
      stack: error.stack,
      sceneId: numericSceneId || sceneId,
      openid: openid ? openid.substring(0, 10) + '...' : 'unknown'
    });
    
    return { 
      success: false, 
      message: '处理关注事件异常' 
    };
  }
};

/**
 * 生成唯一的sceneId（数字类型，范围 1-100000），使用Redis去重
 * @returns {Promise<Number|null>} 生成的sceneId，失败返回null
 */
const generateUniqueSceneId = async () => {
  let sceneId = null;
  let attempts = 0;
  
  while (!sceneId && attempts < MAX_SCENE_ID_ATTEMPTS) {
    const candidateId = Math.floor(Math.random() * SCENE_ID_RANGE.MAX) + SCENE_ID_RANGE.MIN;
    const stateKey = CacheManager.generateKey(REDIS_KEY_PREFIX.WECHAT_LOGIN_STATE, candidateId.toString());
    
    // 检查Redis中是否已存在（去重）
    const exists = await CacheManager.exists(stateKey);
    if (!exists) {
      sceneId = candidateId;
      break;
    }
    attempts++;
  }
  
  if (!sceneId) {
    logger.error('生成唯一sceneId失败，尝试次数过多', { attempts: MAX_SCENE_ID_ATTEMPTS });
  }
  
  return sceneId;
};

/**
 * 生成关注登录二维码
 * 直接实现，避免循环依赖
 */
const generateSubscribeQRCode = async (req, res) => {
  try {
    // 验证微信服务号配置
    if (!process.env.WECHAT_MP_APP_ID || !process.env.WECHAT_MP_APP_SECRET) {
      logger.error('微信服务号配置缺失');
      return res.status(500).json({
        success: false,
        message: '微信登录功能未配置，请联系管理员'
      });
    }
    
    // 获取邀请码（兼容GET和POST）
    const referralCode = req.query.referral_code || req.body?.referral_code;
    
    // 生成唯一的sceneId
    const sceneId = await generateUniqueSceneId();
    if (!sceneId) {
      return res.status(500).json({
        success: false,
        message: '生成二维码失败，请稍后重试'
      });
    }
    
    logger.info('开始生成公众号关注登录二维码', { 
      sceneId,
      hasReferralCode: !!referralCode
    });
    
    // 1. 调用微信服务生成带参数二维码（30天有效期）
    const qrResult = await WechatMpLoginService.createQRCode(sceneId, QR_CODE_EXPIRE_SECONDS);
    
    // 2. 存储登录状态到Redis（等待用户关注）
    const stateKey = CacheManager.generateKey(REDIS_KEY_PREFIX.WECHAT_LOGIN_STATE, sceneId.toString());
    await CacheManager.set(stateKey, { 
      status: 'pending', // 等待关注
      sceneId,
      createdAt: Date.now(),
      referralCode: referralCode || null,
      qrCodeUrl: qrResult.qrCodeUrl
    }, QR_CODE_EXPIRE_SECONDS); // 与二维码相同的有效期（30天）
    
    logger.info('公众号关注登录二维码生成成功', { 
      sceneId,
      qrCodeUrl: qrResult.qrCodeUrl.substring(0, 50) + '...'
    });
    
    // 3. 返回给前端
    res.json({
      success: true,
      data: {
        qr_code_url: qrResult.qrCodeUrl, // 关注二维码URL
        state: sceneId, // 前端轮询的state
        scene_id: sceneId, // 兼容前端原有字段
        expire_seconds: qrResult.expireSeconds // 二维码有效期
      }
    });
    
  } catch (error) {
    logger.error('生成公众号关注登录二维码失败', { 
      error: error.message, 
      stack: error.stack 
    });
    
    res.status(500).json({
      success: false,
      message: '生成登录二维码失败，请稍后重试'
    });
  }
};

/**
 * 检查关注登录状态
 * 直接实现，避免循环依赖
 */
const checkSubscribeStatus = async (req, res) => {
  try {
    const { sceneId } = req.params;

    // 校验 sceneId 格式：必须是正整数
    if (!sceneId || !/^\d+$/.test(sceneId)) {
      return res.status(400).json({
        success: false,
        message: 'sceneId参数格式错误（必须是正整数）'
      });
    }

    // 将 sceneId 转换为数字类型
    const numericSceneId = parseInt(sceneId, 10);
    
    // 验证是否为正整数
    if (numericSceneId < SCENE_ID_RANGE.MIN || numericSceneId > SCENE_ID_RANGE.MAX) {
      return res.status(400).json({
        success: false,
        message: `sceneId参数超出有效范围（${SCENE_ID_RANGE.MIN}-${SCENE_ID_RANGE.MAX}）`
      });
    }

    // 1. 检查Redis中是否有登录/绑定结果（用户已关注并授权）
    const resultKey = CacheManager.generateKey(REDIS_KEY_PREFIX.WECHAT_LOGIN_RESULT, numericSceneId.toString());
    const loginResult = await CacheManager.get(resultKey);

    if (loginResult) {
      // 清理Redis数据
      await CacheManager.del(resultKey);
      const stateKey = CacheManager.generateKey(REDIS_KEY_PREFIX.WECHAT_LOGIN_STATE, numericSceneId.toString());
      await CacheManager.del(stateKey);

      // 如果是绑定操作（bindToUserId存在），返回绑定成功结果
      if (loginResult.status === 'bind_success') {
        return res.json({
          success: true,
          data: {
            status: 'bind_success',
            message: loginResult.message || '微信绑定成功',
            userId: loginResult.userId
          }
        });
      }

      // 如果是登录操作，返回token
      return res.json({
        success: true,
        data: {
          status: 'success',
          token: loginResult.token,
          refreshToken: loginResult.refreshToken,
          userInfo: loginResult.userInfo
        }
      });
    }

    // 2. 检查sceneId是否还存在（二维码是否过期）
    const stateKey = CacheManager.generateKey(REDIS_KEY_PREFIX.WECHAT_LOGIN_STATE, numericSceneId.toString());
    const stateData = await CacheManager.get(stateKey);

    if (!stateData) {
      // 二维码已过期
      return res.json({
        success: true,
        data: {
          status: 'expired',
          message: '二维码已过期，请重新生成'
        }
      });
    }

    // 3. 还在等待用户关注
    return res.json({
      success: true,
      data: {
        status: 'pending',
        message: '请使用微信扫描二维码关注公众号'
      }
    });

  } catch (error) {
    logger.error('检查公众号关注登录状态失败', { 
      error: error.message, 
      sceneId: req.params.sceneId
    });
    
    res.status(500).json({
      success: false,
      message: '检查登录状态失败，请稍后重试'
    });
  }
};

/**
 * 生成绑定微信二维码（已登录用户绑定微信）
 * 需要用户已登录（通过authenticateToken中间件验证）
 */
const generateBindWechatQRCode = async (req, res) => {
  try {
    // 验证微信服务号配置
    if (!process.env.WECHAT_MP_APP_ID || !process.env.WECHAT_MP_APP_SECRET) {
      logger.error('微信服务号配置缺失');
      return res.status(500).json({
        success: false,
        message: '微信绑定功能未配置，请联系管理员'
      });
    }
    
    // 获取当前登录用户ID
    const userId = req.user._id || req.user.id;
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: '用户未登录，无法绑定微信'
      });
    }
    
    // 检查用户是否已绑定微信
    const User = require('../models/User');
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: '用户不存在'
      });
    }
    
    if (user.wechat_openid) {
      return res.status(400).json({
        success: false,
        message: '您已绑定微信，如需换绑请先解绑'
      });
    }
    
    // 生成唯一的sceneId
    const sceneId = await generateUniqueSceneId();
    if (!sceneId) {
      return res.status(500).json({
        success: false,
        message: '生成二维码失败，请稍后重试'
      });
    }
    
    logger.info('开始生成绑定微信二维码', { 
      sceneId,
      userId: userId.toString()
    });
    
    // 1. 调用微信服务生成带参数二维码（30天有效期）
    const qrResult = await WechatMpLoginService.createQRCode(sceneId, QR_CODE_EXPIRE_SECONDS);
    
    // 2. 存储绑定状态到Redis（包含bindToUserId，用于后续绑定）
    const stateKey = CacheManager.generateKey(REDIS_KEY_PREFIX.WECHAT_LOGIN_STATE, sceneId.toString());
    await CacheManager.set(stateKey, { 
      status: 'pending', // 等待关注
      sceneId,
      createdAt: Date.now(),
      bindToUserId: userId.toString(), // 标记为绑定操作
      qrCodeUrl: qrResult.qrCodeUrl
    }, QR_CODE_EXPIRE_SECONDS); // 与二维码相同的有效期（30天）
    
    logger.info('绑定微信二维码生成成功', { 
      sceneId,
      userId: userId.toString(),
      qrCodeUrl: qrResult.qrCodeUrl.substring(0, 50) + '...'
    });
    
    // 3. 返回给前端
    res.json({
      success: true,
      data: {
        qr_code_url: qrResult.qrCodeUrl, // 关注二维码URL
        state: sceneId, // 前端轮询的state
        scene_id: sceneId, // 兼容前端原有字段
        expire_seconds: qrResult.expireSeconds // 二维码有效期
      }
    });
    
  } catch (error) {
    logger.error('生成绑定微信二维码失败', { 
      error: error.message, 
      stack: error.stack 
    });
    
    res.status(500).json({
      success: false,
      message: '生成绑定二维码失败，请稍后重试'
    });
  }
};

module.exports = {
  handleUserSubscribe,
  generateSubscribeQRCode,
  checkSubscribeStatus,
  generateBindWechatQRCode
};