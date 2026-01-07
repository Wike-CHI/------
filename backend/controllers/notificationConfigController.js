const NotificationConfig = require('../models/NotificationConfig');

/**
 * 获取通知配置
 */
const getNotificationConfig = async (req, res) => {
  try {
    const configs = await NotificationConfig.find();
    
    // 如果没有配置，创建默认配置
    if (configs.length === 0) {
      await NotificationConfig.insertMany([
        {
          type: 'subscription_expiry',
          default_message: '您的订阅即将到期，请及时续费以继续享受服务',
          enabled: true
        },
        {
          type: 'credit_frozen',
          default_message: '您的订阅已到期，积分已冻结。30天内重新订阅可恢复积分',
          enabled: true
        },
        {
          type: 'credit_restored',
          default_message: '恭喜！您的订阅已激活，冻结的积分已恢复',
          enabled: true
        },
        {
          type: 'credit_expired',
          default_message: '您的冻结积分已超过30天保留期，已被清理',
          enabled: true
        },
        {
          type: 'credit_freeze',
          default_message: '您的积分已冻结，请及时续费以恢复积分',
          enabled: true
        }
      ]);
      
      const newConfigs = await NotificationConfig.find();
      return res.json({
        success: true,
        data: newConfigs
      });
    }

    res.json({
      success: true,
      data: configs
    });
  } catch (error) {
    console.error('Get notification config error:', error);
    res.status(500).json({
      success: false,
      message: '获取通知配置失败'
    });
  }
};

/**
 * 更新通知配置
 */
const updateNotificationConfig = async (req, res) => {
  try {
    const { type, template_id, default_message, enabled } = req.body;

    if (!type) {
      return res.status(400).json({
        success: false,
        message: '通知类型不能为空'
      });
    }

    const config = await NotificationConfig.findOneAndUpdate(
      { type },
      {
        template_id: template_id !== undefined ? template_id : undefined,
        default_message: default_message !== undefined ? default_message : undefined,
        enabled: enabled !== undefined ? enabled : undefined
      },
      { new: true, upsert: true }
    );

    res.json({
      success: true,
      data: config,
      message: '通知配置更新成功'
    });
  } catch (error) {
    console.error('Update notification config error:', error);
    res.status(500).json({
      success: false,
      message: '更新通知配置失败'
    });
  }
};

module.exports = {
  getNotificationConfig,
  updateNotificationConfig
};

