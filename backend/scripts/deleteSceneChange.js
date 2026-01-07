/**
 * 删除场景更换工具脚本
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const AITool = require('../models/AiTool');

async function deleteSceneChange() {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/naodongai');
    console.log('✅ MongoDB 连接成功');

    const result = await AITool.deleteMany({ identifier: 'scene-change' });
    console.log(`🗑️  已删除 ${result.deletedCount} 个场景更换工具`);

    const remainingTools = await AITool.find({}).sort({ created_at: -1 });
    console.log(`\n📋 剩余工具列表 (${remainingTools.length} 个):`);
    remainingTools.forEach(tool => {
      console.log(`   - ${tool.name} (${tool.identifier})`);
    });

  } catch (error) {
    console.error('❌ 删除失败:', error);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    console.log('✅ 数据库连接已关闭');
  }
}

deleteSceneChange();

