/**
 * 检查数据库中的工具列表
 * 用于验证删除操作是否成功
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const AITool = require('../models/AiTool');

async function checkTools() {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/naodongai');
    console.log('✅ MongoDB 连接成功');

    const allTools = await AITool.find({}).sort({ created_at: -1 });
    console.log(`\n📊 数据库中的工具总数: ${allTools.length}\n`);

    // 需要删除的工具列表
    const toolsToDelete = ['try-on-clothes', 'glasses-tryon', 'shoe-tryon', 'color-change', 'ai-model'];
    
    console.log('📋 所有工具列表:');
    allTools.forEach(tool => {
      const shouldDelete = toolsToDelete.includes(tool.identifier);
      const marker = shouldDelete ? ' ❌ 应该删除' : ' ✅';
      console.log(`   ${marker} ${tool.name} (${tool.identifier})`);
    });

    // 检查是否有需要删除的工具
    const foundToDelete = allTools.filter(t => toolsToDelete.includes(t.identifier));
    if (foundToDelete.length > 0) {
      console.log(`\n⚠️  发现 ${foundToDelete.length} 个应该删除的工具:`);
      foundToDelete.forEach(t => {
        console.log(`   - ${t.name} (${t.identifier})`);
      });
      console.log('\n💡 请运行: node scripts/deleteUnusedTools.js 来删除这些工具');
    } else {
      console.log('\n✅ 所有不需要的工具都已删除！');
    }

    // 前端需要的工具列表
    const frontendTools = [
      'white-background', 'model-pose-change', 'model-tryon', 'scene-change',
      'fashion-design', 'comic-illustration', 'style-to-sketch', 'fabric-tryon',
      'print-design', 'pattern-extract', 'ai-video'
    ];

    const foundFrontendTools = allTools.filter(t => frontendTools.includes(t.identifier));
    console.log(`\n✅ 前端需要的工具: ${foundFrontendTools.length}/${frontendTools.length}`);
    
    if (foundFrontendTools.length === frontendTools.length) {
      console.log('✅ 所有前端工具都已存在！');
    } else {
      const missing = frontendTools.filter(id => !allTools.find(t => t.identifier === id));
      if (missing.length > 0) {
        console.log(`⚠️  缺少工具: ${missing.join(', ')}`);
      }
    }

  } catch (error) {
    console.error('❌ 检查失败:', error);
  } finally {
    await mongoose.connection.close();
  }
}

checkTools();

