const mongoose = require('mongoose');

const systemConfigSchema = new mongoose.Schema({
  // 注册奖励配置
  register_reward: {
    type: Number,
    default: 100,  // 用户首次注册赠送积分（默认100积分）
    min: 0
  },
  register_reward_referrer: {
    type: Number,
    default: 50,  // 推广人注册奖励（默认50积分）
    min: 0
  },
  register_reward_referee: {
    type: Number,
    default: 50,  // 被推广人注册奖励（默认50积分）
    min: 0
  },
  
  // 首次充值奖励配置
  first_purchase_reward: {
    type: Number,
    default: 100,  // 首次充值奖励（默认100积分）
    min: 0
  },
  
  // 其他配置
  referral_code_length: {
    type: Number,
    default: 8,
    min: 6,
    max: 20
  },
  
  // 邀请规则说明（前端显示内容）
  referral_rules_description: {
    type: String,
    default: '邀请人注册奖励：被邀请用户注册时，邀请人获得的积分奖励\n被邀请人注册奖励：新用户注册时使用邀请码获得的积分奖励\n首次充值奖励：被邀请用户首次充值时，邀请人获得的积分奖励\n推广码长度：自动生成推广码的字符长度',
    maxlength: [5000, '邀请规则说明不能超过5000个字符']
  },
  
  // 隐私协议
  privacy_policy: {
    type: String,
    default: '',
    maxlength: [50000, '隐私协议内容不能超过50000个字符']
  },
  
  // 服务协议
  service_agreement: {
    type: String,
    default: '',
    maxlength: [50000, '服务协议内容不能超过50000个字符']
  },
  
  // 网站基础配置
  siteName: {
    type: String,
    default: '',
    maxlength: [100, '网站名称不能超过100个字符']
  },
  
  siteLogoUrl: {
    type: String,
    default: '',
    maxlength: [500, 'LOGO URL不能超过500个字符']
  },
  
  faviconUrl: {
    type: String,
    default: '',
    maxlength: [500, 'Favicon URL不能超过500个字符']
  },
  
  siteNameImageUrl: {
    type: String,
    default: '',
    maxlength: [500, '网站名称图片 URL不能超过500个字符']
  },
  
  // 更新时间
  updated_at: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: false,
  collection: 'system_configs'
});

// 确保只有一条配置记录
systemConfigSchema.statics.getConfig = async function() {
  let config = await this.findOne();
  if (!config) {
    config = await this.create({});
  }
  return config;
};

// 更新配置
systemConfigSchema.statics.updateConfig = async function(updates) {
  let config = await this.findOne();
  if (!config) {
    config = await this.create(updates);
  } else {
    // 只更新传递的字段，避免清空未传递的字段
    // 对于字符串类型字段，如果传递的是 undefined 或 null，不更新该字段
    // 如果传递的是空字符串 ''，则更新为空字符串（允许清空）
    for (const key in updates) {
      if (updates[key] !== undefined && updates[key] !== null) {
        config[key] = updates[key];
      }
    }
    config.updated_at = new Date();
    await config.save();
  }
  return config;
};

module.exports = mongoose.model('SystemConfig', systemConfigSchema);

