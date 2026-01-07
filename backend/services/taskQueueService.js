/**
 * 任务队列服务
 * 提供基于内存的任务队列，支持优先级调度、超时监控和自动重试
 */

const { v4: uuidv4 } = require('uuid');
const logger = require('./logger');

// 任务优先级定义（数字越小优先级越高）
const TASK_PRIORITIES = {
  CRITICAL: 1,  // 系统关键任务
  HIGH: 2,      // 付费用户任务
  NORMAL: 3,    // 普通用户任务
  LOW: 4,       // 后台异步任务
};

// 任务状态定义
const TASK_STATUS = {
  PENDING: 'pending',
  PROCESSING: 'processing',
  COMPLETED: 'completed',
  FAILED: 'failed',
  TIMEOUT: 'timeout',
  RETRYING: 'retrying',
};

/**
 * 任务类
 */
class Task {
  constructor(options) {
    this.id = options.id || uuidv4();
    this.type = options.type; // 任务类型
    this.priority = options.priority || TASK_PRIORITIES.NORMAL;
    this.payload = options.payload || {}; // 任务数据
    this.handler = options.handler; // 任务处理函数
    this.status = TASK_STATUS.PENDING;
    this.retryCount = 0;
    this.maxRetries = options.maxRetries || 2;
    this.timeout = options.timeout || 120000; // 默认 120 秒
    this.createdAt = new Date();
    this.startedAt = null;
    this.completedAt = null;
    this.error = null;
    this.result = null;
  }
}

/**
 * 任务队列服务类
 */
class TaskQueueService {
  constructor(options = {}) {
    this.queues = new Map(); // 按优先级存储队列
    this.processing = new Map(); // 正在处理的任务
    this.deadLetterQueue = []; // 死信队列
    this.workers = [];
    this.concurrency = options.concurrency || 5; // 并发 worker 数
    this.defaultTimeout = options.defaultTimeout || 120000;
    this.maxRetries = options.maxRetries || 2;
    this.stats = {
      totalEnqueued: 0,
      totalProcessed: 0,
      totalFailed: 0,
      totalRetries: 0,
      avgProcessingTime: 0,
    };
    this.isRunning = false;
    
    // 初始化优先级队列
    Object.values(TASK_PRIORITIES).forEach(priority => {
      this.queues.set(priority, []);
    });
  }

  /**
   * 启动任务队列
   */
  start() {
    if (this.isRunning) {
      console.log('[TaskQueueService] 队列已在运行中');
      return;
    }

    this.isRunning = true;
    console.log(`[TaskQueueService] 启动任务队列 (并发数: ${this.concurrency})`);

    // 启动 workers
    for (let i = 0; i < this.concurrency; i++) {
      this._startWorker(i);
    }
  }

  /**
   * 停止任务队列
   */
  stop() {
    this.isRunning = false;
    
    // 停止所有 workers
    this.workers.forEach(worker => {
      if (worker.interval) {
        clearInterval(worker.interval);
      }
    });
    this.workers = [];

    console.log('[TaskQueueService] 任务队列已停止');
  }

  /**
   * 提交任务
   * @param {Object} options 任务选项
   * @returns {string} 任务 ID
   */
  enqueue(options) {
    const task = new Task({
      ...options,
      priority: options.priority || this._getDefaultPriority(options.type),
      maxRetries: options.maxRetries || this.maxRetries,
      timeout: options.timeout || this.defaultTimeout,
    });

    const queue = this.queues.get(task.priority);
    queue.push(task);
    
    this.stats.totalEnqueued++;
    
    console.log(`[TaskQueueService] 任务已入队: ${task.id} (类型: ${task.type}, 优先级: ${task.priority})`);
    
    return task.id;
  }

  /**
   * 提交 AI 生成任务
   * @param {Object} options 任务选项
   * @returns {string} 任务 ID
   */
  enqueueAITask(options) {
    const userId = options.userId;
    const isPaidUser = options.isPaidUser || false;

    return this.enqueue({
      type: 'ai_generation',
      priority: isPaidUser ? TASK_PRIORITIES.HIGH : TASK_PRIORITIES.NORMAL,
      payload: options,
      maxRetries: 2,
      timeout: 180000, // AI 任务超时 3 分钟
    });
  }

  /**
   * 获取任务状态
   * @param {string} taskId 任务 ID
   * @returns {Object|null} 任务状态
   */
  getTaskStatus(taskId) {
    // 检查处理中的任务
    if (this.processing.has(taskId)) {
      return this._formatTaskStatus(this.processing.get(taskId));
    }

    // 检查队列中的任务
    for (const queue of this.queues.values()) {
      const task = queue.find(t => t.id === taskId);
      if (task) {
        return this._formatTaskStatus(task);
      }
    }

    return null;
  }

  /**
   * 获取队列状态
   */
  getStatus() {
    const queueStatus = {};
    let totalPending = 0;

    this.queues.forEach((queue, priority) => {
      const count = queue.length;
      totalPending += count;
      queueStatus[priority] = count;
    });

    return {
      isRunning: this.isRunning,
      concurrency: this.concurrency,
      pending: totalPending,
      processing: this.processing.size,
      deadLetter: this.deadLetterQueue.length,
      queues: queueStatus,
      stats: this.stats,
    };
  }

  /**
   * 取消任务
   * @param {string} taskId 任务 ID
   * @returns {boolean} 是否成功取消
   */
  cancelTask(taskId) {
    // 从队列中移除
    for (const queue of this.queues.values()) {
      const index = queue.findIndex(t => t.id === taskId);
      if (index !== -1) {
        queue.splice(index, 1);
        console.log(`[TaskQueueService] 任务已取消: ${taskId}`);
        return true;
      }
    }
    return false;
  }

  /**
   * 清空队列
   */
  clear() {
    this.queues.forEach(queue => queue.length = 0);
    console.log('[TaskQueueService] 队列已清空');
  }

  /**
   * 获取死信队列
   */
  getDeadLetterQueue() {
    return this.deadLetterQueue.map(task => this._formatTaskStatus(task));
  }

  /**
   * 启动 worker
   * @private
   */
  _startWorker(workerId) {
    const worker = {
      id: workerId,
      interval: null,
    };

    this.workers.push(worker);

    worker.interval = setInterval(async () => {
      if (!this.isRunning) return;

      try {
        await this._processNextTask(worker);
      } catch (error) {
        logger.error(`[TaskQueueService] Worker ${workerId} 错误:`, error);
      }
    }, 100); // 每 100ms 检查一次
  }

  /**
   * 处理下一个任务
   * @private
   */
  async _processNextTask(worker) {
    // 按优先级从高到低查找任务
    const priorities = Array.from(this.queues.keys()).sort((a, b) => a - b);

    for (const priority of priorities) {
      const queue = this.queues.get(priority);
      
      if (queue.length > 0) {
        const task = queue.shift();
        await this._executeTask(task, worker);
        break;
      }
    }
  }

  /**
   * 执行任务
   * @private
   */
  async _executeTask(task, worker) {
    task.status = TASK_STATUS.PROCESSING;
    task.startedAt = new Date();
    this.processing.set(task.id, task);

    const startTime = Date.now();

    console.log(`[TaskQueueService] 开始处理任务: ${task.id} (类型: ${task.type})`);

    try {
      // 设置超时处理
      const timeoutPromise = new Promise((_, reject) => {
        task.timeoutId = setTimeout(() => {
          reject(new Error('任务超时'));
        }, task.timeout);
      });

      // 执行任务
      const executePromise = task.handler(task.payload);
      task.result = await Promise.race([executePromise, timeoutPromise]);

      // 清除超时定时器
      if (task.timeoutId) {
        clearTimeout(task.timeoutId);
      }

      task.status = TASK_STATUS.COMPLETED;
      task.completedAt = new Date();

      this.stats.totalProcessed++;
      this._updateAvgProcessingTime(Date.now() - startTime);

      console.log(`[TaskQueueService] 任务完成: ${task.id} (耗时: ${Date.now() - startTime}ms)`);

    } catch (error) {
      task.error = error.message;
      
      // 清除超时定时器
      if (task.timeoutId) {
        clearTimeout(task.timeoutId);
      }

      // 判断是否需要重试
      if (task.retryCount < task.maxRetries && !this._isFatalError(error)) {
        task.status = TASK_STATUS.RETRYING;
        task.retryCount++;
        this.stats.totalRetries++;

        console.log(`[TaskQueueService] 任务准备重试: ${task.id} (${task.retryCount}/${task.maxRetries})`);

        // 延迟后重新入队
        setTimeout(() => {
          task.status = TASK_STATUS.PENDING;
          const queue = this.queues.get(task.priority);
          queue.push(task);
        }, task.retryCount * 1000); // 指数退避：1s, 2s...

      } else {
        task.status = TASK_STATUS.FAILED;
        this.stats.totalFailed++;

        console.log(`[TaskQueueService] 任务失败: ${task.id} - ${error.message}`);

        // 移入死信队列
        this._moveToDeadLetter(task);
      }
    } finally {
      this.processing.delete(task.id);
    }
  }

  /**
   * 判断是否为致命错误（不应重试）
   * @private
   */
  _isFatalError(error) {
    const fatalErrors = [
      'invalid',
      'not found',
      'unauthorized',
      'forbidden',
    ];
    
    return fatalErrors.some(fatal => 
      error.message.toLowerCase().includes(fatal)
    );
  }

  /**
   * 移入死信队列
   * @private
   */
  _moveToDeadLetter(task) {
    const deadTask = {
      ...task,
      failedAt: new Date(),
    };
    this.deadLetterQueue.push(deadTask);

    // 限制死信队列大小
    if (this.deadLetterQueue.length > 1000) {
      this.deadLetterQueue.shift();
    }

    console.log(`[TaskQueueService] 任务已移入死信队列: ${task.id}`);
  }

  /**
   * 获取默认优先级
   * @private
   */
  _getDefaultPriority(type) {
    const priorityMap = {
      'ai_generation': TASK_PRIORITIES.HIGH,
      'payment': TASK_PRIORITIES.CRITICAL,
      'notification': TASK_PRIORITIES.NORMAL,
      'cleanup': TASK_PRIORITIES.LOW,
    };
    return priorityMap[type] || TASK_PRIORITIES.NORMAL;
  }

  /**
   * 格式化任务状态
   * @private
   */
  _formatTaskStatus(task) {
    return {
      id: task.id,
      type: task.type,
      priority: task.priority,
      status: task.status,
      retryCount: task.retryCount,
      maxRetries: task.maxRetries,
      createdAt: task.createdAt,
      startedAt: task.startedAt,
      completedAt: task.completedAt,
      error: task.error,
    };
  }

  /**
   * 更新平均处理时间
   * @private
   */
  _updateAvgProcessingTime(time) {
    const total = this.stats.totalProcessed;
    this.stats.avgProcessingTime = 
      (this.stats.avgProcessingTime * (total - 1) + time) / total;
  }
}

// 创建默认实例
let taskQueueService = null;

/**
 * 获取任务队列服务实例
 * @param {Object} [options] 配置选项
 * @returns {TaskQueueService}
 */
const getTaskQueueService = (options = {}) => {
  if (!taskQueueService) {
    taskQueueService = new TaskQueueService(options);
    taskQueueService.start();
  }
  return taskQueueService;
};

/**
 * 提交任务（便捷函数）
 */
const enqueueTask = (options) => {
  const service = getTaskQueueService();
  return service.enqueue(options);
};

/**
 * 提交 AI 生成任务（便捷函数）
 */
const enqueueAITask = (options) => {
  const service = getTaskQueueService();
  return service.enqueueAITask(options);
};

/**
 * 获取队列状态（便捷函数）
 */
const getQueueStatus = () => {
  const service = getTaskQueueService();
  return service.getStatus();
};

module.exports = {
  TaskQueueService,
  getTaskQueueService,
  enqueueTask,
  enqueueAITask,
  getQueueStatus,
  TASK_PRIORITIES,
  TASK_STATUS,
};

