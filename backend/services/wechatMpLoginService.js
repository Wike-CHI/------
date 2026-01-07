/**
 * 微信公众号关注登录服务
 * 实现流程：
 * 1. 生成带参数的二维码（scene_id）
 * 2. 用户扫码关注服务号
 * 3. 微信服务器推送关注事件到后端
 * 4. 后端处理关注事件，完成登录
 * 5. 前端轮询检测登录状态
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });

const axios = require('axios');
const CacheManager = require('../utils/cacheManager');
const logger = require('../utils/logger');

class WechatMpLoginService {
  constructor() {
    this.appId = process.env.WECHAT_MP_APP_ID;
    this.appSecret = process.env.WECHAT_MP_APP_SECRET;
    
    // 调试信息：检查环境变量是否正确加载（仅开发环境）
    if (process.env.NODE_ENV === 'development') {
      logger.log('微信服务配置加载:', {
        hasAppId: !!this.appId,
        appIdLength: this.appId ? this.appId.length : 0,
        hasAppSecret: !!this.appSecret,
        appSecretLength: this.appSecret ? this.appSecret.length : 0
      });
    }
    // Redis key 前缀
    this.ACCESS_TOKEN_KEY = 'wechat:mp:access_token';
  }

  /**
   * 获取微信服务号访问令牌（使用Redis共享缓存）
   * 
   * 核心原则：
   * 1. access_token有效期2小时（7200秒），必须缓存，避免频繁调用
   * 2. 该接口每日调用有上限，必须缓存access_token，不能每次校验都重新获取
   * 3. 提前5分钟刷新，避免临界点失效
   * 4. 使用Redis共享缓存，确保多实例环境下token一致
   */
  async getAccessToken() {
    if (!this.appId || !this.appSecret) {
      throw new Error('微信服务号配置未设置（WECHAT_MP_APP_ID, WECHAT_MP_APP_SECRET）');
    }

    // 1. 先从Redis获取缓存的token（避免频繁调用微信API）
    const cachedToken = await CacheManager.get(this.ACCESS_TOKEN_KEY, false);
    if (cachedToken) {
      try {
        const tokenData = JSON.parse(cachedToken);
        // 检查是否过期（提前5分钟刷新，避免临界点失效）
        if (tokenData.expiresAt && Date.now() < tokenData.expiresAt) {
          logger.debug('使用缓存的access_token', { 
            expiresAt: new Date(tokenData.expiresAt).toISOString(),
            remaining: Math.floor((tokenData.expiresAt - Date.now()) / 1000) + '秒'
          });
          return tokenData.accessToken;
        }
        logger.info('缓存的access_token已过期，重新获取');
      } catch (e) {
        // 解析失败，重新获取
        logger.warn('解析缓存的access_token失败，重新获取', { error: e.message });
      }
    }

    // 2. Redis中无有效token，调用微信API获取（每日调用有上限，必须缓存）
    try {
      logger.info('调用微信API获取access_token（避免频繁调用，使用缓存）');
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

      const accessToken = response.data.access_token;
      const expiresIn = response.data.expires_in || 7200; // 默认2小时（7200秒）
      
      // 提前5分钟刷新，避免临界点失效
      const expiresAt = Date.now() + (expiresIn - 300) * 1000;
      
      // 3. 存储到Redis（TTL设置为过期时间，确保自动清理）
      // 重要：必须缓存access_token，避免频繁调用微信API（每日调用有上限）
      await CacheManager.set(this.ACCESS_TOKEN_KEY, JSON.stringify({
        accessToken,
        expiresAt,
        expiresIn // 保存原始过期时间，便于调试
      }), expiresIn - 300); // 提前5分钟过期

      logger.info('微信access_token已刷新并缓存到Redis', { 
        expiresIn: expiresIn + '秒（2小时）',
        expiresAt: new Date(expiresAt).toISOString()
      });
      
      return accessToken;
    } catch (error) {
      logger.error('获取微信access_token失败:', error);
      throw error;
    }
  }

  /**
   * 生成带参数的二维码（临时二维码，有效期30天）
   * @param {Number} sceneId - 场景值ID（1-100000）
   * @param {Number} expireSeconds - 过期时间（秒），最大2592000（30天）
   * @returns {Promise<Object>} { ticket, url, qrCodeUrl, expireSeconds }
   */
  async createQRCode(sceneId, expireSeconds = 2592000) {
    try {
      const accessToken = await this.getAccessToken();

      // 生成临时二维码
      const response = await axios.post(
        `https://api.weixin.qq.com/cgi-bin/qrcode/create?access_token=${accessToken}`,
        {
          expire_seconds: expireSeconds,
          action_name: 'QR_SCENE',
          action_info: {
            scene: {
              scene_id: sceneId
            }
          }
        }
      );

      if (response.data.errcode) {
        throw new Error(`生成二维码失败: ${response.data.errmsg}`);
      }

      const ticket = response.data.ticket;
      const url = response.data.url; // 新增：微信返回的直接跳转链接
      const qrCodeUrl = `https://mp.weixin.qq.com/cgi-bin/showqrcode?ticket=${encodeURIComponent(ticket)}`;

      return {
        ticket,
        url, // 新增：这个url才是用户扫码后直接跳转的链接
        qrCodeUrl, // 这个是二维码图片的URL（显示二维码图片）
        expireSeconds: response.data.expire_seconds || expireSeconds
      };
    } catch (error) {
      logger.error('生成二维码失败:', error);
      throw error;
    }
  }

  /**
   * 微信API错误码映射表
   */
  static get WECHAT_ERROR_CODE_MAP() {
    return {
      40001: 'ACCESS_TOKEN_INVALID',      // access_token失效
      40003: 'OPENID_INVALID',             // openid无效
      40013: 'INVALID_APPID',              // 无效的appid
      40014: 'INVALID_ACCESS_TOKEN',      // 无效的access_token
      48001: 'API_UNAUTHORIZED',           // api功能未授权
      50001: 'USER_NOT_FOUND',             // 用户不存在
    };
  }

  /**
   * 根据微信错误码获取错误代码
   * @param {Number} errcode - 微信API错误码
   * @returns {String} 错误代码
   */
  getErrorCode(errcode) {
    return WechatMpLoginService.WECHAT_ERROR_CODE_MAP[errcode] || 'WECHAT_API_ERROR';
  }

  /**
   * 获取用户信息
   * @param {String} openid - 用户openid
   * @returns {Promise<Object>} 用户信息
   * @throws {Error} 如果openid无效或access_token失效，会抛出具体错误
   */
  async getUserInfo(openid) {
    try {
      // 验证openid格式（微信openid通常是28位字符串）
      if (!openid || typeof openid !== 'string' || openid.trim().length < 10) {
        const error = new Error('OpenID格式无效：openid必须是非空字符串且长度至少10位');
        error.code = 'OPENID_INVALID';
        throw error;
      }

      const accessToken = await this.getAccessToken();

      const response = await axios.get(
        `https://api.weixin.qq.com/cgi-bin/user/info?access_token=${accessToken}&openid=${openid}&lang=zh_CN`
      );

      // 处理微信API返回的错误码
      if (response.data.errcode) {
        const errcode = response.data.errcode;
        const errmsg = response.data.errmsg || '未知错误';
        
        // 根据错误码抛出具体错误（包含错误码，便于上层处理）
        const error = new Error(`${errmsg} (errcode: ${errcode})`);
        error.code = this.getErrorCode(errcode);
        error.errcode = errcode;
        throw error;
      }

      // 验证返回的openid与请求的openid一致
      if (response.data.openid && response.data.openid !== openid) {
        logger.warn('微信API返回的openid与请求不一致', {
          requested: openid.substring(0, 10) + '...',
          returned: response.data.openid.substring(0, 10) + '...'
        });
        // 使用返回的openid（更可靠）
      }

      return {
        openid: response.data.openid || openid, // 优先使用API返回的openid
        nickname: response.data.nickname,
        sex: response.data.sex,
        province: response.data.province,
        city: response.data.city,
        country: response.data.country,
        headimgurl: response.data.headimgurl,
        subscribe: response.data.subscribe,
        subscribe_time: response.data.subscribe_time,
        unionid: response.data.unionid
      };
    } catch (error) {
      // 如果已经有错误码，直接抛出（保持错误码信息）
      if (error.code) {
        throw error;
      }
      
      // 其他错误（网络错误等），包装后抛出
      logger.error('获取用户信息失败:', error);
      const wrappedError = new Error(`获取用户信息失败: ${error.message}`);
      wrappedError.code = 'NETWORK_ERROR';
      throw wrappedError;
    }
  }
}

module.exports = new WechatMpLoginService();


