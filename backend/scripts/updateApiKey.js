/**
 * 更新API密钥脚本
 * 将数据库中的API密钥更新为最新值
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const ApiKey = require('../models/ApiKey');
const AdminUser = require('../models/AdminUser');
const crypto = require('crypto');

const NEW_API_KEY = 'sk-SgNtycYWtxe9KGY3Ff0fF4117fFf4d678284E66368042b3c';

async function updateApiKey() {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/naodongai');
    console.log('✅ MongoDB 连接成功\n');

    // 获取或创建管理员用户
    let adminUser = await AdminUser.findOne({ username: 'admin' });
    if (!adminUser) {
      adminUser = await AdminUser.findOne({ username: 'system' });
    }
    if (!adminUser) {
      console.log('⚠️  未找到管理员用户，创建系统用户...');
      adminUser = new AdminUser({
        username: 'system',
        password_hash: 'system',
        email: 'system@naodong.com',
        role: 'admin',
        is_active: true
      });
      await adminUser.save();
    }

    // 加密密钥
    const ALGORITHM = 'aes-256-gcm';
    const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || process.env.API_KEY_ENCRYPTION_KEY || crypto.randomBytes(32).toString('hex');
    
    function encrypt(text) {
      const iv = crypto.randomBytes(16);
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

    // 查找现有的默认密钥
    let defaultKey = await ApiKey.findOne({
      service: 'aihubmix',
      is_default: true
    });

    if (defaultKey) {
      // 检查密钥是否已经是新值
      const currentKey = defaultKey.getDecryptedKey();
      if (currentKey === NEW_API_KEY) {
        console.log('✅ API密钥已经是最新值，无需更新');
      } else {
        console.log('🔄 更新现有API密钥...');
        const encryptedData = encrypt(NEW_API_KEY);
        
        defaultKey.encrypted_key = encryptedData.encrypted;
        defaultKey.iv = encryptedData.iv;
        defaultKey.authTag = encryptedData.authTag;
        defaultKey.updated_by = adminUser._id;
        await defaultKey.save();
        
        console.log('✅ API密钥已更新');
        console.log(`   密钥ID: ${defaultKey._id}`);
        console.log(`   密钥值: ${NEW_API_KEY.substring(0, 10)}...${NEW_API_KEY.substring(NEW_API_KEY.length - 4)}\n`);
      }
    } else {
      // 创建新的默认密钥
      console.log('📝 创建新的默认API密钥...');
      const encryptedData = encrypt(NEW_API_KEY);
      
      defaultKey = new ApiKey({
        name: 'AIHubMix默认密钥',
        service: 'aihubmix',
        description: '用于所有AI工具的默认API密钥',
        encrypted_key: encryptedData.encrypted,
        iv: encryptedData.iv,
        authTag: encryptedData.authTag,
        is_active: true,
        is_default: true,
        created_by: adminUser._id
      });
      
      await defaultKey.save();
      console.log('✅ 默认API密钥创建成功');
      console.log(`   密钥ID: ${defaultKey._id}`);
      console.log(`   密钥值: ${NEW_API_KEY.substring(0, 10)}...${NEW_API_KEY.substring(NEW_API_KEY.length - 4)}\n`);
    }

    // 验证密钥
    const testKey = await ApiKey.getDefaultKey('aihubmix');
    if (testKey === NEW_API_KEY) {
      console.log('✅ 密钥验证成功');
    } else {
      console.log('❌ 密钥验证失败');
      console.log(`   期望: ${NEW_API_KEY}`);
      console.log(`   实际: ${testKey}`);
    }

  } catch (error) {
    console.error('❌ 更新失败:', error);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    console.log('\n✅ 数据库连接已关闭');
  }
}

updateApiKey();

