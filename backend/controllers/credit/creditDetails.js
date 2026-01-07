/**
 * 积分详情模块
 */

const CreditService = require('../../services/creditService');
const Subscription = require('../../models/Subscription');
const logger = require('../../utils/logger');

// 获取积分详情（包含奖励、订阅、冻结）
const getCreditDetails = async (req, res) => {
  try {
    const { userId } = req.params;
    const reqUserId = req.user?._id?.toString();
    
    // 🔒 调试：记录用户ID对比
    logger.log('🔍 [积分详情] 用户ID对比:', {
      url: req.url,
      method: req.method,
      params_userId: userId,
      req_user_id: reqUserId,
      req_user_type: req.userType,
      match: reqUserId === userId,
      timestamp: new Date().toISOString()
    });
    
    // 检查权限
    if (req.userType !== 'admin' && reqUserId !== userId) {
      logger.warn('⚠️ [积分详情] 权限检查失败:', {
        params_userId: userId,
        req_user_id: reqUserId,
        match: false
      });
      return res.status(403).json({
        success: false,
        message: '无权查看此用户的积分详情'
      });
    }

    const creditDetails = await CreditService.getUserCreditDetails(userId);
    
    // 检查用户是否有有效订阅（必须同时满足：status为active 且 end_date大于当前时间）
    // 注意：getCurrentSubscription 已经检查了 end_date > now，但为了确保准确性，我们再次验证
    const currentSubscription = await Subscription.getCurrentSubscription(userId);
    const now = new Date();
    
    // 双重验证：即使 getCurrentSubscription 返回了订阅，也要再次检查 end_date
    // 因为可能存在时区问题或数据不一致的情况
    let hasActiveSubscription = false;
    if (currentSubscription) {
      // 确保订阅状态是 active 且 end_date 确实大于当前时间
      const endDate = new Date(currentSubscription.end_date);
      // 使用 getTime() 进行精确比较，避免时区问题
      const endTime = endDate.getTime();
      const nowTime = now.getTime();
      hasActiveSubscription = currentSubscription.status === 'active' && endTime > nowTime;
      
      // 如果订阅存在但已过期，记录警告
      if (currentSubscription.status === 'active' && endTime <= nowTime) {
        logger.warn('⚠️ [积分详情] 订阅状态为active但已过期:', {
          userId,
          subscriptionId: currentSubscription._id,
          status: currentSubscription.status,
          end_date: currentSubscription.end_date,
          end_date_iso: endDate.toISOString(),
          now,
          now_iso: now.toISOString(),
          timeDiff: endTime - nowTime,
          timeDiffHours: (endTime - nowTime) / (1000 * 60 * 60)
        });
      }
    }
    
    // 额外检查：处理老用户数据不一致的情况
    // 1. 如果 getCurrentSubscription 返回 null，检查是否有过期但状态仍为active的订阅
    // 2. 如果用户完全没有订阅记录，确保 hasActiveSubscription 为 false
    if (!currentSubscription) {
      // 检查是否有任何订阅记录（包括过期但状态仍为active的）
      const anySubscription = await Subscription.findOne({
        user_id: userId
      }).sort({ created_at: -1 }); // 获取最新的订阅记录
      
      if (anySubscription) {
        const endDate = new Date(anySubscription.end_date);
        const endTime = endDate.getTime();
        const nowTime = now.getTime();
        
        // 如果订阅已过期但状态仍为active，记录警告并确保hasActiveSubscription为false
        if (anySubscription.status === 'active' && endTime <= nowTime) {
          logger.warn('⚠️ [积分详情] 发现过期但状态仍为active的订阅（老用户数据问题）:', {
            userId,
            subscriptionId: anySubscription._id,
            status: anySubscription.status,
            end_date: anySubscription.end_date,
            end_date_iso: endDate.toISOString(),
            now,
            now_iso: now.toISOString(),
            timeDiff: endTime - nowTime,
            timeDiffHours: (endTime - nowTime) / (1000 * 60 * 60)
          });
          
          // 确保 hasActiveSubscription 为 false（即使订阅状态是active，但已过期）
          hasActiveSubscription = false;
        } else {
          // 订阅状态不是active，或者没有订阅记录，hasActiveSubscription 应该为 false
          hasActiveSubscription = false;
        }
      } else {
        // 用户完全没有订阅记录（老用户可能没有订阅记录但有订阅积分）
        logger.log('ℹ️ [积分详情] 用户没有订阅记录（可能是老用户）:', {
          userId,
          req_user_id: reqUserId,
          params_userId: userId,
          match: reqUserId === userId,
          hasActiveSubscription: false,
          timestamp: new Date().toISOString()
        });
        hasActiveSubscription = false;
      }
    }
    
    
    // 计算订阅积分和奖励积分的总和
    // 极简逻辑：仅通过「订阅是否有效」决定订阅积分是否可用
    // 不再处理订阅积分自身的 frozen 状态
    
    // 统计所有订阅积分总额（包括active和frozen状态，不区分状态）
    const totalSubscriptionCredits = [
      ...creditDetails.details.active.filter(c => c.credit_source === 'subscription'),
      ...creditDetails.details.frozen.filter(c => c.credit_source === 'subscription')
    ].reduce((sum, c) => sum + c.points, 0);
    
    // 统计奖励积分总额（奖励积分永久有效）
    const totalRewardCredits = creditDetails.details.active
      .filter(c => c.credit_source === 'reward')
      .reduce((sum, c) => sum + c.points, 0);
    
    // 极简计算逻辑
    // 可用订阅积分 = 订阅有效 → 订阅积分总额；订阅过期 → 0
    // 奖励积分始终 = 奖励积分总额
    // 冻结积分 = 订阅有效 → 0；订阅过期 → 订阅积分总额（使用 creditDetails.frozen，已在 CreditService 中正确计算）
    const subscriptionCredits = hasActiveSubscription ? totalSubscriptionCredits : 0;
    const rewardCredits = totalRewardCredits;
    const frozenCredits = creditDetails.frozen; // 使用 CreditService 中已正确计算的冻结积分

    res.json({
      success: true,
      data: {
        subscription_credits: subscriptionCredits,
        reward_credits: rewardCredits,
        total_available: creditDetails.available,
        frozen_credits: frozenCredits,
        // 添加总订阅积分字段（包括active和frozen状态的所有订阅积分）
        total_subscription_credits: totalSubscriptionCredits,
        has_active_subscription: hasActiveSubscription,
        details: creditDetails.details
      }
    });
  } catch (error) {
    logger.error('Get credit details error:', error);
    res.status(500).json({
      success: false,
      message: '获取积分详情失败'
    });
  }
};

module.exports = {
  getCreditDetails
};

