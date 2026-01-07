const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const { authenticateToken, requireAdmin } = require('../middleware/auth');
const User = require('../models/User');
const AIGeneration = require('../models/AIGeneration');
const Subscription = require('../models/Subscription');
const systemConfigController = require('../controllers/systemConfigController');

// 获取系统统计信息（增强版本，添加错误处理和重试机制）
router.get('/stats', authenticateToken, requireAdmin, async (req, res) => {
  try {
    // 检查数据库连接状态
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        message: '数据库未连接',
        error: 'DATABASE_NOT_CONNECTED'
      });
    }

    // 并行获取所有统计数据，提高性能
    const [
      totalUsers,
      totalGenerations,
      activeUsers,
      totalSubscriptions,
      activeSubscriptions,
      dbStats
    ] = await Promise.allSettled([
      // 用户总数
      User.countDocuments().exec(),
      
      // 总生成记录数
      AIGeneration.countDocuments().exec(),
      
      // 活跃用户数（最近30天有活动的用户）
      (async () => {
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
        return User.countDocuments({
          last_login: { $gte: thirtyDaysAgo }
        }).exec();
      })(),
      
      // 总订阅数
      Subscription.countDocuments().exec(),
      
      // 活跃订阅数
      Subscription.countDocuments({
        status: 'active',
        end_date: { $gte: new Date() }
      }).exec(),
      
      // 数据库统计信息
      (async () => {
        try {
          if (mongoose.connection.db) {
            return await mongoose.connection.db.stats();
          }
          return null;
        } catch (error) {
          console.error('获取数据库统计失败:', error);
          return null;
        }
      })()
    ]);

    // 处理统计数据，对失败的查询使用默认值
    const stats = {
      totalUsers: totalUsers.status === 'fulfilled' ? totalUsers.value : 0,
      totalGenerations: totalGenerations.status === 'fulfilled' ? totalGenerations.value : 0,
      activeUsers: activeUsers.status === 'fulfilled' ? activeUsers.value : 0,
      totalSubscriptions: totalSubscriptions.status === 'fulfilled' ? totalSubscriptions.value : 0,
      activeSubscriptions: activeSubscriptions.status === 'fulfilled' ? activeSubscriptions.value : 0,
      dbSize: '0 MB'
    };

    // 计算数据库大小
    if (dbStats.status === 'fulfilled' && dbStats.value) {
      try {
        const sizeInMB = (dbStats.value.dataSize / (1024 * 1024)).toFixed(2);
        stats.dbSize = `${sizeInMB} MB`;
      } catch (error) {
        console.error('计算数据库大小失败:', error);
      }
    }

    // 记录失败的查询
    const failedQueries = [
      totalUsers.status === 'rejected' && '用户总数',
      totalGenerations.status === 'rejected' && '生成记录',
      activeUsers.status === 'rejected' && '活跃用户',
      totalSubscriptions.status === 'rejected' && '订阅总数',
      activeSubscriptions.status === 'rejected' && '活跃订阅'
    ].filter(Boolean);

    if (failedQueries.length > 0) {
      console.warn('部分统计数据获取失败:', failedQueries);
    }

    res.json({
      success: true,
      data: stats,
      warnings: failedQueries.length > 0 ? failedQueries : undefined
    });
  } catch (error) {
    console.error('获取系统统计失败:', error);
    res.status(500).json({
      success: false,
      message: '获取系统统计失败',
      error: error.message
    });
  }
});

// 系统配置相关接口
router.get('/config', authenticateToken, requireAdmin, systemConfigController.getConfig);
router.post('/config', authenticateToken, requireAdmin, systemConfigController.updateConfig);
router.post('/config/batch', authenticateToken, requireAdmin, systemConfigController.batchUpdateConfig);
router.post('/config/reset', authenticateToken, requireAdmin, systemConfigController.resetConfig);

// 公开接口：获取隐私协议和服务协议（不需要认证）
router.get('/privacy-policy', async (req, res) => {
  try {
    const SystemConfig = require('../models/SystemConfig');
    const config = await SystemConfig.getConfig();
    res.json({
      success: true,
      data: {
        content: config.privacy_policy || '',
        title: '隐私协议'
      }
    });
  } catch (error) {
    console.error('获取隐私协议失败:', error);
    res.status(500).json({
      success: false,
      message: '获取隐私协议失败',
      error: error.message
    });
  }
});

router.get('/service-agreement', async (req, res) => {
  try {
    const SystemConfig = require('../models/SystemConfig');
    const config = await SystemConfig.getConfig();
    res.json({
      success: true,
      data: {
        content: config.service_agreement || '',
        title: '服务协议'
      }
    });
  } catch (error) {
    console.error('获取服务协议失败:', error);
    res.status(500).json({
      success: false,
      message: '获取服务协议失败',
      error: error.message
    });
  }
});

// 公开接口：获取邀请规则说明（不需要认证）
router.get('/referral-rules', async (req, res) => {
  try {
    const SystemConfig = require('../models/SystemConfig');
    const config = await SystemConfig.getConfig();
    res.json({
      success: true,
      data: {
        content: config.referral_rules_description || '',
        title: '邀请规则'
      }
    });
  } catch (error) {
    console.error('获取邀请规则说明失败:', error);
    res.status(500).json({
      success: false,
      message: '获取邀请规则说明失败',
      error: error.message
    });
  }
});

// 公开接口：获取网站基础配置（Logo和Favicon，不需要认证）
router.get('/site-config', async (req, res) => {
  try {
    const SystemConfig = require('../models/SystemConfig');
    const config = await SystemConfig.getConfig();
    res.json({
      success: true,
      data: {
        siteName: config.siteName || '',
        siteLogoUrl: config.siteLogoUrl || '',
        faviconUrl: config.faviconUrl || '',
        siteNameImageUrl: config.siteNameImageUrl || ''
      }
    });
  } catch (error) {
    console.error('获取网站配置失败:', error);
    res.status(500).json({
      success: false,
      message: '获取网站配置失败',
      error: error.message
    });
  }
});

// 数据库维护相关接口
const databaseMaintenanceController = require('../controllers/databaseMaintenanceController');
router.post('/database/backup', authenticateToken, requireAdmin, databaseMaintenanceController.backupDatabase);
router.post('/database/optimize', authenticateToken, requireAdmin, databaseMaintenanceController.optimizeDatabase);
router.post('/database/rebuild-indexes', authenticateToken, requireAdmin, databaseMaintenanceController.rebuildIndexes);
router.get('/database/stats', authenticateToken, requireAdmin, databaseMaintenanceController.getDatabaseStats);

module.exports = router;
