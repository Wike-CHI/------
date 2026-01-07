/**
 * DashScope异步任务服务
 * 处理阿里云DashScope平台的异步任务轮询
 */

const axios = require('axios');
const logger = require('../../utils/logger');
const { 
  DASHSCOPE_MAX_POLL_ATTEMPTS, 
  DASHSCOPE_POLL_INTERVAL_MS, 
  DASHSCOPE_TASK_QUERY_TIMEOUT_MS 
} = require('./constants');

/**
 * 轮询DashScope异步任务
 * @param {string} taskId - 任务ID
 * @param {string} apiKey - API密钥
 * @returns {Promise<Object>} 任务响应数据
 */
const pollDashScopeTask = async (taskId, apiKey) => {
  let pollAttempts = 0;
  let currentTaskStatus = 'PENDING';
  
  while (pollAttempts < DASHSCOPE_MAX_POLL_ATTEMPTS && currentTaskStatus === 'PENDING') {
    await new Promise(resolve => setTimeout(resolve, DASHSCOPE_POLL_INTERVAL_MS));
    pollAttempts++;
    
    try {
      const taskQueryUrl = `https://dashscope.aliyuncs.com/api/v1/tasks/${taskId}`;
      const taskHeaders = {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      };
      
      const taskResponse = await axios.get(taskQueryUrl, {
        headers: taskHeaders,
        timeout: DASHSCOPE_TASK_QUERY_TIMEOUT_MS
      });
      
      const taskData = taskResponse.data;
      currentTaskStatus = taskData?.output?.task_status;
      
      if (currentTaskStatus === 'SUCCESS') {
        return {
          success: true,
          data: taskData,
          raw: taskData,
          status: taskResponse.status,
          headers: taskResponse.headers
        };
      } else if (currentTaskStatus === 'FAILED') {
        const errorMessage = taskData?.output?.message || taskData?.message || '异步任务执行失败';
        logger.error(`❌ [DashScope异步] 任务失败: ${errorMessage}`);
        throw new Error(`DashScope异步任务失败: ${errorMessage}`);
      }
    } catch (pollError) {
      logger.error(`❌ [DashScope异步] 轮询任务状态失败 (${pollAttempts}/${DASHSCOPE_MAX_POLL_ATTEMPTS}):`, pollError.message);
      if (pollAttempts >= DASHSCOPE_MAX_POLL_ATTEMPTS) {
        throw new Error(`DashScope异步任务轮询超时: ${pollError.message}`);
      }
    }
  }
  
  if (currentTaskStatus === 'PENDING') {
    throw new Error(`DashScope异步任务轮询超时：任务 ${taskId} 在 ${DASHSCOPE_MAX_POLL_ATTEMPTS} 次轮询后仍为 PENDING 状态`);
  }
  
  throw new Error('DashScope异步任务轮询失败');
};

module.exports = {
  pollDashScopeTask
};

