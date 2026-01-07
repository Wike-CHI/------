/**
 * 为 white-background 工具添加提示词模板
 * 运行: node scripts/addWhiteBackgroundPrompt.js
 */

const mongoose = require('mongoose');
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });

const AITool = require('../models/AiTool');

const WHITE_BACKGROUND_PROMPT = `严格按照此原图的{类目}进行视角转换，基于原图{类目}的**精确面料、纹理、图案和文字**生成其{方向}{类型}展示图，视角正向对准{方向}中心，纯白色无缝背景。输出画面必须满足：1. 内部空置无人 2. 无任何衣架或支撑物 3. **面料肌理、颜色和图案文字必须作为原图的连贯延伸** 4. **背景为纯白色** 5. **无任何原图中不存在的标签、商标或文字**。(head:1.5), (human:1.5)`;

const WHITE_BACKGROUND_NEGATIVE_PROMPT = 'blurry, low quality, artifacts, distorted, people, human, mannequin, hanger, background color, shadows, text, logo, label';

async function addWhiteBackgroundPrompt() {
  try {
    // 连接数据库
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/naodong';
    await mongoose.connect(mongoUri, {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });
    console.log('✅ 已连接到 MongoDB');

    // 查找 white-background 工具
    const tool = await AITool.findOne({ identifier: 'white-background' });
    
    if (!tool) {
      console.log('❌ 未找到 white-background 工具，正在创建...');
      
      // 创建工具
      const newTool = new AITool({
        identifier: 'white-background',
        name: '白底图',
        description: '智能去除背景，生成纯白底商品图',
        credit_cost: 10,
        enabled: true,
        prompt_template: WHITE_BACKGROUND_PROMPT,
        negative_prompt: WHITE_BACKGROUND_NEGATIVE_PROMPT,
        config: {
          max_resolution: '2560x1440',
          max_prompt_length: 500,
          supported_formats: ['image/png', 'image/jpeg', 'image/webp']
        }
      });
      
      await newTool.save();
      console.log('✅ 已创建 white-background 工具并添加提示词模板');
    } else {
      console.log('✅ 找到 white-background 工具');
      
      // 检查是否已有提示词模板
      if (!tool.prompt_template || tool.prompt_template.trim() === '') {
        console.log('📝 添加提示词模板...');
        tool.prompt_template = WHITE_BACKGROUND_PROMPT;
        tool.negative_prompt = WHITE_BACKGROUND_NEGATIVE_PROMPT;
        await tool.save();
        console.log('✅ 已为 white-background 工具添加提示词模板');
      } else {
        console.log('ℹ️  white-background 工具已有提示词模板，是否更新？');
        console.log('当前提示词:', tool.prompt_template.substring(0, 100) + '...');
        
        // 更新提示词模板
        tool.prompt_template = WHITE_BACKGROUND_PROMPT;
        tool.negative_prompt = WHITE_BACKGROUND_NEGATIVE_PROMPT;
        await tool.save();
        console.log('✅ 已更新 white-background 工具的提示词模板');
      }
    }

    // 验证更新
    const updatedTool = await AITool.findOne({ identifier: 'white-background' });
    console.log('\n📋 验证结果:');
    console.log('工具名称:', updatedTool.name);
    console.log('工具标识符:', updatedTool.identifier);
    console.log('提示词模板长度:', updatedTool.prompt_template?.length || 0);
    console.log('负向提示词长度:', updatedTool.negative_prompt?.length || 0);
    console.log('提示词模板前100字符:', updatedTool.prompt_template?.substring(0, 100) || '无');

    await mongoose.disconnect();
    console.log('\n✅ 完成！');
    process.exit(0);
  } catch (error) {
    console.error('❌ 错误:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
}

// 运行脚本
addWhiteBackgroundPrompt();

