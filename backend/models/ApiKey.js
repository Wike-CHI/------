const mongoose = require('mongoose');
const crypto = require('crypto');

// 加密密钥（应该从环境变量获取，这里使用默认值）
// 优先使用ENCRYPTION_KEY（.env中配置），其次是API_KEY_ENCRYPTION_KEY
// ⚠️ 警告：如果没有设置环境变量，每次重启服务器都会生成新的随机密钥，导致无法解密之前保存的密钥
let ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || process.env.API_KEY_ENCRYPTION_KEY;
if (!ENCRYPTION_KEY) {
  const randomKey = crypto.randomBytes(32).toString('hex');
  console.warn('⚠️ ⚠️ ⚠️ 警告：未设置 ENCRYPTION_KEY 或 API_KEY_ENCRYPTION_KEY 环境变量！');
  console.warn('⚠️ 当前使用随机生成的密钥，重启服务器后无法解密已保存的API密钥！');
  console.warn(`⚠️ 请在 .env 文件中设置：ENCRYPTION_KEY=${randomKey}`);
  ENCRYPTION_KEY = randomKey;
}
const ALGORITHM = 'aes-256-gcm';

// 加密函数
function encrypt(text) {
  const iv = crypto.randomBytes(16);
  // ENCRYPTION_KEY是64字符的hex字符串（32字节）
  const keyBuffer = Buffer.from(ENCRYPTION_KEY, 'hex');
  const cipher = crypto.createCipheriv(ALGORITHM, keyBuffer, iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag();
  return {
    encrypted: encrypted,
    iv: iv.toString('hex'),
    authTag: authTag.toString('hex')
  };
}

// 解密函数
function decrypt(encryptedData) {
  // ENCRYPTION_KEY是64字符的hex字符串（32字节）
  const keyBuffer = Buffer.from(ENCRYPTION_KEY, 'hex');
  const decipher = crypto.createDecipheriv(
    ALGORITHM,
    keyBuffer,
    Buffer.from(encryptedData.iv, 'hex')
  );
  decipher.setAuthTag(Buffer.from(encryptedData.authTag, 'hex'));
  let decrypted = decipher.update(encryptedData.encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

const apiKeySchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, '密钥名称是必需的'],
    trim: true,
    maxlength: [100, '密钥名称不能超过100个字符']
  },
  service: {
    type: String,
    required: [true, '服务类型是必需的'],
    enum: ['aihubmix', 'openai', 'other'],
    default: 'aihubmix',
    index: true
  },
  encrypted_key: {
    type: String,
    required: [true, '密钥值是必需的']
  },
  iv: {
    type: String,
    required: false // 允许为空，pre-save hook 会在保存前设置
  },
  authTag: {
    type: String,
    required: false // 允许为空，pre-save hook 会在保存前设置
  },
  is_active: {
    type: Boolean,
    default: true
  },
  is_default: {
    type: Boolean,
    default: false
  },
  description: {
    type: String,
    maxlength: [500, '描述不能超过500个字符']
  },
  last_used_at: {
    type: Date,
    default: null
  },
  usage_count: {
    type: Number,
    default: 0
  },
  created_by: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'AdminUser',
    required: true
  },
  updated_by: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'AdminUser',
    default: null
  }
}, {
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }
});

// 验证前加密密钥（在验证之前执行，确保iv和authTag在验证时已存在）
apiKeySchema.pre('validate', function(next) {
  // 如果encrypted_key字段被修改，需要检查是否需要加密
  if (this.isModified('encrypted_key')) {
    const encryptedKeyValue = this.encrypted_key;
    
    if (!encryptedKeyValue || encryptedKeyValue.trim() === '') {
      return next(new Error('API密钥不能为空'));
    }
    
    // 判断是否为明文密钥
    const hasIv = this.iv && this.iv.trim().length > 0;
    const hasAuthTag = this.authTag && this.authTag.trim().length > 0;
    const isIvCleared = this.isModified('iv') && !this.iv;
    const isAuthTagCleared = this.isModified('authTag') && !this.authTag;
    
    // 如果没有iv/authTag或被清除，则认为是明文，需要加密
    if (!hasIv || !hasAuthTag || isIvCleared || isAuthTagCleared) {
      try {
        const plainKey = encryptedKeyValue.trim();
        const encrypted = encrypt(plainKey);
        this.encrypted_key = encrypted.encrypted;
        this.iv = encrypted.iv;
        this.authTag = encrypted.authTag;
      } catch (encryptError) {
        console.error('❌ 密钥加密失败:', encryptError);
        return next(new Error('密钥加密失败: ' + encryptError.message));
      }
    }
  }
  next();
});

// 虚拟字段：获取解密后的密钥（仅用于内部使用）
apiKeySchema.methods.getDecryptedKey = function() {
  try {
    return decrypt({
      encrypted: this.encrypted_key,
      iv: this.iv,
      authTag: this.authTag
    });
  } catch (error) {
    console.error('解密API密钥失败:', error);
    return null;
  }
};

// 更新最后使用时间和使用次数
apiKeySchema.methods.recordUsage = function() {
  this.last_used_at = new Date();
  this.usage_count += 1;
  return this.save();
};

// 设置为默认密钥（同时取消其他密钥的默认状态）
apiKeySchema.statics.setAsDefault = async function(keyId, service) {
  // 先取消该服务下所有密钥的默认状态
  await this.updateMany(
    { service, is_default: true },
    { $set: { is_default: false } }
  );
  
  // 设置当前密钥为默认
  return this.findByIdAndUpdate(
    keyId,
    { $set: { is_default: true } },
    { new: true }
  );
};

// 获取默认密钥（用于服务使用）
apiKeySchema.statics.getDefaultKey = async function(service = 'aihubmix') {
  const key = await this.findOne({ service, is_default: true, is_active: true });
  if (key) {
    return key.getDecryptedKey();
  }
  return null;
};

// 创建索引
apiKeySchema.index({ service: 1, is_default: 1 });
apiKeySchema.index({ service: 1, is_active: 1 });
apiKeySchema.index({ created_at: -1 });

module.exports = mongoose.model('ApiKey', apiKeySchema);

