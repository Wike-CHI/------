/**
 * 为所有工具配置API端点
 * 此脚本会为所有缺少api_endpoint的工具设置默认的AIHubMix端点
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const AITool = require('../models/AiTool');

// 默认的API端点（AIHubMix）
const DEFAULT_API_ENDPOINT = 'https://aihubmix.com/v1/chat/completions';

async function updateToolsApiEndpoint() {
  try {
    // 连接数据库
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/naodongai');
    console.log('✅ MongoDB 连接成功\n');

    // 获取所有工具
    const allTools = await AITool.find({});
    console.log(`📋 找到 ${allTools.length} 个工具\n`);

    if (allTools.length === 0) {
      console.log('⚠️  数据库中没有任何工具记录！');
      console.log('💡 请先在管理后台创建工具，或运行工具初始化脚本。');
      console.log('   前端需要的工具列表：');
      console.log('   - white-background (白底图)');
      console.log('   - model-pose-change (模特换姿)');
      console.log('   - model-tryon (模特试衣)');
      console.log('   - pattern-extract (印花提取)');
      console.log('   - 其他工具...\n');
      return;
    }

    let updatedCount = 0;
    let skippedCount = 0;

    // 为每个工具配置API端点
    for (const tool of allTools) {
      if (!tool.api_endpoint || tool.api_endpoint.trim() === '') {
        // 更新API端点
        tool.api_endpoint = DEFAULT_API_ENDPOINT;
        await tool.save();
        
        console.log(`✅ 已为工具 "${tool.name}" (${tool.identifier}) 配置API端点: ${DEFAULT_API_ENDPOINT}`);
        updatedCount++;
      } else {
        console.log(`⏭️  工具 "${tool.name}" (${tool.identifier}) 已有API端点: ${tool.api_endpoint}`);
        skippedCount++;
      }
    }

    console.log('\n📊 更新总结:');
    console.log(`   ✅ 更新: ${updatedCount} 个工具`);
    console.log(`   ⏭️  跳过: ${skippedCount} 个工具`);
    console.log(`   📋 总计: ${allTools.length} 个工具`);

    // 验证：显示所有工具的API端点配置
    console.log('\n📋 所有工具的API端点配置:');
    const allToolsWithEndpoint = await AITool.find({}).select('name identifier api_endpoint');
    allToolsWithEndpoint.forEach(tool => {
      console.log(`   - ${tool.name} (${tool.identifier}): ${tool.api_endpoint || '未配置'}`);
    });

  } catch (error) {
    console.error('❌ 更新工具API端点失败:', error);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    console.log('\n✅ 数据库连接已关闭');
  }
}

// 运行脚本
updateToolsApiEndpoint();

