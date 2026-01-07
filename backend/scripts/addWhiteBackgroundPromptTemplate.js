/**
 * 为 white-background 工具添加提示词模板
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const AITool = require('../models/AiTool');

const WHITE_BACKGROUND_PROMPT_TEMPLATE = `严格按照此原图的{类目}进行视角转换，基于原图{类目}的**精确面料、纹理、图案和文字**生成其{方向}{类型}展示图，视角正向对准{方向}中心，纯白色无缝背景。输出画面必须满足：1. 内部空置无人 2. 无任何衣架或支撑物 3. **面料肌理、颜色和图案文字必须作为原图的连贯延伸** 4. **背景为纯白色** 5. **无任何原图中不存在的标签、商标或文字**。
(head:1.5), (human:1.5)`;

const WHITE_BACKGROUND_NEGATIVE_PROMPT = 'blurry, low quality, artifacts, distorted, people, human, mannequin, hanger, background color, shadows, text, logo, label';

async function addPromptTemplate() {
  try {
    console.log('🔍 开始为 white-background 工具添加提示词模板...\n');
    
    // 连接数据库
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ MongoDB 连接成功\n');
    
    // 查找 white-background 工具
    const tool = await AITool.findOne({ identifier: 'white-background' });
    
    if (!tool) {
      console.log('❌ 未找到 white-background 工具');
      console.log('\n💡 建议: 先运行 node scripts/addNewAITools.js 或 node scripts/syncAIToolsConfig.js 来创建工具');
      process.exit(1);
    }
    
    console.log('✅ 找到 white-background 工具:');
    console.log(`   名称: ${tool.name}`);
    console.log(`   ID: ${tool._id}`);
    console.log(`   Identifier: ${tool.identifier}`);
    console.log(`   当前 prompt_template: ${tool.prompt_template ? `已存在 (${tool.prompt_template.length} 字符)` : '❌ 缺失'}`);
    console.log(`   当前 negative_prompt: ${tool.negative_prompt ? `已存在 (${tool.negative_prompt.length} 字符)` : '❌ 缺失'}\n`);
    
    // 更新提示词模板
    const updateData = {};
    
    if (!tool.prompt_template || tool.prompt_template.trim() === '') {
      updateData.prompt_template = WHITE_BACKGROUND_PROMPT_TEMPLATE;
      console.log('📝 将添加 prompt_template...');
    } else {
      console.log('⚠️  prompt_template 已存在，将更新为新的模板...');
      updateData.prompt_template = WHITE_BACKGROUND_PROMPT_TEMPLATE;
    }
    
    if (!tool.negative_prompt || tool.negative_prompt.trim() === '') {
      updateData.negative_prompt = WHITE_BACKGROUND_NEGATIVE_PROMPT;
      console.log('📝 将添加 negative_prompt...');
    } else {
      console.log('⚠️  negative_prompt 已存在，将更新为新的模板...');
      updateData.negative_prompt = WHITE_BACKGROUND_NEGATIVE_PROMPT;
    }
    
    // 执行更新
    const updatedTool = await AITool.findByIdAndUpdate(
      tool._id,
      { $set: updateData },
      { new: true }
    );
    
    console.log('\n✅ 更新成功！');
    console.log(`   新的 prompt_template 长度: ${updatedTool.prompt_template.length} 字符`);
    console.log(`   新的 negative_prompt 长度: ${updatedTool.negative_prompt.length} 字符`);
    console.log(`\n📋 prompt_template 预览 (前200字符):`);
    console.log(`   ${updatedTool.prompt_template.substring(0, 200)}...`);
    console.log(`\n📋 negative_prompt:`);
    console.log(`   ${updatedTool.negative_prompt}`);
    
    await mongoose.disconnect();
    console.log('\n✅ 数据库连接已关闭');
    process.exit(0);
  } catch (error) {
    console.error('❌ 错误:', error);
    console.error('错误堆栈:', error.stack);
    await mongoose.disconnect();
    process.exit(1);
  }
}

addPromptTemplate();

