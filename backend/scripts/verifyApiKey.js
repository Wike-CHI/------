/**
 * 验证API密钥配置
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const ApiKey = require('../models/ApiKey');

const EXPECTED_KEY = 'sk-SgNtycYWtxe9KGY3Ff0fF4117fFf4d678284E66368042b3c';

async function verifyApiKey() {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/naodongai');
    console.log('✅ MongoDB 连接成功\n');

    // 1. 检查数据库中的密钥
    console.log('📋 检查数据库API密钥:');
    const dbKey = await ApiKey.getDefaultKey('aihubmix');
    if (dbKey === EXPECTED_KEY) {
      console.log('   ✅ 数据库密钥正确');
      console.log(`   密钥: ${dbKey.substring(0, 10)}...${dbKey.substring(dbKey.length - 4)}\n`);
    } else {
      console.log('   ❌ 数据库密钥不匹配');
      console.log(`   期望: ${EXPECTED_KEY.substring(0, 10)}...${EXPECTED_KEY.substring(EXPECTED_KEY.length - 4)}`);
      console.log(`   实际: ${dbKey ? dbKey.substring(0, 10) + '...' + dbKey.substring(dbKey.length - 4) : '未配置'}\n`);
    }

    // 2. 检查服务配置（AIHubMixService 已删除，现在使用统一的 HTTP API 服务）
    console.log('📋 检查API密钥配置:');
    console.log('   💡 提示: AIHubMixService 已废弃，现在使用统一的 HTTP API 服务');
    console.log('   ✅ API密钥直接从数据库读取\n');

    // 3. 检查环境变量
    console.log('📋 检查环境变量:');
    const envKey = process.env.NANOBANANA_API_KEY || process.env.AIHUBMIX_API_KEY;
    if (envKey) {
      console.log(`   环境变量: ${envKey.substring(0, 10)}...${envKey.substring(envKey.length - 4)}`);
      if (envKey === EXPECTED_KEY) {
        console.log('   ✅ 环境变量密钥正确\n');
      } else {
        console.log('   ⚠️  环境变量密钥与期望值不同\n');
      }
    } else {
      console.log('   ⚠️  未设置环境变量（将使用数据库密钥）\n');
    }

    // 4. 总结
    console.log('📋 配置总结:');
    if (dbKey === EXPECTED_KEY) {
      console.log('   ✅ API密钥配置正确，可以正常使用');
    } else {
      console.log('   ❌ API密钥配置有问题，请运行 updateApiKey.js 更新');
    }

  } catch (error) {
    console.error('❌ 验证失败:', error);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    console.log('\n✅ 数据库连接已关闭');
  }
}

verifyApiKey();

