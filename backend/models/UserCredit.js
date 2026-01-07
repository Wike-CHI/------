const mongoose = require('mongoose');

const userCreditSchema = new mongoose.Schema({
  user_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, '用户ID是必需的'],
    index: true
  },
  credit_source: {
    type: String,
    enum: ['reward', 'subscription'],
    required: [true, '积分来源是必需的'],
    index: true
  },
  credit_status: {
    type: String,
    enum: ['active', 'frozen'],
    default: 'active',
    required: true,
    index: true
  },
  points: {
    type: Number,
    required: [true, '积分数值是必需的'],
    min: [0, '积分数值不能为负数']
  },
  effective_days: {
    type: Number,
    default: null // 可为空，用于记录积分有效期（天数）
  },
  frozen_until: {
    type: Date,
    default: null
  },
  created_at: {
    type: Date,
    default: Date.now,
    index: true
  },
  frozen_at: {
    type: Date,
    default: null
  },
  subscription_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Subscription',
    default: null
  },
  // expires_at 已移除：积分没有过期时间，只有冻结状态
  metadata: {
    plan_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SubscriptionPlan'
    },
    plan_name: String
  }
}, {
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }
});

// 创建索引
userCreditSchema.index({ user_id: 1, credit_status: 1, created_at: 1 });
userCreditSchema.index({ credit_status: 1, frozen_at: 1 });
// expires_at 索引已移除：积分没有过期时间

// 虚拟字段：是否可用
userCreditSchema.virtual('is_available').get(function() {
  return this.credit_status === 'active' && this.points > 0;
});

// 静态方法：获取用户可用积分总数
userCreditSchema.statics.getAvailableCredits = async function(userId) {
  const credits = await this.find({
    user_id: userId,
    credit_status: 'active',
    points: { $gt: 0 }
  });
  
  return credits.reduce((sum, credit) => sum + credit.points, 0);
};

// 静态方法：获取用户永久有效的积分（奖励积分）
userCreditSchema.statics.getPermanentCredits = async function(userId) {
  const credits = await this.find({
    user_id: userId,
    credit_status: 'active',
    credit_source: 'reward',
    points: { $gt: 0 }
  });
  
  return credits.reduce((sum, credit) => sum + credit.points, 0);
};

// 静态方法：获取用户所有积分（包括冻结）
userCreditSchema.statics.getAllUserCredits = async function(userId) {
  return this.find({ user_id: userId }).sort({ created_at: 1 });
};


// 实例方法：消费积分（先进先出）
userCreditSchema.methods.consume = function(amount) {
  if (this.credit_status !== 'active') {
    throw new Error('积分不可用');
  }
  
  if (this.points < amount) {
    throw new Error('积分不足');
  }
  
  this.points -= amount;
  return this.save();
};

module.exports = mongoose.model('UserCredit', userCreditSchema);

