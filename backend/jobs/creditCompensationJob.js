/**
 * 积分扣费补偿任务
 * 自动重试扣费失败的生成记录，确保积分最终能成功扣除
 */

const AIGeneration = require('../models/AIGeneration');
const CreditService = require('../services/creditService');
const logger = require('../utils/logger');

// 配置
const MAX_RETRY_COUNT = 5; // 最大重试次数
const RETRY_DELAY_MS = 60000; // 重试延迟（毫秒）- 1分钟
const BATCH_SIZE = 50; // 每批处理数量

/**
 * 执行补偿任务
 * 查找所有扣费状态为 'pending' 的记录，尝试重新扣费
 * @param {Object} options - 选项
 * @param {number} options.maxRetries - 最大重试次数（默认5）
 * @param {number} options.batchSize - 每批处理数量（默认50）
 * @returns {Promise<Object>} 补偿结果
 */
async function runCompensationJob(options = {}) {
  const maxRetries = options.maxRetries || MAX_RETRY_COUNT;
  const batchSize = options.batchSize || BATCH_SIZE;
  
  try {
    logger.info('🔄 [CreditCompensationJob] 开始执行积分扣费补偿任务');
    
    // 查找所有待补偿的记录（扣费状态为 pending，且重试次数未超过限制）
    const pendingRecords = await AIGeneration.find({
      credit_deduction_status: 'pending',
      credit_deduction_retry_count: { $lt: maxRetries },
      status: 'completed' // 只处理已完成的生成记录
    })
      .sort({ created_at: 1 }) // 按创建时间升序，优先处理较早的记录
      .limit(batchSize)
      .lean();
    
    if (pendingRecords.length === 0) {
      logger.info('✅ [CreditCompensationJob] 没有待补偿的记录');
      return {
        success: true,
        processed: 0,
        succeeded: 0,
        failed: 0,
        skipped: 0
      };
    }
    
    logger.info(`📋 [CreditCompensationJob] 找到 ${pendingRecords.length} 条待补偿记录`);
    
    let succeeded = 0;
    let failed = 0;
    let skipped = 0;
    
    // 批量处理
    for (const record of pendingRecords) {
      try {
        // 检查是否需要延迟重试（避免频繁重试）
        const now = new Date();
        const lastRetryAt = record.credit_deduction_last_retry_at;
        if (lastRetryAt) {
          const timeSinceLastRetry = now - new Date(lastRetryAt);
          if (timeSinceLastRetry < RETRY_DELAY_MS) {
            // 距离上次重试时间太短，跳过
            skipped++;
            continue;
          }
        }
        
        // 检查用户是否存在
        if (!record.user_id) {
          logger.warn(`⚠️ [CreditCompensationJob] 记录 ${record._id} 没有用户ID，跳过`);
          await AIGeneration.updateOne(
            { _id: record._id },
            {
              $set: {
                credit_deduction_status: 'failed',
                credit_deduction_error: '用户ID不存在'
              }
            }
          );
          skipped++;
          continue;
        }
        
        // 尝试重新扣费
        const creditCost = record.total_credits_charged || record.credits_used || 0;
        if (creditCost <= 0) {
          logger.warn(`⚠️ [CreditCompensationJob] 记录 ${record._id} 积分成本为0，标记为成功`);
          await AIGeneration.updateOne(
            { _id: record._id },
            {
              $set: {
                credit_deduction_status: 'success',
                credit_deduction_error: null
              }
            }
          );
          succeeded++;
          continue;
        }
        
        // 检查用户可用积分
        const availableCredits = await CreditService.getAvailableCredits(record.user_id);
        if (availableCredits < creditCost) {
          logger.warn(`⚠️ [CreditCompensationJob] 记录 ${record._id} 用户积分不足（需要 ${creditCost}，可用 ${availableCredits}），稍后重试`);
          // 更新重试次数和最后重试时间，但不改变状态
          await AIGeneration.updateOne(
            { _id: record._id },
            {
              $inc: { credit_deduction_retry_count: 1 },
              $set: { credit_deduction_last_retry_at: now }
            }
          );
          skipped++;
          continue;
        }
        
        // 执行扣费
        try {
          await CreditService.consumeCredits(record.user_id, creditCost, {
            description: `补偿扣费 - ${record.tool_key} 生成（记录ID: ${record._id}）`,
            metadata: {
              tool_id: record.tool_id,
              tool_key: record.tool_key,
              credit_cost: creditCost,
              generation_record_id: record._id,
              compensation: true,
              original_created_at: record.created_at
            }
          });
          
          // 扣费成功，更新记录状态
          await AIGeneration.updateOne(
            { _id: record._id },
            {
              $set: {
                credit_deduction_status: 'success',
                credit_deduction_error: null,
                credit_deduction_last_retry_at: now
              }
            }
          );
          
          succeeded++;
          logger.info(`✅ [CreditCompensationJob] 记录 ${record._id} 补偿扣费成功`);
        } catch (deductionError) {
          // 扣费失败，更新重试次数和错误信息
          const retryCount = (record.credit_deduction_retry_count || 0) + 1;
          const newStatus = retryCount >= maxRetries ? 'failed' : 'pending';
          
          await AIGeneration.updateOne(
            { _id: record._id },
            {
              $set: {
                credit_deduction_status: newStatus,
                credit_deduction_error: deductionError.message || deductionError.toString(),
                credit_deduction_retry_count: retryCount,
                credit_deduction_last_retry_at: now
              }
            }
          );
          
          if (newStatus === 'failed') {
            failed++;
            logger.error(`❌ [CreditCompensationJob] 记录 ${record._id} 补偿扣费失败（已达最大重试次数）:`, {
              error: deductionError.message,
              retryCount
            });
          } else {
            logger.warn(`⚠️ [CreditCompensationJob] 记录 ${record._id} 补偿扣费失败（将重试）:`, {
              error: deductionError.message,
              retryCount
            });
          }
        }
      } catch (recordError) {
        logger.error(`❌ [CreditCompensationJob] 处理记录 ${record._id} 时发生错误:`, {
          error: recordError.message,
          stack: recordError.stack
        });
        failed++;
      }
    }
    
    const result = {
      success: true,
      processed: pendingRecords.length,
      succeeded,
      failed,
      skipped
    };
    
    logger.info('✅ [CreditCompensationJob] 补偿任务完成', result);
    return result;
  } catch (error) {
    logger.error('❌ [CreditCompensationJob] 补偿任务执行失败:', {
      error: error.message,
      stack: error.stack
    });
    throw error;
  }
}

/**
 * 启动定时补偿任务
 * @param {Object} options - 选项
 * @param {number} options.interval - 执行间隔（毫秒，默认5分钟）
 * @returns {Object} 任务控制对象
 */
function startCompensationJob(options = {}) {
  const interval = options.interval || 5 * 60 * 1000; // 默认5分钟
  
  logger.info(`🚀 [CreditCompensationJob] 启动定时补偿任务（间隔: ${interval / 1000}秒）`);
  
  // 立即执行一次
  runCompensationJob().catch(error => {
    logger.error('❌ [CreditCompensationJob] 首次执行失败:', error);
  });
  
  // 设置定时执行
  const timer = setInterval(() => {
    runCompensationJob().catch(error => {
      logger.error('❌ [CreditCompensationJob] 定时执行失败:', error);
    });
  }, interval);
  
  return {
    stop: () => {
      clearInterval(timer);
      logger.info('🛑 [CreditCompensationJob] 定时补偿任务已停止');
    }
  };
}

module.exports = {
  runCompensationJob,
  startCompensationJob
};

