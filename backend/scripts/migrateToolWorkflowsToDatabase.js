/**
 * 将硬编码的工具工作流配置迁移到数据库
 * 
 * 此脚本将：
 * 1. 为每个工具添加 workflow 配置到 config.workflow 字段
 * 2. 将硬编码的场景预设迁移到 Preset 集合
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const AITool = require('../models/AiTool');
const Preset = require('../models/Preset');

// 硬编码的工作流配置（从 WorkArea.jsx 迁移）
const WORKFLOW_CONFIGS = {
  'ai-model': {
    main_label: '模特主图',
    main_placeholder: '上传需要换脸的模特照片',
    reference_label: '人物参考图',
    reference_placeholder: '上传人物面部参考图',
    require_reference: true,
    requires_prompt: false,
    helper_text: '系统将自动应用专业模特换脸提示词，无需填写额外描述。',
    show_color_picker: false,
    show_scene_picker: false
  },
  'try-on-clothes': {
    main_label: '人物模特图',
    main_placeholder: '上传需要试衣的人物照片',
    reference_label: '服装商品图',
    reference_placeholder: '上传要试穿的服装照片',
    require_reference: true,
    requires_prompt: false,
    helper_text: '系统会智能融合服装与人物，默认使用内置提示词。',
    show_color_picker: false,
    show_scene_picker: false
  },
  'glasses-tryon': {
    main_label: '人脸照片',
    main_placeholder: '上传需要试戴的脸部照片',
    reference_label: '配件照片',
    reference_placeholder: '上传眼镜或配件照片',
    require_reference: true,
    requires_prompt: false,
    helper_text: '默认使用眼镜试戴专用提示词，确保佩戴自然真实。',
    show_color_picker: false,
    show_scene_picker: false
  },
  'shoe-tryon': {
    main_label: '人物全身图',
    main_placeholder: '上传需要试鞋的模特照片',
    reference_label: '鞋靴商品图',
    reference_placeholder: '上传鞋靴商品照片',
    require_reference: true,
    requires_prompt: false,
    helper_text: '将使用默认鞋靴试穿提示词，可直接点击生成。',
    show_color_picker: false,
    show_scene_picker: false
  },
  'scene-change': {
    main_label: '商品 / 人物主图',
    main_placeholder: '上传需要替换场景的主图',
    require_reference: false,
    requires_prompt: true,
    helper_text: '可自由输入提示词，或直接选择常用电商背景。若两者都提供，将优先结合。',
    show_color_picker: false,
    show_scene_picker: true
  },
  'color-change': {
    main_label: '商品 / 人物主图',
    main_placeholder: '上传需要换色的主图',
    require_reference: false,
    requires_prompt: true,
    helper_text: '选择常用商品颜色或输入自定义描述。两者皆填时，将在生成指令中结合。',
    show_color_picker: true,
    show_scene_picker: false
  }
};

// 硬编码的场景预设（从 WorkArea.jsx 迁移）
const SCENE_PRESETS = [
  {
    value: 'studio-white',
    label: '纯白背景',
    prompt: '纯白色背景，简洁干净，适合电商产品展示',
    order: 0
  },
  {
    value: 'studio-gray',
    label: '高级灰背景',
    prompt: '高级灰色背景，简约商务风格，突出产品质感',
    order: 1
  },
  {
    value: 'premium-ecommerce',
    label: '高级电商布景',
    prompt: '高级电商布景背景，纯色立体背景板和柔光灯，适合服饰拍摄',
    order: 2
  }
];

async function migrateWorkflows() {
  console.log('🔄 开始迁移工具工作流配置...\n');
  
  let updated = 0;
  let skipped = 0;
  
  for (const [identifier, workflowConfig] of Object.entries(WORKFLOW_CONFIGS)) {
    try {
      const tool = await AITool.findOne({ identifier });
      
      if (!tool) {
        console.log(`⚠️  工具 ${identifier} 不存在，跳过`);
        skipped++;
        continue;
      }
      
      // 检查是否已有 workflow 配置
      if (tool.config?.workflow && Object.keys(tool.config.workflow).length > 0) {
        console.log(`ℹ️  工具 ${identifier} 已有 workflow 配置，跳过`);
        skipped++;
        continue;
      }
      
      // 更新 workflow 配置
      if (!tool.config) {
        tool.config = {};
      }
      tool.config.workflow = workflowConfig;
      await tool.save();
      
      console.log(`✅ 工具 ${identifier} 工作流配置已更新`);
      updated++;
    } catch (error) {
      console.error(`❌ 更新工具 ${identifier} 失败:`, error.message);
    }
  }
  
  console.log(`\n📊 工作流配置迁移完成：更新 ${updated} 个，跳过 ${skipped} 个\n`);
}

async function migratePresets() {
  console.log('🔄 开始迁移预设数据...\n');
  
  // 迁移场景预设
  console.log('📦 迁移场景预设...');
  let sceneCreated = 0;
  let sceneSkipped = 0;
  
  for (const preset of SCENE_PRESETS) {
    try {
      const existing = await Preset.findOne({
        tool_identifier: 'scene-change',
        type: 'scene',
        value: preset.value
      });
      
      if (existing) {
        console.log(`  ℹ️  场景预设 ${preset.value} 已存在，跳过`);
        sceneSkipped++;
        continue;
      }
      
      await Preset.create({
        tool_identifier: 'scene-change',
        type: 'scene',
        value: preset.value,
        label: preset.label,
        prompt: preset.prompt,
        order: preset.order,
        enabled: true,
        metadata: preset.metadata || {}
      });
      
      console.log(`  ✅ 场景预设 ${preset.label} 已创建`);
      sceneCreated++;
    } catch (error) {
      console.error(`  ❌ 创建场景预设 ${preset.value} 失败:`, error.message);
    }
  }
  
  console.log(`\n📊 预设迁移完成：`);
  console.log(`  场景预设：创建 ${sceneCreated} 个，跳过 ${sceneSkipped} 个\n`);
}

async function main() {
  try {
    // 连接数据库
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/naodongai';
    await mongoose.connect(mongoUri);
    console.log('✅ 数据库连接成功\n');
    
    // 迁移工作流配置
    await migrateWorkflows();
    
    // 迁移预设数据
    await migratePresets();
    
    console.log('✅ 所有迁移完成！');
    
    process.exit(0);
  } catch (error) {
    console.error('❌ 迁移失败:', error);
    process.exit(1);
  }
}

// 运行迁移
if (require.main === module) {
  main();
}

module.exports = { migrateWorkflows, migratePresets };

