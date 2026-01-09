/**
 * 缓存预热服务
 * 在系统启动时异步预加载常用配置数据到缓存
 */

const { getRedisClientSync, isRedisConnected } = require('../config/redis');
const { cacheKeyBuilder, CACHE_NAMESPACES } = require('../utils/cacheKeyBuilder');
const logger = require('../utils/logger');

// 需要预热的配置数据列表
const WARMUP_CONFIG_LIST = [
  {
    name: 'SystemConfig',
    namespace: CACHE_NAMESPACES.SYSTEM_CONFIG,
    loader: async () => {
      const SystemConfig = require('../models/SystemConfig');
      return await SystemConfig.getConfig();
    },
    ttl: 3600, // 1小时
  },
  {
    name: 'SubscriptionPlans',
    namespace: CACHE_NAMESPACES.SUBSCRIPTION_PLAN,
    loader: async () => {
      const SubscriptionPlan = require('../models/SubscriptionPlan');
      return await SubscriptionPlan.find({ is_active: true }).lean();
    },
    ttl: 1800, // 30分钟
  },
  {
    name: 'AiTools',
    namespace: CACHE_NAMESPACES.AI_TOOL_CONFIG,
    loader: async () => {
      const AiTool = require('../models/AiTool');
      return await AiTool.find({ enabled: true }).select('_id identifier name config').lean();
    },
    ttl: 1800, // 30分钟
  },
  {
    name: 'AiModels',
    namespace: CACHE_NAMESPACES.AI_MODEL_CONFIG,
    loader: async () => {
      const AiModel = require('../models/AiModel');
      return await AiModel.find({ is_active: true }).lean();
    },
    ttl: 1800, // 30分钟
  },
  {
    name: 'PromptTemplates',
    namespace: CACHE_NAMESPACES.PROMPT_TEMPLATE,
    loader: async () => {
      const PromptTemplate = require('../models/PromptTemplate');
      return await PromptTemplate.find({ is_active: true }).lean();
    },
    ttl: 1800, // 30分钟
  },
  {
    name: 'CreditPackages',
    namespace: CACHE_NAMESPACES.CREDIT_PACKAGE,
    loader: async () => {
      // CreditPackage 已废弃，返回空数组
      return [];
    },
    ttl: 1800,
  },
];

/**
 * 缓存预热服务类
 */
class CacheWarmupService {
  constructor(options = {}) {
    this.configList = options.configList || WARMUP_CONFIG_LIST;
    this.timeout = options.timeout || 30000; // 单个预热任务超时 30 秒
    this.concurrent = options.concurrent || 3; // 并发数
    this.isRunning = false;
    this.warmupResults = new Map();
  }

  /**
   * 执行缓存预热
   * @param {Object} options 选项
   * @param {boolean} options.blocking 是否阻塞服务启动（默认 false）
   * @param {Function} options.onProgress 进度回调
   * @returns {Promise<Object>} 预热结果
   */
  async warmup(options = {}) {
    const { blocking = false, onProgress = null } = options;

    if (this.isRunning) {
      console.log('[CacheWarmupService] 预热任务已在运行中，跳过');
      return {
        success: true,
        message: '预热任务已在运行中',
        results: this.warmupResults,
      };
    }

    this.isRunning = true;
    const startTime = Date.now();
    const results = {
      total: this.configList.length,
      success: 0,
      failed: 0,
      skipped: 0,
      details: [],
    };

    console.log(`[CacheWarmupService] 开始缓存预热 (${this.configList.length} 个配置)`);

    try {
      if (blocking) {
        // 阻塞模式：等待所有预热完成
        await this._executeWarmup(onProgress, results);
      } else {
        // 非阻塞模式：在后台执行
        this._executeWarmup(onProgress, results).catch((err) => {
          logger.error('[CacheWarmupService] 缓存预热失败:', err);
        });
      }

      const duration = Date.now() - startTime;
      results.duration = duration;

      if (blocking) {
        console.log(`[CacheWarmupService] 缓存预热完成: ${results.success}/${results.total} 成功, 耗时 ${duration}ms`);
      } else {
        console.log(`[CacheWarmupService] 缓存预热已在后台启动`);
      }

      return {
        success: true,
        message: blocking ? '缓存预热完成' : '缓存预热已在后台启动',
        results,
      };
    } catch (error) {
      logger.error('[CacheWarmupService] 缓存预热失败:', error);
      return {
        success: false,
        message: '缓存预热失败',
        error: error.message,
        results,
      };
    } finally {
      if (blocking) {
        this.isRunning = false;
      }
    }
  }

  /**
   * 执行预热（内部方法）
   * @private
   */
  async _executeWarmup(onProgress, results) {
    // 检查 Redis 连接
    if (!isRedisConnected()) {
      console.log('[CacheWarmupService] Redis 未连接，跳过缓存预热');
      results.skipped = this.configList.length;
      return;
    }

    const client = getRedisClientSync();
    if (!client) {
      console.log('[CacheWarmupService] Redis 客户端不可用，跳过缓存预热');
      results.skipped = this.configList.length;
      return;
    }

    // 并发执行预热任务
    const chunks = this._chunkArray(this.configList, this.concurrent);
    
    for (const chunk of chunks) {
      const promises = chunk.map(async (config) => {
        try {
          const result = await this._warmupConfig(client, config);
          results.details.push(result);
          
          if (result.success) {
            results.success++;
          } else {
            results.failed++;
          }

          if (onProgress) {
            onProgress(result);
          }

          return result;
        } catch (error) {
          const errorResult = {
            name: config.name,
            namespace: config.namespace,
            success: false,
            error: error.message,
          };
          results.details.push(errorResult);
          results.failed++;
          return errorResult;
        }
      });

      await Promise.all(promises);
    }
  }

  /**
   * 预热单个配置
   * @private
   */
  async _warmupConfig(client, config) {
    const startTime = Date.now();
    const cacheKey = cacheKeyBuilder.build(config.namespace, 'all');

    try {
      // 加载数据
      let data;
      try {
        const timeoutPromise = new Promise((_, reject) => {
          setTimeout(() => reject(new Error('预热超时')), this.timeout);
        });
        const loadPromise = config.loader();
        data = await Promise.race([loadPromise, timeoutPromise]);
      } catch (loadError) {
        // 加载失败，标记为跳过
        return {
          name: config.name,
          namespace: config.namespace,
          success: false,
          skipped: true,
          error: `加载失败: ${loadError.message}`,
        };
      }

      // 跳过空数据
      if (!data || (Array.isArray(data) && data.length === 0)) {
        return {
          name: config.name,
          namespace: config.namespace,
          success: true,
          skipped: true,
          message: '无数据，跳过',
        };
      }

      // 存储到 Redis
      const serializedData = JSON.stringify({
        data,
        loadedAt: new Date().toISOString(),
      });

      await client.setEx(cacheKey, config.ttl, serializedData);

      const duration = Date.now() - startTime;
      console.log(`[CacheWarmupService] 预热成功: ${config.name} (${data.length} 条数据, ${duration}ms)`);

      return {
        name: config.name,
        namespace: config.namespace,
        success: true,
        dataCount: Array.isArray(data) ? data.length : 1,
        duration,
      };
    } catch (error) {
      logger.error(`[CacheWarmupService] 预热失败: ${config.name}`, error);
      return {
        name: config.name,
        namespace: config.namespace,
        success: false,
        error: error.message,
      };
    }
  }

  /**
   * 手动预热单个配置
   * @param {string} configName 配置名称
   */
  async warmupOne(configName) {
    const config = this.configList.find((c) => c.name === configName);
    if (!config) {
      throw new Error(`未找到配置: ${configName}`);
    }

    if (!isRedisConnected()) {
      throw new Error('Redis 未连接');
    }

    const client = getRedisClientSync();
    const result = await this._warmupConfig(client, config);
    return result;
  }

  /**
   * 获取预热配置列表
   */
  getConfigList() {
    return this.configList.map((config) => ({
      name: config.name,
      namespace: config.namespace,
      ttl: config.ttl,
    }));
  }

  /**
   * 检查预热状态
   */
  getStatus() {
    return {
      isRunning: this.isRunning,
      configCount: this.configList.length,
      results: this.warmupResults,
    };
  }

  /**
   * 将数组分割为块
   * @private
   */
  _chunkArray(array, size) {
    const chunks = [];
    for (let i = 0; i < array.length; i += size) {
      chunks.push(array.slice(i, i + size));
    }
    return chunks;
  }
}

// 创建默认实例
let cacheWarmupService = null;

/**
 * 获取缓存预热服务实例
 * @param {Object} [options] 配置选项
 * @returns {CacheWarmupService}
 */
const getCacheWarmupService = (options = {}) => {
  if (!cacheWarmupService) {
    cacheWarmupService = new CacheWarmupService(options);
  }
  return cacheWarmupService;
};

/**
 * 执行缓存预热（便捷函数）
 * @param {Object} options 选项
 */
const executeCacheWarmup = async (options = {}) => {
  const service = getCacheWarmupService(options);
  return await service.warmup(options);
};

module.exports = {
  CacheWarmupService,
  getCacheWarmupService,
  executeCacheWarmup,
  WARMUP_CONFIG_LIST,
};

