const mongoose = require('mongoose');
const bcrypt = require('bcrypt');

const userSchema = new mongoose.Schema({
  phone: {
    type: String,
    index: {
      unique: true,
      partialFilterExpression: { phone: { $type: 'string' } }
    },
    match: [/^1[3-9]\d{9}$/, '请输入有效的手机号码']
  },
  username: {
    type: String,
    required: [true, '用户名是必需的'],
    index: {
      unique: true,
      partialFilterExpression: { username: { $type: 'string' } }
    },
    minlength: [2, '用户名至少需要2个字符'],
    maxlength: [50, '用户名不能超过50个字符'],
    trim: true
  },
  password_hash: {
    type: String,
    required: function() {
      // 遵循奥卡姆剃刀原则：微信登录和手机号登录不需要密码
      // 只有当没有wechat_openid且没有phone时才需要密码
      return !this.wechat_openid && !this.phone;
    },
    minlength: [6, '密码至少需要6个字符']
  },
  avatar: {
    type: String,
    default: null
  },
  gender: {
    type: String,
    enum: ['男', '女', '未知'],
    default: '未知'
  },
  wechat_nickname: {
    type: String,
    default: null,
    trim: true,
    maxlength: [50, '微信昵称不能超过50个字符']
    // 注意：wechat_nickname 存储的是微信昵称（用户可自定义的显示名称），不是OpenID
    // 微信唯一标识是 wechat_openid（OpenID）
  },
  wechat_openid: {
    type: String,
    default: null,
    index: {
      unique: true,
      partialFilterExpression: { wechat_openid: { $type: 'string' } }
    }
    // 注意：wechat_openid 存储的是微信OpenID（用户的微信ID，微信官方分配的唯一标识）
    // OpenID 是用户在特定公众号下的唯一标识，不同公众号下同一用户的OpenID不同
  },
  wechat_unionid: {
    type: String,
    default: null,
    index: {
      unique: true,
      partialFilterExpression: { wechat_unionid: { $type: 'string' } }
    }
  },
  business_type: {
    type: String,
    maxlength: [100, '经营类目不能超过100个字符'],
    default: '个人',
    trim: true  // 自动去除首尾空格
  },
  credits_balance: {
    type: Number,
    default: 0,
    min: [0, '积分余额不能为负数']
  },
  // 🔒 已删除：role 字段已废弃，统一基于订阅状态判断用户权限
  // role: {
  //   type: String,
  //   enum: ['user', 'premium'],
  //   default: 'user'
  // },
  referral_code: {
    type: String,
    unique: true,
    sparse: true,  // 允许null值，只对非null值保证唯一
    index: true
  },
  referred_by: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  referral_stats: {
    total_referrals: { type: Number, default: 0 },
    total_earnings: { type: Number, default: 0 }
  },
  is_active: {
    type: Boolean,
    default: true
  },
  last_login: {
    type: Date,
    default: null
  },
  profile_last_updated: {
    type: Date,
    default: null
  },
  profile_update_history: [{
    field: String,
    old_value: String,
    new_value: String,
    updated_at: {
      type: Date,
      default: Date.now
    }
  }],
  generated_assets: {
    type: [{
      generation_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'AIGeneration'
      },
      tool_key: {
        type: String,
        default: null
      },
      tool_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'AiTool',
        default: null
      },
      public_url: {
        type: String,
        default: null
      },
      file_name: {
        type: String,
        default: null
      },
      mime_type: {
        type: String,
        default: null
      },
      width: {
        type: Number,
        default: null
      },
      height: {
        type: Number,
        default: null
      },
      index: {
        type: Number,
        default: 0
      },
      // expires_at 已移除：资产项没有过期时间，跟随生成记录清理
      created_at: {
        type: Date,
        default: Date.now
      }
    }],
    default: []
  }
}, {
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }
});

// 密码加密中间件（遵循奥卡姆剃刀原则，只在有密码时加密）
userSchema.pre('save', async function(next) {
  // 如果没有密码或密码未修改，跳过加密
  if (!this.password_hash || !this.isModified('password_hash')) return next();
  
  try {
    const salt = await bcrypt.genSalt(12);
    this.password_hash = await bcrypt.hash(this.password_hash, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// 验证密码方法（遵循奥卡姆剃刀原则，没有密码时返回false）
userSchema.methods.comparePassword = async function(candidatePassword) {
  if (!this.password_hash) return false;
  return bcrypt.compare(candidatePassword, this.password_hash);
};

// 验证密码方法（兼容性）
userSchema.methods.validatePassword = async function(candidatePassword) {
  if (!this.password_hash) return false;
  return bcrypt.compare(candidatePassword, this.password_hash);
};

// 更新最后登录时间
userSchema.methods.updateLastLogin = function() {
  this.last_login = new Date();
  return this.save();
};
// 扣除积分
userSchema.methods.deductCredits = async function(amount, options = {}) {
  if (this.credits_balance < amount) {
    throw new Error('积分余额不足');
  }
  this.credits_balance -= amount;

  if (options.record) {
    await this.model('CreditRecord').create({
      user_id: this._id,
      type: 'consumption',
      amount: -Math.abs(amount),
      balance_before: this.credits_balance + amount,
      balance_after: this.credits_balance,
      description: options.description || '生成内容消耗积分',
      metadata: options.metadata || {}
    });
  }

  return this.save();
};



// 增加积分
userSchema.methods.addCredits = async function(amount, options = {}) {
  this.credits_balance += amount;

  if (options.record) {
    await this.model('CreditRecord').create({
      user_id: this._id,
      type: 'bonus',
      amount: Math.abs(amount),
      balance_before: this.credits_balance - amount,
      balance_after: this.credits_balance,
      description: options.description || '积分奖励',
      metadata: options.metadata || {}
    });
  }

  // 如果是注册奖励或邀请奖励，创建UserCredit记录（永久有效）
  const UserCredit = this.model('UserCredit');
  const metadata = options.metadata || {};
  if (metadata.type === 'referral_reward' || metadata.type === 'register_reward') {
    const creditType = metadata.reward_type === 'register_referee' ? 'register_reward' : 
                       metadata.reward_type === 'register_referrer' ? 'referral_reward' :
                       metadata.reward_type === 'first_purchase' ? 'referral_reward' :
                       metadata.reward_type === 'register' ? 'register_reward' : 'bonus';
    
    // 创建永久有效的积分记录（奖励积分类型）
    await UserCredit.create({
      user_id: this._id,
      points: Math.abs(amount),
      credit_source: 'reward',
      credit_status: 'active',
      // expires_at 已移除：积分没有过期时间
      metadata: {
        description: options.description || '积分奖励',
        ...metadata
      }
    });
  }

  return this.save();
};

// 检查是否可以修改个人资料（30天限制）
userSchema.methods.canUpdateProfile = function() {
  if (!this.profile_last_updated) {
    return { canUpdate: true, message: '首次修改' };
  }

  const now = new Date();
  const lastUpdate = new Date(this.profile_last_updated);
  const millisecondsInDay = 1000 * 60 * 60 * 24;
  const daysDiff = Math.floor((now.getTime() - lastUpdate.getTime()) / millisecondsInDay);

  if (daysDiff >= 30) {
    return { canUpdate: true, message: '可以修改' };
  }

  const remainingDays = Math.max(30 - daysDiff, 0);
  return {
    canUpdate: false,
    message: `距离上次修改不足30天，还需等待${remainingDays}天`,
    remainingDays
  };
};

// 更新个人资料并记录历史
userSchema.methods.updateProfileWithHistory = function(updates = {}) {
  const restrictedFields = ['phone', 'wechat_nickname', 'business_type'];
  const updatedRestrictedFields = [];

  Object.entries(updates).forEach(([field, newValue]) => {
    const normalizedNewValue = newValue === undefined ? null : newValue;
    const currentValue = this[field] === undefined ? null : this[field];

    if (restrictedFields.includes(field) && normalizedNewValue !== currentValue) {
      this.profile_update_history.push({
        field,
        old_value: currentValue ?? '',
        new_value: normalizedNewValue ?? '',
        updated_at: new Date()
      });
      updatedRestrictedFields.push(field);
    }

    this[field] = normalizedNewValue;
  });

  if (updatedRestrictedFields.length > 0) {
    this.profile_last_updated = new Date();
  }

  return updatedRestrictedFields;
};

// 隐藏敏感字段
userSchema.methods.toJSON = function() {
  const userObject = this.toObject();
  delete userObject.password_hash;
  return userObject;
};

// 创建索引
userSchema.index({ created_at: -1 });
userSchema.index({ is_active: 1 });
userSchema.index({ 'generated_assets.created_at': -1 });

// 生成唯一推广码
userSchema.statics.generateReferralCode = async function() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  let exists = true;
  
  while (exists) {
    code = '';
    for (let i = 0; i < 8; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    exists = await this.findOne({ referral_code: code });
  }
  
  return code;
};

module.exports = mongoose.model('User', userSchema);
