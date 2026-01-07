/**
 * 数据库工具清理脚本
 * 
 * 功能：统一数据库工具列表，只保留前端实际使用的6个工具
 * 审查人：叶维哲
 * 创建日期：2024-01-15
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const AITool = require('../models/AiTool');

// 前端实际使用的6个工具
const VALID_TOOLS = [
  {
    identifier: 'ai-model',
    name: 'AI模特生成',
    description: '上传模特图和人物图，自动完成专业换脸',
    type: 'image_editing',
    category: '图像处理',
    credit_cost: 15,
    enabled: true,
    prompt_template: '高清商业摄影模特换脸，面部融合自然，肤质真实，高级灯光，真实穿搭拍摄',
    negative_prompt: '低质量，模糊，变形，不自然',
    config: {
      max_resolution: '2048x2048',
      supported_formats: ['jpg', 'png', 'webp'],
      max_file_size: '10MB',
      requires_reference: true
    }
  },
  {
    identifier: 'try-on-clothes',
    name: '同版型试衣',
    description: '人物图与服装图融合，生成专业试衣效果',
    type: 'image_editing',
    category: '图像处理',
    credit_cost: 12,
    enabled: true,
    prompt_template: '同版型服装自动试穿，服装贴合人物身形，面料纹理清晰，灯光均匀，商业摄影风格',
    negative_prompt: '穿着不合身，面料失真，光线不均',
    config: {
      max_resolution: '2048x2048',
      supported_formats: ['jpg', 'png', 'webp'],
      max_file_size: '10MB',
      requires_reference: true
    }
  },
  {
    identifier: 'glasses-tryon',
    name: '配件试戴',
    description: '人脸图与眼镜图结合，智能生成试戴效果',
    type: 'image_editing',
    category: '图像处理',
    credit_cost: 10,
    enabled: true,
    prompt_template: '眼镜佩戴自然贴合鼻梁耳朵，面部光影匹配，写实风格，高清细节',
    negative_prompt: '眼镜歪斜，遮挡面部，尺寸不合适',
    config: {
      max_resolution: '2048x2048',
      supported_formats: ['jpg', 'png', 'webp'],
      max_file_size: '10MB',
      requires_reference: true
    }
  },
  {
    identifier: 'shoe-tryon',
    name: '鞋靴试穿',
    description: '人物图与鞋靴图互换脚部穿搭效果',
    type: 'image_editing',
    category: '图像处理',
    credit_cost: 11,
    enabled: true,
    prompt_template: '鞋靴穿戴贴合脚型，阴影自然，地面接触真实，高级卖场灯光氛围',
    negative_prompt: '鞋子变形，尺寸不协调，阴影失真',
    config: {
      max_resolution: '2048x2048',
      supported_formats: ['jpg', 'png', 'webp'],
      max_file_size: '10MB',
      requires_reference: true
    }
  },
  {
    identifier: 'scene-change',
    name: '场景更换',
    description: '商品/人物主图快速替换电商常用场景',
    type: 'image_generation',
    category: '创意生成',
    credit_cost: 10,
    enabled: true,
    prompt_template: '将主体置于目标场景，保持商业光影、高清写实风格',
    negative_prompt: '背景突兀，光线不协调，透视失真',
    config: {
      max_resolution: '2048x2048',
      supported_formats: ['jpg', 'png', 'webp'],
      max_file_size: '10MB',
      requires_reference: false,
      requires_prompt: true
    }
  },
  {
    identifier: 'color-change',
    name: '商品换色',
    description: '商品主图批量生成电商常用颜色方案',
    type: 'image_editing',
    category: '图像处理',
    credit_cost: 8,
    enabled: true,
    prompt_template: '保留原有材质质感与高光细节，准确转换目标颜色',
    negative_prompt: '颜色不均匀，材质失真，细节丢失',
    config: {
      max_resolution: '2048x2048',
      supported_formats: ['jpg', 'png', 'webp'],
      max_file_size: '10MB',
      requires_reference: false,
      requires_prompt: true
    }
  }
];

async function cleanupTools() {
  try {
    console.log('🔧 开始清理数据库工具...');
    
    // 环境变量已在文件顶部加载
    
    // 连接数据库 - 使用环境变量或默认值naodongAI
    const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/naodongAI';
    console.log('🔗 连接数据库:', MONGODB_URI.replace(/\/\/.*:.*@/, '//***:***@'));
    
    await mongoose.connect(MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });
    console.log('✅ 数据库连接成功');

    // 1. 查询现有工具
    const existingTools = await AITool.find({});
    console.log(`📊 数据库现有工具数量: ${existingTools.length}`);
    existingTools.forEach(tool => {
      console.log(`   - ${tool.identifier}: ${tool.name}`);
    });

    // 2. 找出需要保留的工具identifier
    const validIdentifiers = VALID_TOOLS.map(t => t.identifier);
    console.log(`\n✅ 需要保留的工具 (${validIdentifiers.length}个):`);
    validIdentifiers.forEach(id => console.log(`   - ${id}`));

    // 3. 找出需要删除的工具
    const toolsToDelete = existingTools.filter(
      tool => !validIdentifiers.includes(tool.identifier)
    );
    
    if (toolsToDelete.length > 0) {
      console.log(`\n🗑️  需要删除的工具 (${toolsToDelete.length}个):`);
      toolsToDelete.forEach(tool => {
        console.log(`   - ${tool.identifier}: ${tool.name}`);
      });

      // 删除多余工具
      const deleteResult = await AITool.deleteMany({
        identifier: { $nin: validIdentifiers }
      });
      console.log(`✅ 成功删除 ${deleteResult.deletedCount} 个多余工具`);
    } else {
      console.log('\n✅ 没有需要删除的工具');
    }

    // 4. 更新或创建有效工具
    console.log('\n🔄 更新/创建有效工具...');
    for (const toolData of VALID_TOOLS) {
      const existingTool = await AITool.findOne({ identifier: toolData.identifier });
      
      if (existingTool) {
        // 更新现有工具
        await AITool.findByIdAndUpdate(
          existingTool._id,
          { $set: toolData },
          { new: true, runValidators: true }
        );
        console.log(`   ✅ 更新: ${toolData.identifier}`);
      } else {
        // 创建新工具
        await AITool.create(toolData);
        console.log(`   ✅ 创建: ${toolData.identifier}`);
      }
    }

    // 5. 验证最终结果
    const finalTools = await AITool.find({});
    console.log(`\n✅ 清理完成！最终工具数量: ${finalTools.length}`);
    console.log('\n📋 最终工具列表:');
    finalTools.forEach((tool, index) => {
      console.log(`   ${index + 1}. ${tool.identifier} - ${tool.name} (${tool.credit_cost}积分)`);
    });

    console.log('\n🎉 数据库工具清理成功！');
    process.exit(0);
  } catch (error) {
    console.error('❌ 清理失败:', error);
    process.exit(1);
  }
}

// 运行清理
if (require.main === module) {
  cleanupTools();
}

module.exports = { cleanupTools, VALID_TOOLS };

