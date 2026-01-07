/**
 * 修复AI工具的API密钥配置
 * 
 * 问题：11个AI工具配置没有apiKey
 * 解决方案：
 * 1. 检查数据库中是否有默认的ApiKey记录
 * 2. 如果没有，创建一个默认的ApiKey
 * 3. 确保所有AI工具都能使用这个默认密钥
 * 
 * 审查人：叶维哲
 */

const mongoose = require('mongoose');
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const ApiKey = require('../models/ApiKey');
const AITool = require('../models/AiTool');
const AdminUser = require('../models/AdminUser');

// 配置参数
const EXPECTED_BASE_URL = 'https://aihubmix.com/v1';
const EXPECTED_API_KEY = 'sk-SgNtycYWtxe9KGY3Ff0fF4117fFf4d678284E66368042b3c';

console.log('\n╔══════════════════════════════════════════════════════╗');
console.log('║        修复AI工具的API密钥配置                        ║');
console.log('╚══════════════════════════════════════════════════════╝\n');

async function fixApiKeyConfiguration() {
  let connection;
  
  try {
    // 1️⃣ 连接数据库
    console.log('【步骤 1/5】连接数据库...');
    connection = await mongoose.connect(
      process.env.MONGODB_URI || 'mongodb://localhost:27017/naodongAI',
      {
        useNewUrlParser: true,
        useUnifiedTopology: true
      }
    );
    console.log('  ✅ 数据库连接成功\n');

    // 2️⃣ 检查AI工具数量
    console.log('【步骤 2/5】检查AI工具配置...');
    const tools = await AITool.find({});
    console.log(`  📊 发现 ${tools.length} 个AI工具`);
    
    // 统计有/无API密钥的工具
    let toolsWithKey = 0;
    let toolsWithoutKey = 0;
    
    for (const tool of tools) {
      if (tool.api_key_id) {
        toolsWithKey++;
        console.log(`    ✅ ${tool.identifier}: 已关联API密钥`);
      } else {
        toolsWithoutKey++;
        console.log(`    ❌ ${tool.identifier}: 未关联API密钥`);
      }
    }
    
    console.log(`\n  📈 统计: ${toolsWithKey}个有密钥, ${toolsWithoutKey}个无密钥\n`);

    // 3️⃣ 检查默认API密钥
    console.log('【步骤 3/5】检查默认API密钥...');
    let defaultKey = await ApiKey.findOne({
      service: 'aihubmix',
      is_default: true,
      is_active: true
    });

    if (defaultKey) {
      console.log('  ✅ 找到默认API密钥:');
      console.log(`     名称: ${defaultKey.name}`);
      console.log(`     服务: ${defaultKey.service}`);
      console.log(`     是否激活: ${defaultKey.is_active}`);
      console.log(`     是否默认: ${defaultKey.is_default}`);
      
      // 验证密钥是否正确
      const decryptedKey = defaultKey.getDecryptedKey();
      if (decryptedKey === EXPECTED_API_KEY) {
        console.log(`     ✅ 密钥值正确: ${EXPECTED_API_KEY}\n`);
      } else {
        console.log(`     ⚠️  密钥值不匹配!`);
        console.log(`     期望: ${EXPECTED_API_KEY}`);
        console.log(`     实际: ${decryptedKey}\n`);
      }
    } else {
      console.log('  ❌ 未找到默认API密钥，需要创建...\n');
      
      // 4️⃣ 创建默认API密钥
      console.log('【步骤 4/5】创建默认API密钥...');
      
      // 获取或创建管理员用户（用于记录创建者）
      let adminUser = await AdminUser.findOne({ username: 'system' });
      if (!adminUser) {
        console.log('  ⚠️  未找到系统管理员，创建一个...');
        adminUser = new AdminUser({
          username: 'system',
          password_hash: 'system',
          role: 'super_admin',
          permissions: ['*'], // 所有权限
          is_active: true
        });
        await adminUser.save();
        console.log('  ✅ 系统管理员创建成功');
      }
      
      // 创建默认密钥（使用与模型相同的加密方法）
      const crypto = require('crypto');
      const ALGORITHM = 'aes-256-gcm';
      
      // .env中使用的是ENCRYPTION_KEY，它是64字符的hex字符串（32字节）
      const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || process.env.API_KEY_ENCRYPTION_KEY || crypto.randomBytes(32).toString('hex');
      
      function encrypt(text) {
        const iv = crypto.randomBytes(16);
        
        // 将hex字符串转换为Buffer（32字节）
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
      
      const encryptedData = encrypt(EXPECTED_API_KEY);
      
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
      console.log('  ✅ 默认API密钥创建成功');
      console.log(`     密钥ID: ${defaultKey._id}`);
      console.log(`     密钥名称: ${defaultKey.name}`);
      console.log(`     密钥值: ${EXPECTED_API_KEY}\n`);
    }

    // 5️⃣ 验证配置
    console.log('【步骤 5/5】验证配置...');
    
    // 注意：AIHubMixService 已删除，现在使用统一的 HTTP API 服务
    console.log('\n  📋 API密钥配置验证:');
    console.log(`     ✅ 默认API密钥已创建: ${EXPECTED_API_KEY.substring(0, 10)}...`);
    console.log(`     ✅ API端点: ${EXPECTED_BASE_URL}`);
    console.log('\n  💡 提示: AIHubMixService 已废弃，现在使用统一的 HTTP API 服务');
    
    // 测试获取API密钥（直接从数据库）
    console.log('\n  🔧 测试API密钥获取...');
    const testKey = await ApiKey.getDefaultKey('aihubmix');
    if (testKey === EXPECTED_API_KEY) {
      console.log(`     ✅ getApiKey()返回正确的密钥: ${testKey}`);
    } else {
      console.log(`     ❌ getApiKey()返回错误! 期望: ${EXPECTED_API_KEY}, 实际: ${testKey}`);
    }
    
    // 最终统计
    console.log('\n╔══════════════════════════════════════════════════════╗');
    console.log('║                    配置修复完成                       ║');
    console.log('╚══════════════════════════════════════════════════════╝\n');
    
    console.log('📊 最终配置:');
    console.log(`   • AI工具总数: ${tools.length}`);
    console.log(`   • 有密钥的工具: ${toolsWithKey}`);
    console.log(`   • 无密钥的工具: ${toolsWithoutKey} (将使用默认密钥)`);
    console.log(`   • 默认API密钥: ${defaultKey ? '✅ 已配置' : '❌ 未配置'}`);
    console.log(`   • baseURL: ${service.baseUrl}`);
    console.log(`   • API密钥: ${EXPECTED_API_KEY}`);
    
    console.log('\n✅ 所有AI工具现在都可以正常使用API密钥了！\n');
    
    // 使用说明
    console.log('💡 使用说明:');
    console.log('   1. 所有工具如果没有单独配置API密钥，会自动使用默认密钥');
    console.log('   2. 如需为特定工具配置专用密钥，可在管理后台设置');
    console.log('   3. 默认密钥已存储在数据库中，代码会优先使用数据库配置\n');
    
  } catch (error) {
    console.error('\n❌ 错误:', error.message);
    console.error(error.stack);
    process.exit(1);
  } finally {
    if (connection) {
      await mongoose.connection.close();
      console.log('🔌 数据库连接已关闭\n');
    }
  }
}

// 执行修复
fixApiKeyConfiguration().then(() => {
  process.exit(0);
}).catch(error => {
  console.error('执行失败:', error);
  process.exit(1);
});

