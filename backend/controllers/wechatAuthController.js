const User = require('../models/User');
const logger = require('../utils/logger');
const { buildAuthPayload, parseTTLToSeconds } = require('./authController');
const { ACCESS_TOKEN_TTL, REFRESH_TOKEN_TTL } = require('../config/jwt');
const CacheManager = require('../utils/cacheManager');

// Redis key 前缀
const REDIS_KEY_PREFIX = {
  WECHAT_LOGIN_STATE: 'wechat:login:state',      // 存储state（等待授权）
  WECHAT_LOGIN_RESULT: 'wechat:login:result'     // 存储登录结果（JWT等）
};

// 常量定义
const SCENE_ID_RANGE = {
  MIN: 1,
  MAX: 100000
};

const LOGIN_RESULT_TTL = 300; // 登录结果在Redis中的有效期（5分钟）

/**
 * 验证sceneId格式
 * @param {Number} sceneId - 场景值ID
 * @returns {Boolean} 是否有效
 */
const validateSceneId = (sceneId) => {
  return sceneId && !isNaN(sceneId) && sceneId >= SCENE_ID_RANGE.MIN && sceneId <= SCENE_ID_RANGE.MAX;
};

/**
 * 验证openid格式
 * @param {String} openid - 用户OpenID
 * @returns {Boolean} 是否有效
 */
const validateOpenId = (openid) => {
  return openid && typeof openid === 'string' && openid.trim().length >= 10;
};

/**
 * 微信公众号关注事件处理（用户扫码关注后触发）
 * 由 wechatMpMessageController.js 调用
 * 
 * 核心逻辑：
 * 1. 扫码触发微信授权，公众号通过微信接口获取用户的唯一标识（OpenID）
 * 2. 系统拿到OpenID后，判断是否在自身数据库中存在对应的用户记录
 * 3. 根据"是否存在记录"执行不同逻辑：
 *    - 如果存在：匹配旧用户，更新信息，完成登录
 *    - 如果不存在：自动创建新用户（填充OpenID、昵称等微信基础信息），完成登录
 * 4. 无论"新关注/旧关注"，扫码时都能正常触发授权流程（无拦截、无额外验证）
 * 5. 只要关注了公众号就能获得OpenID，只要获取到OpenID就允许登录
 * 
 * @param {String} openid - 用户微信OpenID（微信用户的唯一标识ID，由微信官方分配）
 * @param {Number} sceneId - 场景值ID（数字类型）
 * @param {Object} userInfo - 用户信息（包含昵称、头像等）
 * @param {String} eventType - 事件类型：'subscribe'（关注事件）或 'SCAN'（扫码事件）
 * @param {String} bindToUserId - 可选：如果提供，将openid绑定到指定的已登录用户ID（用于已登录用户绑定微信）
 */
const handleFollowEvent = async (openid, sceneId, userInfo, eventType = 'subscribe', bindToUserId = null) => {
  try {
    // 确保 sceneId 是数字类型
    const numericSceneId = typeof sceneId === 'string' ? parseInt(sceneId, 10) : sceneId;
    
    logger.info('处理公众号关注事件', { openid, sceneId: numericSceneId, eventType });
    
    // 校验 sceneId 格式：必须是正整数
    if (!validateSceneId(numericSceneId)) {
      logger.warn('关注事件缺少有效的sceneId', { sceneId, openid, numericSceneId });
      return { success: false, message: `缺少有效的场景值（必须是${SCENE_ID_RANGE.MIN}-${SCENE_ID_RANGE.MAX}的正整数）` };
    }
    
    // 校验 openid 格式
    if (!validateOpenId(openid)) {
      logger.warn('关注事件openid格式无效', { openid: openid ? openid.substring(0, 10) + '...' : 'null' });
      return { success: false, message: 'OpenID格式无效，无法处理登录' };
    }
    
    // 1. 从Redis获取sceneId对应的信息
    const stateKey = CacheManager.generateKey(REDIS_KEY_PREFIX.WECHAT_LOGIN_STATE, numericSceneId.toString());
    const stateData = await CacheManager.get(stateKey);
    
    if (!stateData) {
      logger.warn('关注事件对应的sceneId不存在或已过期', { sceneId: numericSceneId, eventType });
      return { success: false, message: '二维码已过期' };
    }
    
    const { referralCode } = stateData;
    
    // 2. 查找或创建用户（普通数据库操作，不使用事务）
    let user;
    let isNewUser = false;
    
    try {
      // 如果提供了bindToUserId，说明是已登录用户绑定微信
      if (bindToUserId) {
        // 检查该openid是否已被其他用户使用
        const existingUserWithOpenid = await User.findOne({ wechat_openid: openid });
        if (existingUserWithOpenid && existingUserWithOpenid._id.toString() !== bindToUserId.toString()) {
          logger.warn('OpenID已被其他用户使用，无法绑定', { 
            bindToUserId,
            existingUserId: existingUserWithOpenid._id,
            openid: openid.substring(0, 10) + '...'
          });
          return { 
            success: false, 
            message: '该微信账号已被其他用户绑定，无法重复绑定' 
          };
        }
        
        // 查找要绑定的用户
        user = await User.findById(bindToUserId);
        if (!user) {
          return { 
            success: false, 
            message: '要绑定的用户不存在' 
          };
        }
        
        // 更新用户的微信信息
        user.wechat_openid = openid;
        if (userInfo.unionid) user.wechat_unionid = userInfo.unionid;
        if (userInfo.nickname) user.wechat_nickname = userInfo.nickname;
        if (userInfo.headimgurl) user.avatar = userInfo.headimgurl;
        user.subscribe = 1;
        user.last_login = new Date();
        
        await user.save();
        logger.info('已登录用户绑定微信成功', { userId: user._id, openid: openid.substring(0, 10) + '...' });
      } else {
        // 查找现有用户（通过openid）
        user = await User.findOne({ wechat_openid: openid });
      }
      
      if (user) {
        // 匹配到现有用户：更新用户信息并完成登录
        // 核心原则：只要OpenID匹配到用户，就允许登录，无论之前是否关注过
        user.last_login = new Date();
        if (userInfo.headimgurl) user.avatar = userInfo.headimgurl;
        // wechat_nickname 存储微信昵称（用户可自定义的显示名称）
        if (userInfo.nickname) user.wechat_nickname = userInfo.nickname;
        
        // 重要：确保更新用户的微信OpenID（微信用户的唯一标识ID）
        // OpenID 是微信官方分配给用户的唯一标识，每个公众号下的同一用户有不同的OpenID
        // 如果OpenID发生变化（例如从其他公众号迁移），更新OpenID
        if (user.wechat_openid !== openid) {
          logger.info('公众号登录：更新用户微信OpenID', { 
            userId: user._id, 
            oldOpenid: user.wechat_openid ? user.wechat_openid.substring(0, 10) + '...' : 'null',
            newOpenid: openid.substring(0, 10) + '...'
          });
          user.wechat_openid = openid; // 更新为新的微信OpenID（用户的微信ID）
        }
        
        // 更新unionid（如果存在）
        if (userInfo.unionid && userInfo.unionid !== user.wechat_unionid) {
          user.wechat_unionid = userInfo.unionid;
        }
        
        // 已通过关注状态校验（subscribe: 1），标记为已关注
        // 核心原则：只有关注状态才能登录，登录后更新数据库中的关注状态
        user.subscribe = 1; // 标记为已关注（已通过API校验）
        
        await user.save();
        
        logger.info('公众号登录：匹配到现有用户，完成登录', { 
          userId: user._id, 
          openid: openid.substring(0, 10) + '...', 
          eventType 
        });
      } else {
        // 未匹配到用户：自动创建新用户
        // 核心原则：只要获取到OpenID，就自动创建用户并完成登录，无需手动注册
        isNewUser = true;
        
        // 获取系统配置的注册赠送积分
        const SystemConfig = require('../models/SystemConfig');
        const systemConfig = await SystemConfig.getConfig();
        const registerReward = systemConfig.register_reward || 100;
        
        // 生成推广码（在创建用户前生成，避免重复）
        const referralCodeForUser = await User.generateReferralCode();
        
        // 创建用户对象（一次性设置所有字段，避免多次save）
        // 核心原则：只要获取到OpenID，就自动创建用户，填充OpenID、昵称等微信基础信息
        user = new User({
          username: userInfo.nickname || `微信用户_${openid.slice(-6)}`,
          wechat_openid: openid, // 微信OpenID：用户的微信ID（微信官方分配的唯一标识）
          wechat_unionid: userInfo.unionid || null, // 微信UnionID（如果绑定开放平台）
          wechat_nickname: userInfo.nickname || null, // 微信昵称（用户可自定义的显示名称）
          avatar: userInfo.headimgurl || null,
          gender: userInfo.sex === 1 ? '男' : (userInfo.sex === 2 ? '女' : '未知'),
          credits_balance: 0,
          business_type: '个人',
          subscribe: 1, // 扫码即表示已关注
          referral_code: referralCodeForUser // 直接设置推广码，避免第二次save
        });
        
        // 保存用户（普通数据库操作）
        await user.save();
        
        // 发放首次注册赠送积分
        // 注意：如果积分发放失败，不影响用户创建
        if (registerReward > 0) {
          try {
            const CreditService = require('../services/creditService');
            await CreditService.grantRewardCredits(user._id, registerReward, {
              description: `首次注册奖励`,
              metadata: { 
                type: 'register_reward',
                reward_type: 'register'
              }
            });
          } catch (creditError) {
            // 积分发放失败不影响用户创建，只记录日志
            logger.warn('发放注册奖励积分失败', { 
              userId: user._id, 
              error: creditError.message 
            });
          }
        }
        
        // 处理推广关系
        if (referralCode) {
          try {
            const { handleReferralRewards } = require('../services/referralService');
            await handleReferralRewards(user, referralCode);
          } catch (referralError) {
            // 推广关系处理失败不影响用户创建，只记录日志
            logger.warn('处理推广关系失败', { 
              userId: user._id, 
              error: referralError.message 
            });
          }
        }
        
        logger.info('公众号登录：创建新用户', { userId: user._id, openid });
      }
    } catch (error) {
      // 检查是否是唯一索引冲突错误
      if (error.code === 11000 || error.message.includes('duplicate key')) {
        logger.error('OpenID唯一索引冲突，可能已被其他用户使用', { 
          openid: openid.substring(0, 10) + '...',
          error: error.message 
        });
        return { 
          success: false, 
          message: '该微信账号已被其他用户绑定，无法重复绑定' 
        };
      }
      
      // 其他错误
      logger.error('保存用户信息失败', { 
        openid: openid.substring(0, 10) + '...',
        error: error.message,
        stack: error.stack
      });
      throw error; // 重新抛出错误，让外层catch处理
    }
    
    // 3. 如果是绑定微信操作（bindToUserId存在），不需要生成登录token，直接返回成功
    if (bindToUserId) {
      logger.info('已登录用户绑定微信处理成功', { 
        openid: openid.substring(0, 10) + '...', 
        userId: user._id,
        sceneId: numericSceneId 
      });
      
      // 存储绑定结果到Redis（供前端轮询获取，标记为绑定操作）
      const resultKey = CacheManager.generateKey(REDIS_KEY_PREFIX.WECHAT_LOGIN_RESULT, numericSceneId.toString());
      await CacheManager.set(resultKey, {
        status: 'bind_success', // 标记为绑定成功，不是登录
        userId: user._id.toString(),
        message: '微信绑定成功'
      }, LOGIN_RESULT_TTL);
      
      return { 
        success: true, 
        userId: user._id,
        isNewUser: false, // 绑定操作不是新用户
        isBind: true // 标记为绑定操作
      };
    }
    
    // 4. 如果是登录操作，构建系统登录态
    const authPayload = await buildAuthPayload(user, 'user');
    
    // 5. 存储登录结果到Redis（供前端轮询获取）
    const resultKey = CacheManager.generateKey(REDIS_KEY_PREFIX.WECHAT_LOGIN_RESULT, numericSceneId.toString());
    await CacheManager.set(resultKey, {
      token: authPayload.token,
      refreshToken: authPayload.refreshToken,
      userInfo: authPayload.user,
      expires_in: parseTTLToSeconds(ACCESS_TOKEN_TTL), // Access Token有效期（秒）
      refresh_expires_in: parseTTLToSeconds(REFRESH_TOKEN_TTL) // Refresh Token有效期（秒）
    }, LOGIN_RESULT_TTL);
    
    logger.info('公众号关注登录处理成功', { openid, sceneId: numericSceneId });
    
    return { 
      success: true, 
      userId: user._id,
      isNewUser 
    };
    
  } catch (error) {
    logger.error('处理公众号关注事件失败', { error: error.message, stack: error.stack });
    return { success: false, message: '处理关注事件失败' };
  }
};

module.exports = {
  handleFollowEvent,
  validateSceneId,
  validateOpenId
};