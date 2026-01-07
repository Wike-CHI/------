/**
 * 修复工具与模型的绑定关系
 * 将 pattern-extract 工具的绑定设置为默认绑定
 */

const mongoose = require('mongoose');
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const ToolModelBinding = require('../models/ToolModelBinding');

async function fixToolModelBinding() {
  try {
    // 连接数据库
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/naodong';
    await mongoose.connect(mongoUri);
    console.log('✅ 数据库连接成功');

    // 查找 pattern-extract 工具的绑定
    const AITool = require('../models/AiTool');
    const tool = await AITool.findOne({ identifier: 'pattern-extract' });
    
    if (!tool) {
      console.error('❌ 工具 pattern-extract 不存在');
      return;
    }

    console.log(`\n🔍 查找工具绑定: ${tool._id}`);
    
    // 查找所有绑定
    const bindings = await ToolModelBinding.find({ tool_id: tool._id });
    console.log(`   找到 ${bindings.length} 个绑定`);
    
    if (bindings.length === 0) {
      console.error('❌ 未找到绑定');
      return;
    }

    // 将所有绑定设置为非默认，然后将第一个启用且有效的绑定设置为默认
    for (const binding of bindings) {
      binding.is_default = false;
      await binding.save();
    }

    // 找到第一个启用且有效的绑定，设置为默认
    const activeBinding = bindings.find(b => b.enabled && b.model_id) || bindings[0];
    if (activeBinding) {
      activeBinding.is_default = true;
      await activeBinding.save();
      console.log(`✅ 已将绑定 ${activeBinding._id} 设置为默认绑定`);
      console.log(`   - 模型ID: ${activeBinding.model_id}`);
      console.log(`   - 启用状态: ${activeBinding.enabled}`);
    } else {
      console.error('❌ 未找到有效的绑定');
    }

    console.log(`\n✅ 修复完成`);
    
  } catch (error) {
    console.error('❌ 修复失败:', error);
  } finally {
    await mongoose.disconnect();
    console.log('✅ 数据库连接已关闭');
  }
}

// 运行修复
fixToolModelBinding();

