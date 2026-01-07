// 阿里云SMS服务（遵循"如无必要 勿增实体"原则，最小化实现）
// 使用@alicloud/pop-core（阿里云通用SDK，需安装）或模拟模式
const CacheManager = require('../utils/cacheManager');
let Core = null;
try {
  Core = require('@alicloud/pop-core');
} catch (error) {
  console.warn('[SMS] @alicloud/pop-core未安装，将使用模拟模式。如需真实发送短信，请运行: npm install @alicloud/pop-core');
}

class SMSService {
  constructor() {
    // 从环境变量获取配置
    this.accessKeyId = process.env.ALIBABA_ACCESS_KEY_ID;
    this.accessKeySecret = process.env.ALIBABA_ACCESS_KEY_SECRET;
    this.signName = process.env.ALIBABA_SMS_SIGN_NAME || '脑洞AI';
    this.templateCode = process.env.ALIBABA_SMS_TEMPLATE_CODE;

    // 初始化阿里云SMS客户端（仅在配置存在时）
    if (this.accessKeyId && this.accessKeySecret && this.templateCode && Core) {
      try {
        // 使用@alicloud/pop-core（阿里云通用SDK，最新推荐方法）
        this.client = new Core({
          accessKeyId: this.accessKeyId,
          accessKeySecret: this.accessKeySecret,
          endpoint: 'https://dysmsapi.aliyuncs.com',
          apiVersion: '2017-05-25'
        });
        console.log('[SMS] 阿里云SMS SDK初始化成功');
      } catch (error) {
        console.warn('[SMS] 阿里云SMS SDK初始化失败，将使用模拟模式:', error.message);
        this.client = null;
      }
    } else {
      if (!Core) {
        console.warn('[SMS] @alicloud/pop-core未安装，将使用模拟模式');
      } else {
        const missing = [];
        if (!this.accessKeyId) missing.push('ALIBABA_ACCESS_KEY_ID');
        if (!this.accessKeySecret) missing.push('ALIBABA_ACCESS_KEY_SECRET');
        if (!this.templateCode) missing.push('ALIBABA_SMS_TEMPLATE_CODE');
        console.warn(`[SMS] 阿里云SMS配置未完成（缺少: ${missing.join(', ')}），将使用模拟模式`);
      }
      this.client = null;
    }
  }

  // 生成6位数字验证码
  generateCode() {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  // 发送验证码短信
  async sendCode(phone, code) {
    // 如果没有配置阿里云SMS，使用模拟模式（开发环境）
    if (!this.client) {
      console.log(`[SMS模拟] 发送验证码到 ${phone}: ${code}`);
      return { success: true, message: '验证码已发送（模拟模式）' };
    }

    try {
      const params = {
        PhoneNumbers: phone,
        SignName: this.signName,
        TemplateCode: this.templateCode,
        TemplateParam: JSON.stringify({
          code: code
        })
      };

      const requestOption = {
        method: 'POST'
      };

      const response = await this.client.request('SendSms', params, requestOption);
      
      if (response.Code === 'OK') {
        return { success: true, message: '验证码已发送' };
      } else {
        console.error('[SMS] 发送失败:', response);
        return { 
          success: false, 
          message: response.Message || '发送验证码失败',
          code: response.Code 
        };
      }
    } catch (error) {
      console.error('[SMS] 发送验证码异常:', error);
      return { 
        success: false, 
        message: error.message || '发送验证码失败' 
      };
    }
  }

  // 存储验证码到Redis（5分钟过期，遵循奥卡姆剃刀原则，确保能写入）
  async storeCode(phone, code) {
    const key = `sms:code:${phone}`;
    const ttl = 300; // 5分钟
    
    // 优先使用CacheManager，如果失败则直接使用Redis客户端
    try {
      const success = await CacheManager.set(key, code, ttl);
      if (success) {
        return true;
      }
    } catch (error) {
      console.warn(`[SMS] CacheManager存储失败，尝试直接使用Redis:`, error.message);
    }
    
    // 降级：直接使用Redis客户端（如果CacheManager失败）
    const { getRedisClientSync, isRedisConnected } = require('../config/redis');
    if (isRedisConnected()) {
      try {
        const client = getRedisClientSync();
        await client.setEx(key, ttl, code);
        console.log(`[SMS] 验证码已存储到Redis: ${phone}`);
        return true;
      } catch (error) {
        // 检查是否为只读错误
        if (error.message && error.message.includes('READONLY')) {
          console.error(`[SMS] Redis处于只读模式，无法存储验证码 ${phone}`);
        } else {
          console.error(`[SMS] 存储验证码失败 ${phone}:`, error.message);
        }
        return false;
      }
    } else {
      console.error(`[SMS] Redis未连接，无法存储验证码 ${phone}`);
      return false;
    }
  }

  // 从Redis获取验证码（遵循奥卡姆剃刀原则，直接使用Redis客户端）
  async getCode(phone) {
    const key = `sms:code:${phone}`;
    let code = await CacheManager.get(key, false); // 不解析JSON，验证码是字符串
    
    // 如果CacheManager失败，直接使用Redis客户端
    if (!code) {
      const { getRedisClientSync, isRedisConnected } = require('../config/redis');
      if (isRedisConnected()) {
        try {
          const client = getRedisClientSync();
          code = await client.get(key);
        } catch (error) {
          console.error(`[SMS] 获取验证码失败 ${phone}:`, error.message);
        }
      }
    }
    
    return code;
  }

  // 验证并删除验证码（一次性使用，遵循奥卡姆剃刀原则，增强安全性）
  async verifyCode(phone, inputCode) {
    // 检查是否被锁定（防止暴力破解）
    const { getRedisClientSync, isRedisConnected } = require('../config/redis');
    if (isRedisConnected()) {
      const client = getRedisClientSync();
      const lockKey = `sms:lock:${phone}`;
      const isLocked = await client.get(lockKey);
      if (isLocked) {
        const ttl = await client.ttl(lockKey);
        return { 
          valid: false, 
          message: `账户已锁定，请${Math.ceil(ttl / 60)}分钟后再试` 
        };
      }
    }

    const storedCode = await this.getCode(phone);
    
    if (!storedCode) {
      return { valid: false, message: '验证码已过期或不存在' };
    }

    if (storedCode !== inputCode) {
      return { valid: false, message: '验证码错误' };
    }

    // 验证成功后删除验证码（一次性使用，遵循奥卡姆剃刀原则）
    const delResult = await CacheManager.del(`sms:code:${phone}`);
    if (!delResult) {
      // 降级：直接使用Redis客户端
      const { getRedisClientSync, isRedisConnected } = require('../config/redis');
      if (isRedisConnected()) {
        try {
          const client = getRedisClientSync();
          await client.del(`sms:code:${phone}`);
        } catch (error) {
          console.error(`[SMS] 删除验证码失败 ${phone}:`, error.message);
        }
      }
    }
    
    return { valid: true, message: '验证码正确' };
  }
}

// 单例模式
const smsService = new SMSService();

module.exports = smsService;

