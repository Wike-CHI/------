/**
 * 数据迁移脚本：将 TOOL_CATALOG 硬编码配置导入 MongoDB
 * 
 * 执行方式：node backend/scripts/migrateToolCatalogToMongoDB.js
 * 
 * 原则：KISS (Keep It Simple, Stupid)
 * - 只迁移当前需要的配置
 * - 保留原有数据，只更新缺失字段
 * - 不删除任何工具
 * 
 * @author 叶维哲
 * @date 2025-11-15
 */

const mongoose = require('mongoose');
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const AITool = require('../models/AiTool');

// TOOL_CATALOG 硬编码配置（需要迁移到MongoDB）
const TOOL_CATALOG = {
  'ai-model': {
    name: 'AI模特生成',
    description: '上传服饰图片，生成专业模特穿着效果图',
    type: 'image_generation',
    category: '创意生成',
    creditCost: 15,
    tags: ['model', 'fashion', 'studio'],
    defaultOptions: {
      product_description: '时尚服饰展示',
      product_type: '服装',
      style: '时尚'
    },
    promptTemplate: '专业商业摄影，高清模特展示，{product_description}，工作室灯光，真实肤质，时尚氛围，商业级质量',
    negativePrompt: '低质量，模糊，变形，失真，卡通，不真实'
  },
  'clothing-recolor': {
    name: '服装换色',
    description: '智能更换服装颜色，保持材质纹理',
    type: 'image_editing',
    category: '内容编辑',
    creditCost: 10,
    tags: ['clothing', 'recolor', 'edit'],
    defaultOptions: {
      target_color: '白色',
      preserve_texture: true
    },
    promptTemplate: '更换服装颜色为{target_color}，保持原有纹理和光影效果，高清细节，自然过渡',
    negativePrompt: '颜色不自然，纹理丢失，边界模糊'
  },
  'background-change': {
    name: '背景更换',
    description: '替换图片背景，适应多种场景',
    type: 'image_editing',
    category: '图像处理',
    creditCost: 12,
    tags: ['background', 'scene', 'composite'],
    defaultOptions: {
      scene_description: '高级摄影棚背景，纯色背景',
      lighting: '柔和自然光'
    },
    promptTemplate: '更换背景为{scene_description}，保持主体完整，{lighting}，自然融合，高清画质',
    negativePrompt: '边缘不自然，光影不协调，低质量'
  },
  'style-transfer': {
    name: '风格迁移',
    description: '将图片转换为不同艺术风格',
    type: 'style_transfer',
    category: '风格转换',
    creditCost: 15,
    tags: ['style', 'artistic', 'transfer'],
    defaultOptions: {
      style: '油画',
      intensity: 'medium'
    },
    promptTemplate: '将图片转换为{style}风格，保持主体结构，艺术化处理，高清输出',
    negativePrompt: '失真严重，结构破坏，低质量'
  },
  'image-enhance': {
    name: '图像增强',
    description: '提升图片清晰度和质量',
    type: 'image_editing',
    category: '图像处理',
    creditCost: 8,
    tags: ['enhance', 'quality', 'upscale'],
    defaultOptions: {
      enhancement_level: 'high',
      denoise: true
    },
    promptTemplate: '提升图像清晰度和质量，保持原有细节，降噪处理，专业级输出',
    negativePrompt: '过度锐化，噪点增加，失真'
  },
  'product-showcase': {
    name: '商品展示优化',
    description: '优化商品图片展示效果',
    type: 'image_editing',
    category: '创意生成',
    creditCost: 12,
    tags: ['product', 'showcase', 'commercial'],
    defaultOptions: {
      product_type: '商品',
      display_style: '商业展示'
    },
    promptTemplate: '商业级{product_type}展示，{display_style}，专业灯光，高清细节，吸引眼球的视觉效果',
    negativePrompt: '低质量，不专业，光线不足'
  }
};

// 连接MongoDB
async function connectDB() {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/naodong-ai', {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log('✅ MongoDB 连接成功');
  } catch (error) {
    console.error('❌ MongoDB 连接失败:', error);
    process.exit(1);
  }
}

// 迁移单个工具
async function migrateTool(identifier, config) {
  try {
    const existingTool = await AITool.findOne({ identifier });
    
    if (existingTool) {
      // 工具已存在，只更新缺失字段
      const updates = {};
      
      // 只更新空值字段
      if (!existingTool.type) updates.type = config.type;
      if (!existingTool.category) updates.category = config.category;
      if (!existingTool.tags || existingTool.tags.length === 0) updates.tags = config.tags;
      if (!existingTool.prompt_template) updates.prompt_template = config.promptTemplate;
      if (!existingTool.negative_prompt) updates.negative_prompt = config.negativePrompt;
      
      // 更新 config.default_options
      if (!existingTool.config) existingTool.config = {};
      if (!existingTool.config.default_options) {
        updates['config.default_options'] = config.defaultOptions;
      }
      
      if (Object.keys(updates).length > 0) {
        await AITool.updateOne({ identifier }, { $set: updates });
        console.log(`🔄 更新工具: ${identifier} (${config.name}) - 字段: ${Object.keys(updates).join(', ')}`);
        return { updated: true, tool: identifier };
      } else {
        console.log(`✅ 工具已完整: ${identifier} (${config.name})`);
        return { updated: false, tool: identifier, reason: 'already_complete' };
      }
    } else {
      // 工具不存在，创建新工具
      const newTool = new AITool({
        identifier,
        name: config.name,
        description: config.description,
        type: config.type,
        category: config.category,
        tags: config.tags,
        credit_cost: config.creditCost,
        prompt_template: config.promptTemplate,
        negative_prompt: config.negativePrompt,
        config: {
          default_options: config.defaultOptions
        },
        enabled: true
      });
      
      await newTool.save();
      console.log(`✨ 创建新工具: ${identifier} (${config.name})`);
      return { created: true, tool: identifier };
    }
  } catch (error) {
    console.error(`❌ 迁移失败: ${identifier}`, error);
    return { error: true, tool: identifier, message: error.message };
  }
}

// 执行迁移
async function migrate() {
  console.log('🚀 开始迁移 TOOL_CATALOG 到 MongoDB...\n');
  
  const results = {
    created: [],
    updated: [],
    skipped: [],
    errors: []
  };
  
  for (const [identifier, config] of Object.entries(TOOL_CATALOG)) {
    const result = await migrateTool(identifier, config);
    
    if (result.created) {
      results.created.push(result.tool);
    } else if (result.updated) {
      results.updated.push(result.tool);
    } else if (result.error) {
      results.errors.push({ tool: result.tool, message: result.message });
    } else {
      results.skipped.push(result.tool);
    }
  }
  
  // 输出统计
  console.log('\n📊 迁移统计：');
  console.log(`  - 新创建: ${results.created.length} 个`);
  console.log(`  - 已更新: ${results.updated.length} 个`);
  console.log(`  - 跳过: ${results.skipped.length} 个（已完整）`);
  console.log(`  - 错误: ${results.errors.length} 个`);
  
  if (results.created.length > 0) {
    console.log('\n✨ 新创建的工具:');
    results.created.forEach(tool => console.log(`  - ${tool}`));
  }
  
  if (results.updated.length > 0) {
    console.log('\n🔄 已更新的工具:');
    results.updated.forEach(tool => console.log(`  - ${tool}`));
  }
  
  if (results.errors.length > 0) {
    console.log('\n❌ 迁移失败的工具:');
    results.errors.forEach(error => console.log(`  - ${error.tool}: ${error.message}`));
  }
  
  console.log('\n✅ 迁移完成！');
}

// 主函数
async function main() {
  try {
    await connectDB();
    await migrate();
  } catch (error) {
    console.error('❌ 迁移过程出错:', error);
  } finally {
    await mongoose.disconnect();
    console.log('\n👋 MongoDB 连接已关闭');
    process.exit(0);
  }
}

// 执行
if (require.main === module) {
  main();
}

module.exports = { migrate };

