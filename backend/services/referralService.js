const User = require('../models/User');
const SystemConfig = require('../models/SystemConfig');
const logger = require('../utils/logger');

// 获取系统配置的奖励值
async function getRewardConfig() {
  try {
    const config = await SystemConfig.getConfig();
    return {
      NEW_USER: config.register_reward_referee || 50,      // 被推广人注册奖励
      REFERRER: config.register_reward_referrer || 50,     // 推广人注册奖励
      FIRST_PURCHASE: config.first_purchase_reward || 100  // 首次充值奖励
    };
  } catch (error) {
    logger.error('获取系统配置失败，使用默认值:', error);
    return {
      NEW_USER: 50,
      REFERRER: 50,
      FIRST_PURCHASE: 100
    };
  }
}

// 处理推广关系和奖励（仅首次注册时生效）
async function handleReferralRewards(newUser, referralCode) {
  if (!referralCode) return;
  
  try {
    // 检查用户是否已经注册过（如果已经有referred_by，说明不是首次注册）
    // 重新加载用户数据以确保获取最新状态
    const currentUser = await User.findById(newUser._id);
    if (currentUser.referred_by) {
      logger.info(`用户${currentUser.username}已注册过，邀请码${referralCode}无效（仅首次注册时生效）`);
      return;
    }
    
    const referrer = await User.findOne({ referral_code: referralCode });
    if (!referrer || referrer._id.equals(newUser._id)) {
      logger.warn(`无效的推广码: ${referralCode}`);
      return;
    }
    
    // 获取系统配置的奖励值
    const rewards = await getRewardConfig();
    
    // 建立推广关系（仅首次注册时）
    newUser.referred_by = referrer._id;
    await newUser.save();
    
    // 给新用户发放奖励（被推广人注册奖励）- 使用新的积分系统
    const CreditService = require('./creditService');
    await CreditService.grantRewardCredits(newUser._id, rewards.NEW_USER, {
      description: `注册奖励：使用推广码${referralCode}`,
      metadata: { type: 'referral_reward', referrer_id: referrer._id, reward_type: 'register_referee' }
    });
    
    // 给推广者发放奖励（推广人注册奖励）- 使用新的积分系统
    await CreditService.grantRewardCredits(referrer._id, rewards.REFERRER, {
      description: `推广奖励：邀请用户${newUser.username}`,
      metadata: { type: 'referral_reward', referee_id: newUser._id, reward_type: 'register_referrer' }
    });
    
    // 更新推广统计
    referrer.referral_stats.total_referrals += 1;
    referrer.referral_stats.total_earnings += rewards.REFERRER;
    await referrer.save();
    
    logger.info(`推广奖励发放成功: ${referrer.username} -> ${newUser.username}`, {
      referee_reward: rewards.NEW_USER,
      referrer_reward: rewards.REFERRER
    });
  } catch (error) {
    logger.error('处理推广奖励失败:', error);
  }
}

// 处理首次充值奖励
async function handleFirstPurchaseReward(user) {
  if (!user.referred_by) return;
  
  try {
    const referrer = await User.findById(user.referred_by);
    if (!referrer) {
      logger.warn(`推广者不存在: ${user.referred_by}`);
      return;
    }
    
    // 检查是否已经发放过首次购买奖励（通过查询积分记录）
    const CreditRecord = require('../models/CreditRecord');
    const existingReward = await CreditRecord.findOne({
      user_id: referrer._id,
      'metadata.referee_id': user._id.toString(),
      'metadata.reward_type': 'first_purchase'
    });
    
    if (existingReward) {
      logger.info(`首次购买奖励已发放，跳过: ${referrer.username} <- ${user.username}`);
      return;
    }
    
    // 获取系统配置的奖励值
    const rewards = await getRewardConfig();
    
    // 给推广者发放首次充值奖励 - 使用新的积分系统
    const CreditService = require('./creditService');
    await CreditService.grantRewardCredits(referrer._id, rewards.FIRST_PURCHASE, {
      description: `推广奖励：用户${user.username}首次购买`,
      metadata: { type: 'referral_reward', referee_id: user._id, reward_type: 'first_purchase' }
    });
    
    // 更新推广统计
    referrer.referral_stats.total_earnings += rewards.FIRST_PURCHASE;
    await referrer.save();
    
    logger.info(`首次购买奖励发放成功: ${referrer.username} <- ${user.username}`, {
      reward: rewards.FIRST_PURCHASE
    });
  } catch (error) {
    logger.error('处理首次充值奖励失败:', error);
  }
}

module.exports = { 
  handleReferralRewards, 
  handleFirstPurchaseReward,
  getRewardConfig
};

