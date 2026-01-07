// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const AITool = require('../models/AiTool');

async function fixModelTryonPrompt() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ 数据库连接成功\n');

    // 查找 model-tryon 工具
    const tool = await AITool.findOne({ identifier: 'model-tryon' });
    
    if (!tool) {
      console.log('❌ 未找到 model-tryon 工具');
      process.exit(1);
    }

    console.log('当前提示词:', tool.prompt_template);
    console.log('\n修复为正确的提示词...');

    // 正确的 model-tryon 提示词
    const correctPrompt = 'Virtual try-on, model wearing clothes naturally, realistic fit and draping, maintain model pose and appearance, professional fashion photography, high quality garment details';

    // 更新提示词
    tool.prompt_template = correctPrompt;
    await tool.save();

    console.log('✅ 已修复 model-tryon 的提示词');
    console.log('新提示词:', tool.prompt_template);

    // 验证修复
    const updatedTool = await AITool.findOne({ identifier: 'model-tryon' });
    const poseChangeTool = await AITool.findOne({ identifier: 'model-pose-change' });
    
    if (updatedTool.prompt_template === poseChangeTool.prompt_template) {
      console.log('⚠️  提示词仍然重复，请手动检查');
    } else {
      console.log('✅ 提示词已修复，不再重复');
    }

    await mongoose.disconnect();
    console.log('\n✅ 修复完成');
    process.exit(0);
  } catch (error) {
    console.error('❌ 修复失败:', error);
    process.exit(1);
  }
}

fixModelTryonPrompt();

