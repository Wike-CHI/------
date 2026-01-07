const SystemConfig = require('../models/SystemConfig');
const logger = require('../utils/logger');

// 获取系统配置
exports.getConfig = async (req, res) => {
  try {
    const forceRefresh = req.query.refresh === 'true';
    const CacheService = require('../services/cacheService');
    
    // 设置缓存响应头（公开数据，10分钟，支持CDN）
    if (!forceRefresh) {
      res.set('Cache-Control', 'public, max-age=600, s-maxage=1200'); // 浏览器10分钟，CDN 20分钟
    } else {
      res.set('Cache-Control', 'no-cache');
    }
    
    let config;
    try {
      config = await CacheService.getPlatformConfig(async () => {
        return await SystemConfig.getConfig();
      }, forceRefresh);
    } catch (error) {
      // 缓存操作失败，直接查询数据库（优雅降级）
      logger.warn('缓存操作失败，直接查询数据库:', error.message);
      config = await SystemConfig.getConfig();
    }
    
    res.json({
      success: true,
      data: {
        register_reward: config.register_reward || 100,
        register_reward_referrer: config.register_reward_referrer,
        register_reward_referee: config.register_reward_referee,
        first_purchase_reward: config.first_purchase_reward,
        referral_code_length: config.referral_code_length,
        referral_rules_description: config.referral_rules_description || '',
        privacy_policy: config.privacy_policy || '',
        service_agreement: config.service_agreement || '',
        siteName: config.siteName || '',
        siteLogoUrl: config.siteLogoUrl || '',
        faviconUrl: config.faviconUrl || '',
        siteNameImageUrl: config.siteNameImageUrl || ''
      }
    });
  } catch (error) {
    logger.error('获取系统配置失败:', error);
    res.status(500).json({
      success: false,
      message: '获取系统配置失败',
      error: error.message
    });
  }
};

// 更新系统配置
exports.updateConfig = async (req, res) => {
  try {
    const { key, value } = req.body;
    
    if (!key) {
      return res.status(400).json({
        success: false,
        message: '配置键不能为空'
      });
    }
    
    const allowedKeys = [
      'register_reward',
      'register_reward_referrer',
      'register_reward_referee',
      'first_purchase_reward',
      'referral_code_length',
      'referral_rules_description',
      'privacy_policy',
      'service_agreement',
      'siteName',
      'siteLogoUrl',
      'faviconUrl',
      'siteNameImageUrl'
    ];
    
    if (!allowedKeys.includes(key)) {
      return res.status(400).json({
        success: false,
        message: `不允许的配置键: ${key}`
      });
    }
    
    const updates = { [key]: value };
    const config = await SystemConfig.updateConfig(updates);
    
    // 清除系统配置缓存，确保更新后立即生效
    const CacheService = require('../services/cacheService');
    await CacheService.invalidatePlatformConfig();
    
    logger.info(`系统配置已更新: ${key} = ${value}`);
    
    res.json({
      success: true,
      data: {
        register_reward: config.register_reward || 100,
        register_reward_referrer: config.register_reward_referrer,
        register_reward_referee: config.register_reward_referee,
        first_purchase_reward: config.first_purchase_reward,
        referral_code_length: config.referral_code_length,
        referral_rules_description: config.referral_rules_description || '',
        privacy_policy: config.privacy_policy || '',
        service_agreement: config.service_agreement || '',
        siteName: config.siteName || '',
        siteLogoUrl: config.siteLogoUrl || '',
        faviconUrl: config.faviconUrl || '',
        siteNameImageUrl: config.siteNameImageUrl || ''
      },
      message: '配置更新成功'
    });
  } catch (error) {
    logger.error('更新系统配置失败:', error);
    res.status(500).json({
      success: false,
      message: '更新系统配置失败',
      error: error.message
    });
  }
};

// 批量更新系统配置
exports.batchUpdateConfig = async (req, res) => {
  try {
    const updates = req.body;
    
    const allowedKeys = [
      'register_reward',
      'register_reward_referrer',
      'register_reward_referee',
      'first_purchase_reward',
      'referral_code_length',
      'referral_rules_description',
      'privacy_policy',
      'service_agreement',
      'siteName',
      'siteLogoUrl',
      'faviconUrl',
      'siteNameImageUrl'
    ];
    
    // 过滤掉不允许的键
    // 重要：只包含明确传递的字段，避免清空未传递的字段
    // 对于字符串类型字段（如 privacy_policy, service_agreement），如果请求中未传递，则不更新
    const filteredUpdates = {};
    for (const key of allowedKeys) {
      // 只包含明确传递的字段（undefined 和 null 都不包含）
      if (updates[key] !== undefined && updates[key] !== null) {
        filteredUpdates[key] = updates[key];
      }
    }
    
    if (Object.keys(filteredUpdates).length === 0) {
      return res.status(400).json({
        success: false,
        message: '没有有效的配置项'
      });
    }
    
    const config = await SystemConfig.updateConfig(filteredUpdates);
    
    // 清除系统配置缓存，确保更新后立即生效
    const CacheService = require('../services/cacheService');
    await CacheService.invalidatePlatformConfig();
    
    logger.info('系统配置批量更新:', filteredUpdates);
    
    res.json({
      success: true,
      data: {
        register_reward: config.register_reward || 100,
        register_reward_referrer: config.register_reward_referrer,
        register_reward_referee: config.register_reward_referee,
        first_purchase_reward: config.first_purchase_reward,
        referral_code_length: config.referral_code_length,
        referral_rules_description: config.referral_rules_description || '',
        privacy_policy: config.privacy_policy || '',
        service_agreement: config.service_agreement || '',
        siteName: config.siteName || '',
        siteLogoUrl: config.siteLogoUrl || '',
        faviconUrl: config.faviconUrl || '',
        siteNameImageUrl: config.siteNameImageUrl || ''
      },
      message: '配置更新成功'
    });
  } catch (error) {
    logger.error('批量更新系统配置失败:', error);
    res.status(500).json({
      success: false,
      message: '批量更新系统配置失败',
      error: error.message
    });
  }
};

// 重置系统配置
exports.resetConfig = async (req, res) => {
  try {
    const defaultConfig = {
      register_reward: 100,
      register_reward_referrer: 50,
      register_reward_referee: 50,
      first_purchase_reward: 100,
      referral_code_length: 8,
      privacy_policy: '',
      service_agreement: ''
    };
    
    const config = await SystemConfig.updateConfig(defaultConfig);
    
    // 清除系统配置缓存，确保更新后立即生效
    const CacheService = require('../services/cacheService');
    await CacheService.invalidatePlatformConfig();
    
    logger.info('系统配置已重置为默认值');
    
    res.json({
      success: true,
      data: {
        register_reward: config.register_reward || 100,
        register_reward_referrer: config.register_reward_referrer,
        register_reward_referee: config.register_reward_referee,
        first_purchase_reward: config.first_purchase_reward,
        referral_code_length: config.referral_code_length,
        privacy_policy: config.privacy_policy || '',
        service_agreement: config.service_agreement || ''
      },
      message: '配置重置成功'
    });
  } catch (error) {
    logger.error('重置系统配置失败:', error);
    res.status(500).json({
      success: false,
      message: '重置系统配置失败',
      error: error.message
    });
  }
};

