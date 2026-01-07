/**
 * 强制删除工具脚本
 * 直接删除，不检查是否存在
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const AITool = require('../models/AiTool');

// 需要删除的工具identifier列表
const toolsToDelete = [
  'try-on-clothes',    // 同版型试衣
  'glasses-tryon',     // 配件试戴
  'shoe-tryon',        // 鞋靴试穿
  'color-change',      // 商品换色
  'ai-model'           // AI模特生成
];

async function forceDeleteTools() {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/naodongai');
    console.log('✅ MongoDB 连接成功');
    console.log(`📋 连接数据库: ${mongoose.connection.name}`);

    let deletedCount = 0;
    let notFoundCount = 0;

    for (const identifier of toolsToDelete) {
      const result = await AITool.deleteMany({ identifier });
      if (result.deletedCount > 0) {
        console.log(`🗑️  已删除 ${result.deletedCount} 个工具: ${identifier}`);
        deletedCount += result.deletedCount;
      } else {
        console.log(`ℹ️  工具 ${identifier} 不存在，跳过`);
        notFoundCount++;
      }
    }

    console.log('\n📊 删除总结:');
    console.log(`   🗑️  成功删除: ${deletedCount} 个工具`);
    console.log(`   ℹ️  未找到: ${notFoundCount} 个工具`);

    // 验证：显示剩余工具
    const remainingTools = await AITool.find({}).sort({ created_at: -1 });
    console.log(`\n📋 剩余工具列表 (${remainingTools.length} 个):`);
    remainingTools.forEach(tool => {
      console.log(`   - ${tool.name} (${tool.identifier})`);
    });

    // 再次检查是否还有需要删除的工具
    const stillExists = await AITool.find({ identifier: { $in: toolsToDelete } });
    if (stillExists.length > 0) {
      console.log(`\n⚠️  警告：仍有 ${stillExists.length} 个工具未被删除:`);
      stillExists.forEach(t => {
        console.log(`   - ${t.name} (${t.identifier}) - ID: ${t._id}`);
      });
    } else {
      console.log('\n✅ 所有不需要的工具都已成功删除！');
    }

  } catch (error) {
    console.error('❌ 删除工具失败:', error);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    console.log('✅ 数据库连接已关闭');
  }
}

forceDeleteTools();

