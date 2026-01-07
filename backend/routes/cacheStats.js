/**
 * 缓存统计 API 路由
 * 提供缓存命中率监控和性能报告接口
 */

const express = require('express');
const router = express.Router();
const { authenticateToken, requireAdmin } = require('../middleware/auth');
const { getCacheStatsService, getCachePerformanceReport } = require('../services/cacheStatsService');
const { getCacheWarmupService } = require('../services/cacheWarmupService');

/**
 * GET /api/cache/stats
 * 获取缓存统计信息（管理员接口）
 */
router.get('/stats', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const statsService = getCacheStatsService();
    const stats = statsService.getAllStats();

    res.json({
      success: true,
      data: stats,
    });
  } catch (error) {
    console.error('获取缓存统计失败:', error);
    res.status(500).json({
      success: false,
      message: '获取缓存统计失败',
      error: error.message,
    });
  }
});

/**
 * GET /api/cache/stats/:namespace
 * 获取指定命名空间的缓存统计
 */
router.get('/stats/:namespace', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { namespace } = req.params;
    const statsService = getCacheStatsService();
    const stats = statsService.getStats(namespace);

    res.json({
      success: true,
      data: stats,
    });
  } catch (error) {
    console.error('获取缓存统计失败:', error);
    res.status(500).json({
      success: false,
      message: '获取缓存统计失败',
      error: error.message,
    });
  }
});

/**
 * GET /api/cache/performance
 * 获取缓存性能报告
 */
router.get('/performance', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const statsService = getCacheStatsService();
    const report = statsService.generateReport();

    res.json({
      success: true,
      data: report,
    });
  } catch (error) {
    console.error('获取性能报告失败:', error);
    res.status(500).json({
      success: false,
      message: '获取性能报告失败',
      error: error.message,
    });
  }
});

/**
 * POST /api/cache/reset
 * 重置缓存统计
 */
router.post('/reset', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { namespace } = req.body;
    const statsService = getCacheStatsService();

    if (namespace) {
      statsService.resetStats(namespace);
      res.json({
        success: true,
        message: `已重置命名空间 ${namespace} 的统计`,
      });
    } else {
      statsService.resetAllStats();
      res.json({
        success: true,
        message: '已重置所有缓存统计',
      });
    }
  } catch (error) {
    console.error('重置缓存统计失败:', error);
    res.status(500).json({
      success: false,
      message: '重置缓存统计失败',
      error: error.message,
    });
  }
});

/**
 * GET /api/cache/warmup/status
 * 获取缓存预热状态
 */
router.get('/warmup/status', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const warmupService = getCacheWarmupService();
    const status = warmupService.getStatus();
    const configList = warmupService.getConfigList();

    res.json({
      success: true,
      data: {
        status,
        configList,
      },
    });
  } catch (error) {
    console.error('获取预热状态失败:', error);
    res.status(500).json({
      success: false,
      message: '获取预热状态失败',
      error: error.message,
    });
  }
});

/**
 * POST /api/cache/warmup
 * 手动触发缓存预热
 */
router.post('/warmup', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { blocking = false, configName } = req.body;
    const warmupService = getCacheWarmupService();

    let result;
    if (configName) {
      // 预热单个配置
      result = await warmupService.warmupOne(configName);
      res.json({
        success: result.success,
        message: result.success ? '预热成功' : '预热失败',
        data: result,
      });
    } else {
      // 预热所有配置
      result = await warmupService.warmup({ blocking });
      res.json({
        success: result.success,
        message: result.message,
        data: result.results,
      });
    }
  } catch (error) {
    console.error('触发缓存预热失败:', error);
    res.status(500).json({
      success: false,
      message: '触发缓存预热失败',
      error: error.message,
    });
  }
});

/**
 * GET /api/cache/namespaces
 * 获取缓存命名空间列表
 */
router.get('/namespaces', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { cacheKeyBuilder } = require('../utils/cacheKeyBuilder');
    const namespaces = cacheKeyBuilder.getNamespaces();
    const versions = cacheKeyBuilder.getVersions();

    res.json({
      success: true,
      data: {
        namespaces,
        versions,
      },
    });
  } catch (error) {
    console.error('获取命名空间列表失败:', error);
    res.status(500).json({
      success: false,
      message: '获取命名空间列表失败',
      error: error.message,
    });
  }
});

module.exports = router;

