const axios = require('axios');
const NotificationConfig = require('../models/NotificationConfig');

/**
 * 微信服务号通知服务
 * 用于发送订阅到期、积分冻结等通知
 */
class WechatNotificationService {
  constructor() {
    this.accessToken = null;
    this.tokenExpiresAt = null;
    this.appId = process.env.WECHAT_MP_APP_ID;
    this.appSecret = process.env.WECHAT_MP_APP_SECRET;
  }

  /**
   * 获取通知配置
   */
  async getNotificationConfig(type) {
    const config = await NotificationConfig.findOne({ type, enabled: true });
    return config || {
      template_id: process.env[`WECHAT_TEMPLATE_${type.toUpperCase()}`] || '',
      default_message: ''
    };
  }

  /**
   * 获取微信服务号访问令牌
   */
  async getAccessToken() {
    // 如果token未过期，直接返回
    if (this.accessToken && this.tokenExpiresAt && new Date() < this.tokenExpiresAt) {
      return this.accessToken;
    }

    if (!this.appId || !this.appSecret) {
      throw new Error('微信服务号配置未设置（WECHAT_MP_APP_ID, WECHAT_MP_APP_SECRET）');
    }

    try {
      const response = await axios.get('https://api.weixin.qq.com/cgi-bin/token', {
        params: {
          grant_type: 'client_credential',
          appid: this.appId,
          secret: this.appSecret
        }
      });

      if (response.data.errcode) {
        throw new Error(`获取access_token失败: ${response.data.errmsg}`);
      }

      this.accessToken = response.data.access_token;
      // 提前5分钟刷新token
      this.tokenExpiresAt = new Date(Date.now() + (response.data.expires_in - 300) * 1000);

      return this.accessToken;
    } catch (error) {
      console.error('获取微信access_token失败:', error);
      throw error;
    }
  }

  /**
   * 发送模板消息
   * @param {String} openid - 用户微信openid
   * @param {String} templateId - 模板ID
   * @param {Object} data - 模板数据
   * @param {String} url - 跳转链接（可选）
   * @returns {Promise<Object>}
   */
  async sendTemplateMessage(openid, templateId, data, url = '') {
    try {
      const accessToken = await this.getAccessToken();

      const response = await axios.post(
        `https://api.weixin.qq.com/cgi-bin/message/template/send?access_token=${accessToken}`,
        {
          touser: openid,
          template_id: templateId,
          url: url,
          data: data
        }
      );

      if (response.data.errcode !== 0) {
        throw new Error(`发送模板消息失败: ${response.data.errmsg}`);
      }

      return {
        success: true,
        msgid: response.data.msgid
      };
    } catch (error) {
      console.error('发送微信模板消息失败:', error);
      throw error;
    }
  }

  /**
   * 发送订阅到期提醒
   * @param {String} openid - 用户微信openid
   * @param {Object} subscriptionInfo - 订阅信息
   * @param {String} customMessage - 自定义消息
   * @returns {Promise<Object>}
   */
  async sendSubscriptionExpiryReminder(openid, subscriptionInfo, customMessage = '') {
    const config = await this.getNotificationConfig('subscription_expiry');
    const templateId = config.template_id;
    
    if (!templateId) {
      console.warn('微信订阅到期模板ID未配置，跳过发送');
      return { success: false, message: '模板ID未配置' };
    }

    const message = customMessage || config.default_message || '请及时续费以继续享受服务';

    const daysLeft = Math.ceil(
      (new Date(subscriptionInfo.end_date) - new Date()) / (1000 * 60 * 60 * 24)
    );

    const data = {
      expiryDate: {
        value: new Date(subscriptionInfo.end_date).toLocaleDateString('zh-CN'),
        color: '#173177'
      },
      daysLeft: {
        value: `${daysLeft}天`,
        color: '#FF0000'
      },
      customMessage: {
        value: message,
        color: '#173177'
      }
    };

    return this.sendTemplateMessage(openid, templateId, data);
  }

  /**
   * 发送积分冻结通知
   * @param {String} openid - 用户微信openid
   * @param {Object} creditInfo - 积分信息 { totalFrozen, graceDays }
   * @param {String} customMessage - 自定义消息
   * @returns {Promise<Object>}
   */
  async sendCreditFrozenNotification(openid, creditInfo = {}, customMessage = '') {
    const config = await this.getNotificationConfig('credit_frozen');
    const templateId = config.template_id;
    
    if (!templateId) {
      console.warn('微信积分冻结模板ID未配置，跳过发送');
      return { success: false, message: '模板ID未配置' };
    }

    const message = customMessage || config.default_message || `您的订阅已到期，${creditInfo.totalFrozen || 0} 积分已冻结。重新订阅可恢复积分`;

    const data = {
      totalFrozen: {
        value: `${creditInfo.totalFrozen || 0}`,
        color: '#FF0000'
      },
      message: {
        value: message,
        color: '#173177'
      }
    };

    return this.sendTemplateMessage(openid, templateId, data);
  }

  /**
   * 发送积分恢复通知
   * @param {String} openid - 用户微信openid
   * @param {Object} creditInfo - 积分信息 { totalRestored }
   * @param {String} customMessage - 自定义消息
   * @returns {Promise<Object>}
   */
  async sendCreditRestoredNotification(openid, creditInfo = {}, customMessage = '') {
    const config = await this.getNotificationConfig('credit_restored');
    const templateId = config.template_id;
    
    if (!templateId) {
      console.warn('微信积分恢复模板ID未配置，跳过发送');
      return { success: false, message: '模板ID未配置' };
    }

    const message = customMessage || config.default_message || `恭喜！您的订阅已激活，${creditInfo.totalRestored || 0} 冻结积分已恢复`;

    const data = {
      totalRestored: {
        value: `${creditInfo.totalRestored || 0}`,
        color: '#00FF00'
      },
      message: {
        value: message,
        color: '#173177'
      }
    };

    return this.sendTemplateMessage(openid, templateId, data);
  }

  /**
   * 发送积分过期清理通知
   * @param {String} openid - 用户微信openid
   * @param {Object} creditInfo - 积分信息 { totalExpired }
   * @param {String} customMessage - 自定义消息
   * @returns {Promise<Object>}
   */
  async sendCreditExpiredNotification(openid, creditInfo = {}, customMessage = '') {
    const config = await this.getNotificationConfig('credit_expired');
    const templateId = config.template_id;
    
    if (!templateId) {
      console.warn('微信积分过期清理模板ID未配置，跳过发送');
      return { success: false, message: '模板ID未配置' };
    }

    const message = customMessage || config.default_message || `您的冻结积分已超过30天保留期，${creditInfo.totalExpired || 0} 积分已被清理`;

    const data = {
      totalExpired: {
        value: `${creditInfo.totalExpired || 0}`,
        color: '#FF0000'
      },
      message: {
        value: message,
        color: '#173177'
      }
    };

    return this.sendTemplateMessage(openid, templateId, data);
  }

  /**
   * 发送积分冻结提醒（兼容旧方法）
   * @param {String} openid - 用户微信openid
   * @param {Object} creditInfo - 积分信息
   * @param {String} customMessage - 自定义消息
   * @returns {Promise<Object>}
   */
  async sendCreditFreezeReminder(openid, creditInfo, customMessage = '') {
    return this.sendCreditFrozenNotification(openid, creditInfo, customMessage);
  }
}

module.exports = new WechatNotificationService();

