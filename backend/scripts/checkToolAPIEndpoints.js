// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const AITool = require('../models/AiTool');

async function checkToolAPIEndpoints() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ 数据库连接成功\n');

    // 获取所有工具
    const tools = await AITool.find({}).select('identifier name api_endpoint config.sdk_platform config.api_endpoint').lean();

    console.log('='.repeat(80));
    console.log('📋 工具API接口配置检查');
    console.log('='.repeat(80));

    tools.forEach((tool, index) => {
      console.log(`\n${index + 1}. ${tool.identifier} (${tool.name})`);
      
      // 检查API端点配置
      const apiEndpoint = tool.api_endpoint || tool.config?.api_endpoint;
      const sdkPlatform = tool.config?.sdk_platform;
      
      if (apiEndpoint) {
        console.log(`   ✅ API端点: ${apiEndpoint}`);
      } else {
        console.log(`   ℹ️  API端点: 未配置 (将使用默认: https://aihubmix.com/v1)`);
      }
      
      if (sdkPlatform) {
        console.log(`   ✅ SDK平台: ${sdkPlatform}`);
      } else {
        console.log(`   ℹ️  SDK平台: 未配置 (将使用默认: openai)`);
      }
      
      // 显示完整的API URL
      const baseUrl = apiEndpoint || 'https://aihubmix.com/v1';
      let fullApiUrl = baseUrl;
      if (!baseUrl.includes('/chat/completions') && !baseUrl.includes('/v1/')) {
        fullApiUrl = `${baseUrl}/chat/completions`;
      } else if (baseUrl.endsWith('/v1')) {
        fullApiUrl = `${baseUrl}/chat/completions`;
      }
      console.log(`   📍 完整API URL: ${fullApiUrl}`);
    });

    console.log('\n' + '='.repeat(80));
    console.log('📊 总结:');
    console.log(`   总工具数: ${tools.length}`);
    console.log(`   已配置API端点: ${tools.filter(t => t.api_endpoint || t.config?.api_endpoint).length}`);
    console.log(`   已配置SDK平台: ${tools.filter(t => t.config?.sdk_platform).length}`);

    // 检查是否有工具使用不同的API端点
    const endpoints = new Map();
    tools.forEach(tool => {
      const endpoint = tool.api_endpoint || tool.config?.api_endpoint || 'https://aihubmix.com/v1';
      if (!endpoints.has(endpoint)) {
        endpoints.set(endpoint, []);
      }
      endpoints.get(endpoint).push(tool.identifier);
    });

    console.log('\n📌 API端点分组:');
    endpoints.forEach((toolIds, endpoint) => {
      console.log(`   ${endpoint}: ${toolIds.join(', ')}`);
    });

    await mongoose.disconnect();
    console.log('\n✅ 检查完成');
    process.exit(0);
  } catch (error) {
    console.error('❌ 检查失败:', error);
    process.exit(1);
  }
}

checkToolAPIEndpoints();

