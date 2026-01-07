/**
 * 积分清理任务（管理员手动执行）
 * 清理冻结时间超过指定天数的积分记录
 * 注意：
 * 1. 此任务只能由管理员手动执行，不会自动运行
 * 2. 冻结的积分不会自动清理，保留期完全由管理员控制
 * 3. 管理员可以随时调用此函数清理冻结积分
 */

const CreditService = require('../services/creditService');
const logger = require('../utils/logger');

/**
 * 启动积分清理定时任务（已废弃，改为手动执行）
 * @deprecated 已改为手动执行，请使用 runCleanupManually() 函数
 */
function startCreditCleanupJob() {
  logger.warn('⚠️ [CreditCleanupJob] 积分清理任务已改为手动执行，不再自动清理');
  logger.warn('   请使用 runCleanupManually() 函数手动执行清理任务');
  return {
    success: false,
    message: '积分清理任务已改为手动执行，不再自动清理。请使用 runCleanupManually() 函数手动执行。'
  };
}

/**
 * 手动执行清理任务（管理员调用）
 * 清理冻结时间超过指定天数的订阅积分
 * @param {Number} graceDays - 清理冻结时间超过此天数的积分（默认30天，仅作为筛选条件）
 * @returns {Promise<Object>} 清理结果
 */
async function runCleanupManually(graceDays = 30) {
  try {
    logger.info(`🧹 [CreditCleanupJob] 管理员手动执行积分清理任务（清理冻结超过${graceDays}天的积分）`);
    
    // 调用清理服务，清理冻结时间超过指定天数的积分
    const result = await CreditService.cleanupExpiredFrozenCredits(graceDays);
    
    logger.info('✅ [CreditCleanupJob] 手动清理任务完成', {
      cleaned_count: result.cleaned_count,
      total_expired: result.total_expired,
      affected_users: result.affected_users
    });
    
    return {
      success: true,
      ...result
    };
  } catch (error) {
    logger.error('❌ [CreditCleanupJob] 手动清理任务失败', {
      error: error.message,
      stack: error.stack
    });
    throw error;
  }
}

module.exports = {
  startCreditCleanupJob,
  runCleanupManually
};

