/**
 * 任务队列工具类
 * 使用Redis实现任务队列，支持高并发处理
 */

const { getRedisClientSync, isRedisConnected } = require('../config/redis');
const logger = require('./logger');

class TaskQueue {
  constructor(queueName = 'default', options = {}) {
    this.queueName = queueName;
    this.prefix = `queue:${queueName}:`;
    this.maxRetries = options.maxRetries || 3;
    this.retryDelay = options.retryDelay || 5000; // 5秒
    this.concurrency = options.concurrency || 5; // 并发数
    this.processing = new Set(); // 正在处理的任务ID
    this.workers = []; // 工作进程
  }

  /**
   * 获取Redis客户端
   */
  getRedis() {
    if (!isRedisConnected()) {
      throw new Error('Redis未连接，无法使用任务队列');
    }
    return getRedisClientSync();
  }

  /**
   * 添加任务到队列
   * @param {Object} task - 任务数据
   * @param {number} priority - 优先级（数字越大优先级越高，默认0）
   * @returns {Promise<string>} 任务ID
   */
  async addTask(task, priority = 0) {
    const redis = this.getRedis();
    const taskId = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const taskKey = `${this.prefix}task:${taskId}`;
    const queueKey = `${this.prefix}queue`;
    
    // 保存任务数据
    await redis.setEx(
      taskKey,
      3600, // 1小时过期
      JSON.stringify({
        id: taskId,
        data: task,
        status: 'pending',
        priority,
        createdAt: Date.now(),
        retries: 0
      })
    );
    
    // 添加到队列（使用有序集合，按优先级排序）
    await redis.zAdd(queueKey, {
      score: priority * 1000000 + Date.now(), // 优先级 + 时间戳
      value: taskId
    });
    
    logger.log(`[TaskQueue] 任务已添加: ${taskId} (优先级: ${priority})`);
    return taskId;
  }

  /**
   * 获取下一个待处理的任务
   * @returns {Promise<Object|null>}
   */
  async getNextTask() {
    const redis = this.getRedis();
    const queueKey = `${this.prefix}queue`;
    
    // 从有序集合中获取优先级最高的任务（分数最大的）
    const result = await redis.zRevRange(queueKey, 0, 0);
    
    if (!result || result.length === 0) {
      return null;
    }
    
    const taskId = result[0];
    const taskKey = `${this.prefix}task:${taskId}`;
    
    // 获取任务数据
    const taskData = await redis.get(taskKey);
    if (!taskData) {
      // 任务数据已过期，从队列中移除
      await redis.zRem(queueKey, taskId);
      return null;
    }
    
    const task = JSON.parse(taskData);
    
    // 检查任务是否正在处理
    if (this.processing.has(taskId)) {
      return null;
    }
    
    return task;
  }

  /**
   * 标记任务为处理中
   */
  async markProcessing(taskId) {
    const redis = this.getRedis();
    const taskKey = `${this.prefix}task:${taskId}`;
    
    this.processing.add(taskId);
    
    // 更新任务状态
    const taskData = await redis.get(taskKey);
    if (taskData) {
      const task = JSON.parse(taskData);
      task.status = 'processing';
      task.processingAt = Date.now();
      await redis.setEx(taskKey, 3600, JSON.stringify(task));
    }
    
    // 从队列中移除（防止重复处理）
    const queueKey = `${this.prefix}queue`;
    await redis.zRem(queueKey, taskId);
  }

  /**
   * 完成任务
   */
  async completeTask(taskId, result = null) {
    const redis = this.getRedis();
    const taskKey = `${this.prefix}task:${taskId}`;
    
    this.processing.delete(taskId);
    
    // 更新任务状态
    const taskData = await redis.get(taskKey);
    if (taskData) {
      const task = JSON.parse(taskData);
      task.status = 'completed';
      task.completedAt = Date.now();
      task.result = result;
      await redis.setEx(taskKey, 3600, JSON.stringify(task));
    }
    
    logger.log(`[TaskQueue] 任务已完成: ${taskId}`);
  }

  /**
   * 任务失败
   */
  async failTask(taskId, error) {
    const redis = this.getRedis();
    const taskKey = `${this.prefix}task:${taskId}`;
    
    this.processing.delete(taskId);
    
    // 获取任务数据
    const taskData = await redis.get(taskKey);
    if (!taskData) {
      return;
    }
    
    const task = JSON.parse(taskData);
    task.retries = (task.retries || 0) + 1;
    task.lastError = error.message;
    
    // 如果还有重试次数，重新加入队列
    if (task.retries < this.maxRetries) {
      task.status = 'pending';
      const queueKey = `${this.prefix}queue`;
      await redis.zAdd(queueKey, {
        score: task.priority * 1000000 + Date.now() + this.retryDelay,
        value: taskId
      });
      logger.log(`[TaskQueue] 任务重试: ${taskId} (${task.retries}/${this.maxRetries})`);
    } else {
      // 达到最大重试次数，标记为失败
      task.status = 'failed';
      task.failedAt = Date.now();
      logger.error(`[TaskQueue] 任务失败: ${taskId} (已重试${task.retries}次)`);
    }
    
    await redis.setEx(taskKey, 3600, JSON.stringify(task));
  }

  /**
   * 处理任务
   * @param {Function} processor - 任务处理函数
   */
  async processTask(task, processor) {
    const { id, data } = task;
    
    try {
      await this.markProcessing(id);
      const result = await processor(data);
      await this.completeTask(id, result);
      return result;
    } catch (error) {
      await this.failTask(id, error);
      throw error;
    }
  }

  /**
   * 启动工作进程
   * @param {Function} processor - 任务处理函数
   */
  startWorker(processor) {
    const worker = async () => {
      while (true) {
        try {
          // 检查并发数
          if (this.processing.size >= this.concurrency) {
            await new Promise(resolve => setTimeout(resolve, 1000));
            continue;
          }
          
          const task = await this.getNextTask();
          if (!task) {
            await new Promise(resolve => setTimeout(resolve, 500));
            continue;
          }
          
          // 异步处理任务（不阻塞）
          this.processTask(task, processor).catch(error => {
            logger.error(`[TaskQueue] 任务处理错误: ${task.id}`, error);
          });
        } catch (error) {
          logger.error('[TaskQueue] 工作进程错误:', error);
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }
    };
    
    this.workers.push(worker);
    worker(); // 启动工作进程
  }

  /**
   * 获取队列统计信息
   */
  async getStats() {
    const redis = this.getRedis();
    const queueKey = `${this.prefix}queue`;
    
    const pending = await redis.zCard(queueKey);
    const processing = this.processing.size;
    
    return {
      queueName: this.queueName,
      pending,
      processing,
      concurrency: this.concurrency
    };
  }
}

module.exports = TaskQueue;

