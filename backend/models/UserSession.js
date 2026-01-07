const mongoose = require('mongoose');

const userSessionSchema = new mongoose.Schema({
  user_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  jti: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  token: {
    type: String,
    required: true
  },
  refresh_token: {
    type: String,
    default: null
  },
  ip_address: {
    type: String,
    default: null
  },
  user_agent: {
    type: String,
    default: null
  },
  last_activity_at: {
    type: Date,
    default: Date.now,
    index: true
  },
  created_at: {
    type: Date,
    default: Date.now,
    index: true
  }
}, {
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }
});

// 创建索引
userSessionSchema.index({ user_id: 1, created_at: -1 });
userSessionSchema.index({ user_id: 1, last_activity_at: -1 });
userSessionSchema.index({ jti: 1 }, { unique: true });

// 静态方法：获取用户的所有活跃会话
userSessionSchema.statics.getUserSessions = async function(userId) {
  // 🔒 修复：确保 userId 转换为 ObjectId（Mongoose 会自动转换，但显式转换更安全）
  const mongoose = require('mongoose');
  const userIdObj = mongoose.Types.ObjectId.isValid(userId) 
    ? (typeof userId === 'string' ? new mongoose.Types.ObjectId(userId) : userId)
    : userId;
  return this.find({ user_id: userIdObj })
    .sort({ last_activity_at: -1 })
    .lean();
};

// 静态方法：获取用户的会话数量
userSessionSchema.statics.getUserSessionCount = async function(userId) {
  // 🔒 修复：确保 userId 转换为 ObjectId
  const mongoose = require('mongoose');
  const userIdObj = mongoose.Types.ObjectId.isValid(userId) 
    ? (typeof userId === 'string' ? new mongoose.Types.ObjectId(userId) : userId)
    : userId;
  return this.countDocuments({ user_id: userIdObj });
};

// 静态方法：删除用户的最早会话（按最后活动时间）
userSessionSchema.statics.removeOldestSession = async function(userId) {
  // 🔒 修复：确保 userId 转换为 ObjectId
  const mongoose = require('mongoose');
  const userIdObj = mongoose.Types.ObjectId.isValid(userId) 
    ? (typeof userId === 'string' ? new mongoose.Types.ObjectId(userId) : userId)
    : userId;
  const oldestSession = await this.findOne({ user_id: userIdObj })
    .sort({ last_activity_at: 1 })
    .lean();
  
  if (oldestSession) {
    await this.deleteOne({ _id: oldestSession._id });
    return oldestSession;
  }
  return null;
};

// 静态方法：删除用户超过限制的会话（保留最新的N个）
userSessionSchema.statics.keepLatestSessions = async function(userId, maxSessions = 3) {
  // 🔒 修复：确保 userId 转换为 ObjectId
  const mongoose = require('mongoose');
  const userIdObj = mongoose.Types.ObjectId.isValid(userId) 
    ? (typeof userId === 'string' ? new mongoose.Types.ObjectId(userId) : userId)
    : userId;
  const sessions = await this.find({ user_id: userIdObj })
    .sort({ last_activity_at: -1 })
    .lean();
  
  if (sessions.length > maxSessions) {
    const sessionsToRemove = sessions.slice(maxSessions);
    const idsToRemove = sessionsToRemove.map(s => s._id);
    await this.deleteMany({ _id: { $in: idsToRemove } });
    return sessionsToRemove; // 返回被删除的会话对象数组
  }
  return [];
};

// 静态方法：更新会话的最后活动时间
userSessionSchema.statics.updateActivity = async function(jti) {
  return this.updateOne(
    { jti },
    { $set: { last_activity_at: new Date() } }
  );
};

// 静态方法：删除会话
userSessionSchema.statics.removeSession = async function(jti) {
  return this.deleteOne({ jti });
};

// 静态方法：删除用户的所有会话
userSessionSchema.statics.removeAllUserSessions = async function(userId) {
  // 🔒 修复：确保 userId 转换为 ObjectId
  const mongoose = require('mongoose');
  const userIdObj = mongoose.Types.ObjectId.isValid(userId) 
    ? (typeof userId === 'string' ? new mongoose.Types.ObjectId(userId) : userId)
    : userId;
  return this.deleteMany({ user_id: userIdObj });
};

module.exports = mongoose.model('UserSession', userSessionSchema);

