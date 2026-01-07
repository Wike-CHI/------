/**
 * 积分控制器统一导出入口
 * 从各个功能模块统一导出所有函数，保持向后兼容
 */

// 积分记录查询模块
const { 
  getCreditRecords, 
  exportCreditRecords, 
  getCreditTransactions 
} = require('./creditQuery');

// 积分统计模块
const {
  getCreditStats,
  getCreditTypeStats,
  getCreditLeaderboard,
  getRewardCreditStats,
  getSubscriptionCreditStats
} = require('./creditStats');

// 积分余额和流水模块
const {
  getCreditBalance,
  getAllCreditFlows
} = require('./creditBalance');

// 积分调整模块
const {
  adjustUserCredits,
  batchAdjustCredits
} = require('./creditAdjust');

// 积分详情模块
const {
  getCreditDetails
} = require('./creditDetails');

// 奖励积分管理模块
const {
  getUserRewardCredits,
  grantRewardCredits,
  deductRewardCredits
} = require('./rewardCredit');

// 订阅积分管理模块
const {
  getUserSubscriptionCredits,
  grantSubscriptionCredits,
  deductSubscriptionCredits
} = require('./subscriptionCredit');

// 冻结积分管理模块
const {
  getUserFrozenCredits,
  freezeUserCredits,
  unfreezeUserCredits,
  getAllFrozenCredits
} = require('./frozenCredit');

// 统一导出（保持与原文件相同的导出结构）
module.exports = {
  // 积分记录查询
  getCreditRecords,
  exportCreditRecords,
  getCreditTransactions,
  
  // 积分统计
  getCreditStats,
  getCreditTypeStats,
  getCreditLeaderboard,
  getRewardCreditStats,
  getSubscriptionCreditStats,
  
  // 积分余额和流水
  getCreditBalance,
  getAllCreditFlows,
  
  // 积分调整
  adjustUserCredits,
  batchAdjustCredits,
  
  // 积分详情
  getCreditDetails,
  
  // 奖励积分管理
  getUserRewardCredits,
  grantRewardCredits,
  deductRewardCredits,
  
  // 订阅积分管理
  getUserSubscriptionCredits,
  grantSubscriptionCredits,
  deductSubscriptionCredits,
  
  // 冻结积分管理
  getUserFrozenCredits,
  freezeUserCredits,
  unfreezeUserCredits,
  getAllFrozenCredits
};

