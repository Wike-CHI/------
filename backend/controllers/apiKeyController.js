const ApiKey = require('../models/ApiKey');
const { AppError, ERROR_CODES } = require('../utils/errorHandler');
const crypto = require('crypto');

// 加密密钥（应该从环境变量获取，与 ApiKey 模型保持一致）
// 优先使用 ENCRYPTION_KEY，其次是 API_KEY_ENCRYPTION_KEY
// 注意：ENCRYPTION_KEY 应该是64字符的hex字符串（32字节）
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

// 加密函数（与 ApiKey 模型保持一致）
function encrypt(text) {
  const iv = crypto.randomBytes(16);
  // ENCRYPTION_KEY是64字符的hex字符串（32字节），直接转换为buffer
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

// 解密函数（与 ApiKey 模型保持一致，用于验证）
function decrypt(encryptedData) {
  const keyBuffer = Buffer.from(ENCRYPTION_KEY, 'hex');
  const decipher = crypto.createDecipheriv(ALGORITHM, keyBuffer, Buffer.from(encryptedData.iv, 'hex'));
  decipher.setAuthTag(Buffer.from(encryptedData.authTag, 'hex'));
  let decrypted = decipher.update(encryptedData.encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

// 获取API密钥列表
const getApiKeys = async (req, res) => {
  try {
    const { service, is_active } = req.query;
    
    const query = {};
    if (service) {
      query.service = service;
    }
    if (is_active !== undefined) {
      query.is_active = is_active === 'true';
    }
    
    const keys = await ApiKey.find(query)
      .sort({ is_default: -1, created_at: -1 })
      .populate('created_by', 'username')
      .populate('updated_by', 'username')
      .lean();
    
    // 添加密钥预览（只显示前4位和后4位），然后移除敏感字段
    const keysWithPreview = keys.map(key => {
      const preview = key.encrypted_key && key.encrypted_key.length > 8
        ? `${key.encrypted_key.substring(0, 4)}****${key.encrypted_key.substring(key.encrypted_key.length - 4)}`
        : '****';
      
      // 移除敏感字段，但保留预览
      const { encrypted_key, iv, authTag, ...safeKey } = key;
      return {
        ...safeKey,
        key_preview: preview
      };
    });
    
    res.json({
      success: true,
      data: keysWithPreview
    });
  } catch (error) {
    console.error('获取API密钥列表失败:', error);
    res.status(500).json({
      success: false,
      message: '获取API密钥列表失败',
      error: error.message
    });
  }
};

// 获取单个API密钥详情（不返回实际密钥值）
const getApiKeyById = async (req, res) => {
  try {
    const { id } = req.params;
    
    const key = await ApiKey.findById(id)
      .populate('created_by', 'username')
      .populate('updated_by', 'username')
      .select('-encrypted_key -iv -authTag') // 不返回加密的密钥值
      .lean();
    
    if (!key) {
      return res.status(404).json({
        success: false,
        message: 'API密钥未找到'
      });
    }
    
    // 添加密钥预览
    if (key.encrypted_key && key.encrypted_key.length > 8) {
      key.key_preview = `${key.encrypted_key.substring(0, 4)}****${key.encrypted_key.substring(key.encrypted_key.length - 4)}`;
    } else {
      key.key_preview = '****';
    }
    
    res.json({
      success: true,
      data: key
    });
  } catch (error) {
    console.error('获取API密钥失败:', error);
    res.status(500).json({
      success: false,
      message: '获取API密钥失败',
      error: error.message
    });
  }
};

// 创建API密钥
const createApiKey = async (req, res) => {
  try {
    const { name, service = 'aihubmix', key, description, is_active = true, is_default = false } = req.body;
    const created_by = req.user.id;
    
    if (!name || !key) {
      return res.status(400).json({
        success: false,
        message: '密钥名称和密钥值是必需的'
      });
    }
    
    // 加密密钥
    const encrypted = encrypt(key);
    
    // 如果设置为默认，先取消其他密钥的默认状态
    if (is_default) {
      await ApiKey.updateMany(
        { service, is_default: true },
        { $set: { is_default: false } }
      );
    }
    
    const newKey = new ApiKey({
      name,
      service,
      encrypted_key: encrypted.encrypted,
      iv: encrypted.iv,
      authTag: encrypted.authTag,
      description,
      is_active,
      is_default,
      created_by
    });
    
    await newKey.save();
    
    // 返回时隐藏密钥值
    const keyResponse = newKey.toObject();
    delete keyResponse.encrypted_key;
    delete keyResponse.iv;
    delete keyResponse.authTag;
    // 显示原始密钥的前后部分（创建时）
    if (key && key.length > 8) {
      keyResponse.key_preview = `${key.substring(0, 4)}****${key.substring(key.length - 4)}`;
    } else {
      keyResponse.key_preview = '****';
    }
    
    res.status(201).json({
      success: true,
      message: 'API密钥创建成功',
      data: keyResponse
    });
  } catch (error) {
    console.error('创建API密钥失败:', error);
    res.status(400).json({
      success: false,
      message: '创建API密钥失败',
      error: error.message
    });
  }
};

// 更新API密钥
const updateApiKey = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, key, description, is_active, is_default } = req.body;
    const updated_by = req.user.id;
    
    const existingKey = await ApiKey.findById(id);
    if (!existingKey) {
      return res.status(404).json({
        success: false,
        message: 'API密钥未找到'
      });
    }
    
    const updateData = {
      updated_by,
      updated_at: new Date()
    };
    
    if (name) updateData.name = name;
    if (description !== undefined) updateData.description = description;
    if (is_active !== undefined) updateData.is_active = is_active;
    
    // 如果提供了新密钥，需要加密
    if (key) {
      const encrypted = encrypt(key);
      updateData.encrypted_key = encrypted.encrypted;
      updateData.iv = encrypted.iv;
      updateData.authTag = encrypted.authTag;
    }
    
    // 如果设置为默认，先取消其他密钥的默认状态
    if (is_default !== undefined && is_default) {
      await ApiKey.updateMany(
        { service: existingKey.service, is_default: true, _id: { $ne: id } },
        { $set: { is_default: false } }
      );
      updateData.is_default = true;
    } else if (is_default === false) {
      updateData.is_default = false;
    }
    
    const updatedKey = await ApiKey.findByIdAndUpdate(id, { $set: updateData }, { new: true })
      .populate('created_by', 'username')
      .populate('updated_by', 'username')
      .select('-encrypted_key -iv -authTag')
      .lean();
    
    // 添加密钥预览
    if (key && key.length > 8) {
      updatedKey.key_preview = `${key.substring(0, 4)}****${key.substring(key.length - 4)}`;
    } else if (existingKey.encrypted_key && existingKey.encrypted_key.length > 8) {
      // 如果没有更新密钥，使用原有加密密钥的预览
      updatedKey.key_preview = `${existingKey.encrypted_key.substring(0, 4)}****${existingKey.encrypted_key.substring(existingKey.encrypted_key.length - 4)}`;
    } else {
      updatedKey.key_preview = '****';
    }
    
    res.json({
      success: true,
      message: 'API密钥更新成功',
      data: updatedKey
    });
  } catch (error) {
    console.error('更新API密钥失败:', error);
    res.status(400).json({
      success: false,
      message: '更新API密钥失败',
      error: error.message
    });
  }
};

// 删除API密钥
const deleteApiKey = async (req, res) => {
  try {
    const { id } = req.params;
    
    const key = await ApiKey.findById(id);
    if (!key) {
      return res.status(404).json({
        success: false,
        message: 'API密钥未找到'
      });
    }
    
    // 如果是默认密钥，不允许删除（需要先取消默认状态）
    if (key.is_default) {
      return res.status(400).json({
        success: false,
        message: '无法删除默认密钥，请先设置其他密钥为默认'
      });
    }
    
    await ApiKey.findByIdAndDelete(id);
    
    res.json({
      success: true,
      message: 'API密钥删除成功'
    });
  } catch (error) {
    console.error('删除API密钥失败:', error);
    res.status(500).json({
      success: false,
      message: '删除API密钥失败',
      error: error.message
    });
  }
};

// 设置默认密钥
const setDefaultKey = async (req, res) => {
  try {
    const { id } = req.params;
    
    const key = await ApiKey.findById(id);
    if (!key) {
      return res.status(404).json({
        success: false,
        message: 'API密钥未找到'
      });
    }
    
    if (!key.is_active) {
      return res.status(400).json({
        success: false,
        message: '无法设置非激活状态的密钥为默认'
      });
    }
    
    await ApiKey.setAsDefault(id, key.service);
    
    res.json({
      success: true,
      message: '默认密钥设置成功'
    });
  } catch (error) {
    console.error('设置默认密钥失败:', error);
    res.status(500).json({
      success: false,
      message: '设置默认密钥失败',
      error: error.message
    });
  }
};

// 测试API密钥
const testApiKey = async (req, res) => {
  try {
    const { id } = req.params;
    
    const key = await ApiKey.findById(id);
    if (!key) {
      return res.status(404).json({
        success: false,
        message: 'API密钥未找到'
      });
    }
    
    // 解密密钥
    const decryptedKey = key.getDecryptedKey();
    if (!decryptedKey) {
      return res.status(500).json({
        success: false,
        message: '密钥解密失败'
      });
    }
    
    // 测试调用AIHubMix API（简单健康检查）
    const axios = require('axios');
    try {
      const testResponse = await axios.get('https://aihubmix.com/v1/models', {
        headers: {
          'Authorization': `Bearer ${decryptedKey}`,
          'Content-Type': 'application/json'
        },
        timeout: 10000
      });
      
      // 记录使用
      await key.recordUsage();
      
      res.json({
        success: true,
        message: 'API密钥测试成功',
        data: {
          status: 'valid',
          response_status: testResponse.status
        }
      });
    } catch (testError) {
      res.json({
        success: false,
        message: 'API密钥测试失败',
        error: testError.response?.statusText || testError.message,
        data: {
          status: 'invalid',
          response_status: testError.response?.status
        }
      });
    }
  } catch (error) {
    console.error('测试API密钥失败:', error);
    res.status(500).json({
      success: false,
      message: '测试API密钥失败',
      error: error.message
    });
  }
};

module.exports = {
  getApiKeys,
  getApiKeyById,
  createApiKey,
  updateApiKey,
  deleteApiKey,
  setDefaultKey,
  testApiKey
};

