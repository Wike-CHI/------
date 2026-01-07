const express = require('express');
const router = express.Router();
const { authenticateToken, requireAdmin } = require('../middleware/auth');
const CacheService = require('../services/cacheService');
const { healthCheck } = require('../config/redis');
const { getCacheStatsService, getCachePerformanceReport } = require('../services/cacheStatsService');
const { getCacheWarmupService } = require('../services/cacheWarmupService');
const { cacheKeyBuilder } = require('../utils/cacheKeyBuilder');

// 缓存健康检查
router.get('/health', async (req, res) => {
  try {
    const status = await healthCheck();
    res.json({
      success: true,
      data: status
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '缓存健康检查失败',
      error: error.message
    });
  }
});

// 获取今日实时统计（管理员）
router.get('/stats/today', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const stats = await CacheService.getTodayStats();
    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    console.error('获取今日统计失败:', error);
    res.status(500).json({
      success: false,
      message: '获取今日统计失败'
    });
  }
});

// 获取排行榜（管理员）
router.get('/leaderboard/generations', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 10;
    const leaderboard = await CacheService.getGenerationLeaderboard(limit);
    
    res.json({
      success: true,
      data: leaderboard
    });
  } catch (error) {
    console.error('获取生成排行榜失败:', error);
    res.status(500).json({
      success: false,
      message: '获取排行榜失败'
    });
  }
});

// 获取积分消耗排行榜（管理员）
router.get('/leaderboard/credits', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 10;
    const leaderboard = await CacheService.getCreditsLeaderboard(limit);
    
    res.json({
      success: true,
      data: leaderboard
    });
  } catch (error) {
    console.error('获取积分排行榜失败:', error);
    res.status(500).json({
      success: false,
      message: '获取排行榜失败'
    });
  }
});

// 手动刷新平台配置缓存（管理员）
router.post('/refresh/platform-config', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const SystemConfig = require('../models/SystemConfig');
    const config = await CacheService.refreshPlatformConfig(async () => {
      return await SystemConfig.getConfig();
    });
    
    res.json({
      success: true,
      message: '平台配置缓存已刷新',
      data: config
    });
  } catch (error) {
    console.error('刷新平台配置缓存失败:', error);
    res.status(500).json({
      success: false,
      message: '刷新平台配置缓存失败',
      error: error.message
    });
  }
});

// 手动刷新模型配置缓存（管理员）
router.post('/refresh/model-config', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const AiModel = require('../models/AiModel');
    const result = await CacheService.refreshModelConfig(async () => {
      const models = await AiModel.find({})
        .populate('api_config.api_key_id', 'name service key_preview')
        .populate('created_by', 'username')
        .populate('updated_by', 'username')
        .sort({ created_at: -1 })
        .lean();
      
      return {
        models,
        pagination: {
          page: 1,
          limit: models.length,
          total: models.length,
          pages: 1
        }
      };
    });
    
    res.json({
      success: true,
      message: '模型配置缓存已刷新',
      data: result
    });
  } catch (error) {
    console.error('刷新模型配置缓存失败:', error);
    res.status(500).json({
      success: false,
      message: '刷新模型配置缓存失败',
      error: error.message
    });
  }
});

// 手动刷新工具列表缓存（管理员）
router.post('/refresh/tools-list', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const AITool = require('../models/AiTool');
    const result = await CacheService.refreshToolsList(async () => {
      const tools = await AITool.find({ enabled: true })
        .sort({ 'config.sort_order': -1, identifier: 1 })
        .lean();
      
      return {
        tools: tools.map(tool => ({
          id: tool.identifier,
          name: tool.name,
          description: tool.description,
          creditCost: tool.credit_cost,
          requiresReference: tool.config?.workflow?.require_reference || false,
          requiresPromptInput: tool.config?.workflow?.requires_prompt || false,
          workflow: tool.config?.workflow,
          showColorPicker: tool.config?.workflow?.show_color_picker || false,
          showScenePicker: tool.config?.workflow?.show_scene_picker || false
        })),
        total: tools.length
      };
    });
    
    res.json({
      success: true,
      message: '工具列表缓存已刷新',
      data: result
    });
  } catch (error) {
    console.error('刷新工具列表缓存失败:', error);
    res.status(500).json({
      success: false,
      message: '刷新工具列表缓存失败',
      error: error.message
    });
  }
});

// 清除缓存（管理员）
router.post('/clear', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { pattern, type } = req.body;
    const CacheManager = require('../utils/cacheManager');
    const { getRedisClientSync, isRedisConnected } = require('../config/redis');
    const logger = require('../utils/logger');
    
    let clearedCount = 0;
    const clearedKeys = [];
    
    if (pattern) {
      // 清除指定模式的缓存
      logger.info(`清除缓存模式: ${pattern}`);
      if (isRedisConnected()) {
        const client = getRedisClientSync();
        if (client) {
          try {
            const keys = await client.keys(pattern);
            if (keys.length > 0) {
              await CacheManager.del(...keys);
              clearedCount = keys.length;
              clearedKeys.push(...keys.slice(0, 10)); // 只记录前10个
            }
          } catch (error) {
            logger.warn('清除模式缓存时出错:', error.message);
          }
        }
      }
    } else if (type) {
      // 清除指定类型的缓存
      logger.info(`清除缓存类型: ${type}`);
      switch (type) {
        case 'stats':
          await CacheService.invalidateToolStats();
          await CacheService.invalidateUserStats();
          await CacheService.invalidateSubscriptionStats();
          clearedCount = 3;
          break;
        case 'tools':
          await CacheService.invalidateToolsList();
          clearedCount = 1;
          break;
        case 'subscriptions':
          await CacheService.invalidateSubscriptionPlans();
          clearedCount = 1;
          break;
        case 'all':
          // 清除所有缓存
          await CacheService.invalidateToolStats();
          await CacheService.invalidateUserStats();
          await CacheService.invalidateSubscriptionStats();
          await CacheService.invalidateToolsList();
          await CacheService.invalidateSubscriptionPlans();
          
          // 清除所有缓存键（使用通配符）
          if (isRedisConnected()) {
            const client = getRedisClientSync();
            if (client) {
              try {
                const allKeys = await client.keys('cache:*');
                const counterKeys = await client.keys('counter:*');
                const leaderboardKeys = await client.keys('leaderboard:*');
                const allCacheKeys = [...allKeys, ...counterKeys, ...leaderboardKeys];
                if (allCacheKeys.length > 0) {
                  await CacheManager.del(...allCacheKeys);
                  clearedCount = allCacheKeys.length;
                }
              } catch (error) {
                logger.warn('清除所有缓存键时出错:', error.message);
              }
            }
          }
          break;
        default:
          return res.status(400).json({
            success: false,
            message: `不支持的缓存类型: ${type}`
          });
      }
    } else {
      // 清除所有缓存（默认行为）
      logger.info('清除所有缓存');
      await CacheService.invalidateToolStats();
      await CacheService.invalidateUserStats();
      await CacheService.invalidateSubscriptionStats();
      await CacheService.invalidateToolsList();
      await CacheService.invalidateSubscriptionPlans();
      
      // 清除所有缓存键
      if (isRedisConnected()) {
        const client = getRedisClientSync();
        if (client) {
          try {
            const allKeys = await client.keys('cache:*');
            const counterKeys = await client.keys('counter:*');
            const leaderboardKeys = await client.keys('leaderboard:*');
            const allCacheKeys = [...allKeys, ...counterKeys, ...leaderboardKeys];
            if (allCacheKeys.length > 0) {
              await CacheManager.del(...allCacheKeys);
              clearedCount = allCacheKeys.length;
              clearedKeys.push(...allCacheKeys.slice(0, 10));
            }
          } catch (error) {
            logger.warn('清除所有缓存键时出错:', error.message);
            // 继续执行，不清除缓存键也不影响主要缓存清除
          }
        }
      }
    }
    
    logger.info(`缓存清除成功，清除数量: ${clearedCount}`);
    
    // 🔒 优化：通知前端清理缓存（通过响应头）
    res.setHeader('X-Cache-Cleared', 'true');
    
    res.json({
      success: true,
      message: `缓存清除成功，共清除 ${clearedCount} 个缓存项`,
      data: {
        cleared_count: clearedCount,
        cleared_keys: clearedKeys.length > 0 ? clearedKeys : undefined
      }
    });
  } catch (error) {
    const logger = require('../utils/logger');
    logger.error('清除缓存失败:', error);
    res.status(500).json({
      success: false,
      message: '清除缓存失败',
      error: error.message,
      details: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

module.exports = router;

// =====================================================
// 缓存统计接口（新增）
// =====================================================

// 获取缓存统计信息（管理员接口）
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

// 获取指定命名空间的缓存统计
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

// 获取缓存性能报告
router.get('/performance', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const report = getCachePerformanceReport();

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

// 重置缓存统计
router.post('/stats/reset', authenticateToken, requireAdmin, async (req, res) => {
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

// 获取缓存预热状态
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

// 手动触发缓存预热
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

// 获取缓存命名空间列表
router.get('/namespaces', authenticateToken, requireAdmin, async (req, res) => {
  try {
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

