const mongoose = require('mongoose');
require('../models/AiTool');
const AITool = mongoose.model('AITool');

const newTools = [
  {
    identifier: 'white-background',
    name: '白底图生成',
    description: '智能去除背景，生成纯白底商品图',
    type: 'image_editing',
    category: '图像处理',
    credit_cost: 10,
    enabled: true,
    workflow: {}
  },
  {
    identifier: 'model-pose-change',
    name: '模特换姿',
    description: '根据参考姿势图，让模特摆出指定姿势',
    type: 'image_to_image',
    category: '图像处理',
    credit_cost: 15,
    enabled: true,
    workflow: {}
  },
  {
    identifier: 'model-tryon',
    name: '模特试衣',
    description: '让模特穿上指定的服装',
    type: 'image_to_image',
    category: '图像处理',
    credit_cost: 20,
    enabled: true,
    workflow: {}
  },
  {
    identifier: 'fashion-design',
    name: '服装设计',
    description: '根据参考图和描述生成创意服装设计',
    type: 'image_to_image',
    category: '创意生成',
    credit_cost: 25,
    enabled: true,
    workflow: {}
  },
  {
    identifier: 'comic-illustration',
    name: '漫画插画',
    description: '根据文本描述生成漫画风格插画',
    type: 'text_to_image',
    category: '创意生成',
    credit_cost: 18,
    enabled: true,
    workflow: {}
  }
];

async function main() {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/naodong-ai');
    console.log('✅ 连接MongoDB成功');
    
    for (const tool of newTools) {
      const existing = await AITool.findOne({ identifier: tool.identifier });
      if (!existing) {
        await AITool.create(tool);
        console.log('✅ 创建工具:', tool.identifier, '-', tool.name);
      } else {
        console.log('⚠️  工具已存在:', tool.identifier, '-', tool.name);
      }
    }
    
    console.log('✅ 所有工具处理完成');
    await mongoose.connection.close();
    process.exit(0);
  } catch (err) {
    console.error('❌ 错误:', err);
    process.exit(1);
  }
}

main();

