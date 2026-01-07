/**
 * 从数据库中完全删除 type 和 category 字段（使用 $unset）
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const AITool = require('../models/AiTool');

async function removeTypeAndCategoryFields() {
  try {
    console.log('🔍 开始从数据库中完全删除 type 和 category 字段...\n');
    
    // 连接数据库
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ MongoDB 连接成功\n');
    
    // 查找所有工具
    const tools = await AITool.find({});
    console.log(`📋 找到 ${tools.length} 个工具记录\n`);
    
    if (tools.length === 0) {
      console.log('⚠️  数据库中没有工具记录');
      process.exit(0);
    }
    
    // 显示当前状态
    console.log('📊 删除前的状态:');
    tools.forEach((tool, index) => {
      console.log(`   ${index + 1}. ${tool.name} (${tool.identifier})`);
      console.log(`      type: ${tool.type !== undefined ? tool.type : '不存在'}`);
      console.log(`      category: ${tool.category !== undefined ? tool.category : '不存在'}`);
    });
    console.log('');
    
    // 使用 $unset 完全删除字段
    const result = await AITool.updateMany(
      {},
      {
        $unset: {
          type: '',
          category: ''
        }
      }
    );
    
    console.log(`✅ 更新完成:`);
    console.log(`   匹配的记录数: ${result.matchedCount}`);
    console.log(`   修改的记录数: ${result.modifiedCount}\n`);
    
    // 验证删除结果
    const updatedTools = await AITool.find({}).lean();
    console.log('📊 删除后的状态:');
    updatedTools.forEach((tool, index) => {
      console.log(`   ${index + 1}. ${tool.name} (${tool.identifier})`);
      console.log(`      type: ${tool.type !== undefined ? tool.type : '已删除'}`);
      console.log(`      category: ${tool.category !== undefined ? tool.category : '已删除'}`);
    });
    
    console.log('\n✅ 操作完成');
    process.exit(0);
  } catch (error) {
    console.error('❌ 操作失败:', error);
    console.error('错误堆栈:', error.stack);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
  }
}

removeTypeAndCategoryFields();

