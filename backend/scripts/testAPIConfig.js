/**
 * 测试API配置和密钥
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const ApiKey = require('../models/ApiKey');
const AITool = require('../models/AiTool');

async function testAPIConfig() {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/naodongai');
    console.log('✅ MongoDB 连接成功\n');

    // 1. 检查环境变量
    console.log('📋 环境变量配置:');
    const envKey = process.env.NANOBANANA_API_KEY;
    if (envKey) {
      console.log(`   ✅ NANOBANANA_API_KEY: ${envKey.substring(0, 10)}...${envKey.substring(envKey.length - 4)}`);
    } else {
      console.log('   ⚠️  NANOBANANA_API_KEY: 未设置');
    }
    console.log('');

    // 2. 检查数据库中的API密钥
    console.log('📋 数据库API密钥配置:');
    try {
      const dbKey = await ApiKey.getDefaultKey('aihubmix');
      if (dbKey) {
        console.log(`   ✅ 数据库密钥: ${dbKey.substring(0, 10)}...${dbKey.substring(dbKey.length - 4)}`);
      } else {
        console.log('   ⚠️  数据库中没有默认密钥');
      }
    } catch (error) {
      console.log(`   ❌ 获取数据库密钥失败: ${error.message}`);
    }
    console.log('');

    // 3. 检查API配置（AIHubMixService 已删除，现在使用统一的 HTTP API 服务）
    console.log('📋 API配置:');
    console.log('   💡 提示: AIHubMixService 已废弃，现在使用统一的 HTTP API 服务');
    console.log('   ✅ API密钥直接从数据库读取');
    console.log('');

    // 4. 检查工具配置
    console.log('📋 工具配置检查:');
    const tools = await AITool.find({ enabled: true }).limit(5);
    console.log(`   启用的工具数量: ${tools.length}`);
    tools.forEach(tool => {
      console.log(`   - ${tool.name} (${tool.identifier}): 积分=${tool.credit_cost}, 提示词=${tool.prompt_template ? '已配置' : '未配置'}`);
    });
    console.log('');

    // 5. 测试API密钥有效性（可选）
    console.log('📋 API密钥测试:');
    const dbKey = await ApiKey.getDefaultKey('aihubmix');
    if (dbKey) {
      console.log('   ✅ API密钥已配置');
      console.log(`   密钥: ${dbKey.substring(0, 10)}...${dbKey.substring(dbKey.length - 4)}`);
      console.log('   💡 提示: 如果API调用失败，请检查密钥是否有效');
    } else {
      console.log('   ❌ API密钥未配置');
      console.log('   💡 解决方案:');
      console.log('      1. 在数据库中配置API密钥（运行 fix-ai-tools-apikey.js）');
      console.log('      2. 或在AI模型管理中配置API密钥');
    }

  } catch (error) {
    console.error('❌ 测试失败:', error);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    console.log('\n✅ 数据库连接已关闭');
  }
}

testAPIConfig();

