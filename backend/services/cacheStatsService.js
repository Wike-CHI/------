/**
 * 缓存统计服务
 * 负责监控和记录所有缓存操作的命中/未命中统计
 */

const { getRedisClientSync, isRedisConnected } = require('../config/redis');
const { cacheKeyBuilder, CACHE_NAMESPACES } = require('../utils/cacheKeyBuilder');
const logger = require('../utils/logger');

// 内存中的统计数据（用于快速访问）
const memoryStats = new Map();

/**
 * 缓存统计服务类
 */
class CacheStatsService {
  constructor(options = {}) {
    this.redisEnabled = options.redisEnabled !== false;
    this.statsPrefix = options.statsPrefix || 'cache_stats';
    this.ttl = options.ttl || 3600; // 统计数据保留 1 小时
    this.updateInterval = options.updateInterval || 60000; // 1分钟同步一次到 Redis
    this.syncTimer = null;
  }

  /**
   * 初始化服务
   */
  initialize() {
    if (this.redisEnabled && isRedisConnected()) {
      console.log('[CacheStatsService] Redis 已连接，启用 Redis 统计存储');
    } else {
      console.log('[CacheStatsService] Redis 未连接，使用内存统计存储');
    }

    // 启动定期同步
    this._startPeriodicSync();

    // 初始化所有命名空间的统计
    Object.values(CACHE_NAMESPACES).forEach((namespace) => {
      if (!memoryStats.has(namespace)) {
        memoryStats.set(namespace, { hits: 0, misses: 0, errors: 0 });
      }
    });
  }

  /**
   * 记录缓存命中
   * @param {string} namespace 缓存命名空间
   */
  recordHit(namespace) {
    this._incrementStat(namespace, 'hits');
  }

  /**
   * 记录缓存未命中
   * @param {string} namespace 缓存命名空间
   */
  recordMiss(namespace) {
    this._incrementStat(namespace, 'misses');
  }

  /**
   * 记录缓存错误
   * @param {string} namespace 缓存命名空间
   * @param {string} [error] 错误信息
   */
  recordError(namespace, error = null) {
    this._incrementStat(namespace, 'errors');
    if (error) {
      logger.warn(`[CacheStats] 缓存错误 [${namespace}]: ${error}`);
    }
  }

  /**
   * 记录缓存操作结果
   * @param {string} namespace 缓存命名空间
   * @param {boolean} isHit 是否命中
   */
  recordOperation(namespace, isHit) {
    if (isHit) {
      this.recordHit(namespace);
    } else {
      this.recordMiss(namespace);
    }
  }

  /**
   * 获取命名空间的统计数据
   * @param {string} namespace 缓存命名空间
   * @returns {Object} 统计数据
   */
  getStats(namespace) {
    const stats = memoryStats.get(namespace) || { hits: 0, misses: 0, errors: 0 };
    const total = stats.hits + stats.misses;
    const hitRate = total > 0 ? ((stats.hits / total) * 100).toFixed(2) : 0;

    return {
      namespace,
      hits: stats.hits,
      misses: stats.misses,
      errors: stats.errors,
      total,
      hitRate: `${hitRate}%`,
    };
  }

  /**
   * 获取所有命名空间的统计数据
   * @returns {Object} 所有命名空间的统计数据
   */
  getAllStats() {
    const result = {};
    let totalHits = 0;
    let totalMisses = 0;
    let totalErrors = 0;

    memoryStats.forEach((stats, namespace) => {
      const total = stats.hits + stats.misses;
      const hitRate = total > 0 ? ((stats.hits / total) * 100).toFixed(2) : 0;

      result[namespace] = {
        hits: stats.hits,
        misses: stats.misses,
        errors: stats.errors,
        total,
        hitRate: `${hitRate}%`,
      };

      totalHits += stats.hits;
      totalMisses += stats.misses;
      totalErrors += stats.errors;
    });

    const grandTotal = totalHits + totalMisses;
    const grandHitRate = grandTotal > 0 ? ((totalHits / grandTotal) * 100).toFixed(2) : 0;

    return {
      namespaces: result,
      summary: {
        totalHits,
        totalMisses,
        totalErrors,
        grandTotal,
        grandHitRate: `${grandHitRate}%`,
      },
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * 重置指定命名空间的统计
   * @param {string} namespace 缓存命名空间
   */
  resetStats(namespace) {
    memoryStats.set(namespace, { hits: 0, misses: 0, errors: 0 });
    this._deleteRedisStats(namespace);
    console.log(`[CacheStatsService] 已重置命名空间 ${namespace} 的统计`);
  }

  /**
   * 重置所有统计
   */
  resetAllStats() {
    Object.keys(CACHE_NAMESPACES).forEach((namespace) => {
      memoryStats.set(namespace, { hits: 0, misses: 0, errors: 0 });
    });
    this._clearAllRedisStats();
    console.log('[CacheStatsService] 已重置所有统计');
  }

  /**
   * 获取缓存命中率目标
   * @param {string} namespace 缓存命名空间
   * @returns {boolean} 是否达到目标 (> 85%)
   */
  isHitRateTargetMet(namespace) {
    const stats = memoryStats.get(namespace) || { hits: 0, misses: 0 };
    const total = stats.hits + stats.misses;
    if (total === 0) return true; // 没有数据时认为达标
    const hitRate = stats.hits / total;
    return hitRate >= 0.85;
  }

  /**
   * 生成性能报告
   * @returns {Object} 性能报告
   */
  generateReport() {
    const allStats = this.getAllStats();
    const report = {
      generatedAt: new Date().toISOString(),
      overall: {
        hitRate: allStats.summary.grandHitRate,
        targetMet: parseFloat(allStats.summary.grandHitRate) >= 85,
        totalOperations: allStats.summary.grandTotal,
      },
      namespaces: {},
    };

    // 分析每个命名空间
    Object.entries(allStats.namespaces).forEach(([namespace, stats]) => {
      const total = stats.hits + stats.misses;
      const hitRate = parseFloat(stats.hitRate);

      report.namespaces[namespace] = {
        hitRate: stats.hitRate,
        targetMet: hitRate >= 85,
        totalOperations: total,
        status: hitRate >= 85 ? 'good' : hitRate >= 60 ? 'warning' : 'critical',
      };
    });

    return report;
  }

  /**
   * 关闭服务
   */
  shutdown() {
    if (this.syncTimer) {
      clearInterval(this.syncTimer);
      this.syncTimer = null;
    }
    // 最后一次同步到 Redis
    this._syncAllToRedis();
    console.log('[CacheStatsService] 服务已关闭');
  }

  /**
   * 增加统计计数
   * @private
   */
  _incrementStat(namespace, type) {
    if (!memoryStats.has(namespace)) {
      memoryStats.set(namespace, { hits: 0, misses: 0, errors: 0 });
    }

    const stats = memoryStats.get(namespace);
    stats[type]++;

    // 异步同步到 Redis
    if (this.redisEnabled) {
      this._asyncSyncToRedis(namespace, stats);
    }
  }

  /**
   * 启动定期同步
   * @private
   */
  _startPeriodicSync() {
    if (!this.redisEnabled) return;

    this.syncTimer = setInterval(() => {
      this._syncAllToRedis();
    }, this.updateInterval);
  }

  /**
   * 异步同步到 Redis
   * @private
   */
  _asyncSyncToRedis(namespace, stats) {
    if (!isRedisConnected()) return;

    const client = getRedisClientSync();
    if (!client) return;

    const key = cacheKeyBuilder.cacheStats(namespace, 'data');
    const data = JSON.stringify({
      hits: stats.hits,
      misses: stats.misses,
      errors: stats.errors,
      updatedAt: new Date().toISOString(),
    });

    client.setEx(key, this.ttl, data).catch((err) => {
      logger.warn(`[CacheStatsService] 同步统计到 Redis 失败: ${err.message}`);
    });
  }

  /**
   * 同步所有统计到 Redis
   * @private
   */
  _syncAllToRedis() {
    if (!this.redisEnabled) return;
    if (!isRedisConnected()) return;

    memoryStats.forEach((stats, namespace) => {
      this._asyncSyncToRedis(namespace, stats);
    });
  }

  /**
   * 从 Redis 删除统计
   * @private
   */
  async _deleteRedisStats(namespace) {
    if (!isRedisConnected()) return;

    const client = getRedisClientSync();
    if (!client) return;

    const key = cacheKeyBuilder.cacheStats(namespace, 'data');
    await client.del(key);
  }

  /**
   * 清空所有 Redis 统计
   * @private
   */
  async _clearAllRedisStats() {
    if (!isRedisConnected()) return;

    const client = getRedisClientSync();
    if (!client) return;

    const keys = [];
    memoryStats.forEach((_, namespace) => {
      keys.push(cacheKeyBuilder.cacheStats(namespace, 'data'));
    });

    if (keys.length > 0) {
      await client.del(...keys);
    }
  }
}

// 创建默认实例
let cacheStatsService = null;

/**
 * 获取缓存统计服务实例
 * @param {Object} [options] 配置选项
 * @returns {CacheStatsService}
 */
const getCacheStatsService = (options = {}) => {
  if (!cacheStatsService) {
    cacheStatsService = new CacheStatsService(options);
    cacheStatsService.initialize();
  }
  return cacheStatsService;
};

/**
 * 便捷函数：记录缓存操作
 * @param {string} namespace 缓存命名空间
 * @param {boolean} isHit 是否命中
 */
const recordCacheOperation = (namespace, isHit) => {
  const service = getCacheStatsService();
  service.recordOperation(namespace, isHit);
};

/**
 * 便捷函数：记录缓存命中
 * @param {string} namespace 缓存命名空间
 */
const recordCacheHit = (namespace) => {
  const service = getCacheStatsService();
  service.recordHit(namespace);
};

/**
 * 便捷函数：记录缓存未命中
 * @param {string} namespace 缓存命名空间
 */
const recordCacheMiss = (namespace) => {
  const service = getCacheStatsService();
  service.recordMiss(namespace);
};

/**
 * 便捷函数：获取所有统计
 */
const getCacheStats = () => {
  const service = getCacheStatsService();
  return service.getAllStats();
};

/**
 * 便捷函数：获取性能报告
 */
const getCachePerformanceReport = () => {
  const service = getCacheStatsService();
  return service.generateReport();
};

module.exports = {
  CacheStatsService,
  getCacheStatsService,
  recordCacheOperation,
  recordCacheHit,
  recordCacheMiss,
  getCacheStats,
  getCachePerformanceReport,
};

