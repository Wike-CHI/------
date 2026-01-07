/**
 * AI工具配置同步脚本
 * 
 * 功能：将11个AI工具的完整配置写入MongoDB数据库
 * 用途：统一配置管理，消除硬编码
 * 
 * 执行方式：node backend/scripts/syncAIToolsConfig.js
 * 
 * 审查人：叶维哲
 */

const mongoose = require('mongoose');
const path = require('path');
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });

const AITool = require('../models/AiTool');

// 11个AI工具的完整配置（从aiHubMixService.js迁移）
const AI_TOOLS_CONFIG = [
  {
    identifier: 'comic-illustration',
    name: '漫画插画',
    description: 'AI生成漫画风格插画',
    type: 'text_to_image',
    category: '创意生成',
    credit_cost: 18,
    enabled: true,
    tags: ['comic', 'illustration', 'art'],
    config: {
      instruction: "Create a comic-style illustration based on this description: {prompt}. Use professional comic art techniques with clean linework, dynamic composition, and vibrant colors. The illustration should be suitable for publication with high artistic quality.",
      max_resolution: '2560x1440',
      max_prompt_length: 500,
      supported_formats: ['image/png', 'image/jpeg', 'image/webp'],
      workflow: {
        no_main_image: true,           // 不需要主图上传
        require_reference: false,
        requires_prompt: true,          // 需要文本提示词
        max_images: 0,                  // 纯文本生成
        show_color_picker: false,
        show_scene_picker: false,
        main_label: null,
        main_placeholder: null,
        reference_label: null,
        reference_placeholder: null,
        helper_text: '输入漫画插画的描述，AI将生成专业的漫画风格插画作品'
      }
    }
  },
  {
    identifier: 'fashion-design',
    name: '服装设计',
    description: 'AI智能服装设计生成',
    type: 'image_to_image',
    category: '创意生成',
    credit_cost: 25,
    enabled: true,
    tags: ['fashion', 'design', 'clothing'],
    config: {
      instruction: "Generate a creative fashion design based on the provided image reference. Create {prompt}. The design should be innovative, stylish, and professional with attention to fabric details, color harmony, and fashion trends. Output a high-quality fashion illustration or design rendering.",
      max_resolution: '2560x1440',
      max_prompt_length: 500,
      supported_formats: ['image/png', 'image/jpeg', 'image/webp'],
      workflow: {
        no_main_image: false,
        require_reference: false,
        requires_prompt: true,          // 需要文本提示词
        max_images: 1,                  // 单图+文本
        show_color_picker: false,
        show_scene_picker: false,
        main_label: '参考图片',
        main_placeholder: '上传服装设计参考图（可选）',
        reference_label: null,
        reference_placeholder: null,
        helper_text: '上传参考图或直接描述设计需求，AI将生成创意服装设计'
      }
    }
  },
  {
    identifier: 'model-tryon',
    name: '模特试衣',
    description: '模特智能试穿服装，支持单件或多件上身',
    type: 'image_to_image',
    category: '创意生成',
    credit_cost: 20,
    enabled: true,
    tags: ['model', 'try-on', 'fashion'],
    config: {
      instruction: "Dress the model in the first image with the clothing from the second image. The clothing should fit the model perfectly with natural wrinkles, folds, and realistic fabric physics. Keep the model's face, pose, and body proportions exactly the same. Only change the clothing to match the style from the second image. Ensure realistic lighting, shadows, and natural appearance. {prompt}",
      max_resolution: '2560x1440',
      max_prompt_length: 500,
      supported_formats: ['image/png', 'image/jpeg', 'image/webp'],
      workflow: {
        no_main_image: false,
        require_reference: true,
        requires_prompt: false,
        max_images: 3,                  // 支持2-3张图片（模特+上装+下装可选）
        show_color_picker: false,
        show_scene_picker: false,
        main_label: '模特图片',
        main_placeholder: '上传模特图片',
        reference_label: '服装图片',
        reference_placeholder: '上传服装图片（支持上装+下装）',
        helper_text: '支持单件试穿（模特+服装）或多件试穿（模特+上装+下装）'
      }
    }
  },
  {
    identifier: 'model-pose-change',
    name: '模特换姿',
    description: '根据参考姿势图改变模特姿态',
    type: 'image_to_image',
    category: '创意生成',
    credit_cost: 15,
    enabled: true,
    tags: ['model', 'pose', 'body'],
    config: {
      instruction: "Change the pose of the person in the first image to match the pose shown in the second image (reference pose). Keep the person's identity, clothing, and appearance exactly the same. Only modify their body pose, posture, and position to replicate the reference pose. Ensure natural body proportions, realistic anatomy, smooth transitions, and proper lighting. The pose change should look natural and professional.",
      max_resolution: '2560x1440',
      max_prompt_length: 500,
      supported_formats: ['image/png', 'image/jpeg', 'image/webp'],
      workflow: {
        no_main_image: false,
        require_reference: true,
        requires_prompt: false,
        max_images: 2,
        show_color_picker: false,
        show_scene_picker: false,
        main_label: '模特图片',
        main_placeholder: '上传需要换姿势的模特图片',
        reference_label: '姿势参考图',
        reference_placeholder: '上传目标姿势参考图',
        helper_text: '上传模特图和目标姿势参考图，AI将改变模特姿态'
      }
    }
  },
  {
    identifier: 'white-background',
    name: '白底图生成',
    description: '智能去除背景，生成纯白底商品图',
    type: 'image_editing',
    category: '图像处理',
    credit_cost: 10,
    enabled: true,
    tags: ['background', 'remove', 'ecommerce'],
    config: {
      instruction: "Remove the background and place the subject on a pure white background (#FFFFFF). Preserve the original subject, edges, and details. Keep natural lighting and shadows subtle and realistic. No artifacts, halo, or color cast. Output a clean e-commerce-ready image. {prompt}",
      max_resolution: '2560x1440',
      max_prompt_length: 500,
      supported_formats: ['image/png', 'image/jpeg', 'image/webp'],
      workflow: {
        no_main_image: false,
        require_reference: false,
        requires_prompt: false,
        max_images: 1,
        show_color_picker: false,
        show_scene_picker: false,
        main_label: '商品图片',
        main_placeholder: '上传需要生成白底图的商品图片',
        reference_label: null,
        reference_placeholder: null,
        helper_text: '上传商品图片，AI将自动去除背景并生成纯白底图'
      }
    }
  },
  {
    identifier: 'color-change',
    name: '商品换色',
    description: '保持材质不变的商品快速换色',
    type: 'image_editing',
    category: '图像处理',
    credit_cost: 8,
    enabled: true,
    tags: ['color', 'product', 'recolor'],
    config: {
      instruction: "Change the product color to: {prompt}. Maintain all other details, textures, and lighting. Only modify the color.",
      max_resolution: '2560x1440',
      max_prompt_length: 500,
      supported_formats: ['image/png', 'image/jpeg', 'image/webp'],
      workflow: {
        no_main_image: false,
        require_reference: false,
        requires_prompt: false,
        max_images: 1,
        show_color_picker: true,        // 显示颜色选择器
        show_scene_picker: false,
        main_label: '商品图片',
        main_placeholder: '上传需要换色的商品图片',
        reference_label: null,
        reference_placeholder: null,
        helper_text: '上传商品图片并选择目标颜色，AI将保持材质不变进行换色'
      }
    }
  },
  {
    identifier: 'scene-change',
    name: '场景更换',
    description: '替换背景场景以匹配商品氛围',
    type: 'image_editing',
    category: '图像处理',
    credit_cost: 10,
    enabled: true,
    tags: ['scene', 'background', 'environment'],
    config: {
      instruction: "Change the background scene to: {prompt}. Keep the main subject unchanged, only modify the background environment. Make it look natural and realistic with proper lighting and perspective.",
      max_resolution: '2560x1440',
      max_prompt_length: 500,
      supported_formats: ['image/png', 'image/jpeg', 'image/webp'],
      workflow: {
        no_main_image: false,
        require_reference: false,
        requires_prompt: false,
        max_images: 1,
        show_color_picker: false,
        show_scene_picker: true,        // 显示场景选择器
        main_label: '商品图片',
        main_placeholder: '上传需要更换场景的商品图片',
        reference_label: null,
        reference_placeholder: null,
        helper_text: '上传商品图片并选择目标场景，AI将更换背景环境'
      }
    }
  },
  {
    identifier: 'try-on-clothes',
    name: '同版型试衣',
    description: '保持版型一致的试穿效果展示',
    type: 'image_to_image',
    category: '创意生成',
    credit_cost: 12,
    enabled: true,
    tags: ['try-on', 'fashion', 'fit'],
    config: {
      instruction: "Replace the clothing on the person in the first image with the clothing from the second image. Keep the person's pose, body shape, and face exactly the same. Only change the clothes to match the style, fit, and appearance from the second image. Ensure realistic lighting, shadows, and natural wrinkles/folds in the fabric.",
      max_resolution: '2560x1440',
      max_prompt_length: 500,
      supported_formats: ['image/png', 'image/jpeg', 'image/webp'],
      workflow: {
        no_main_image: false,
        require_reference: true,
        requires_prompt: false,
        max_images: 2,
        show_color_picker: false,
        show_scene_picker: false,
        main_label: '模特图片',
        main_placeholder: '上传模特图片',
        reference_label: '服装图片',
        reference_placeholder: '上传服装图片',
        helper_text: '上传模特图和服装图，AI将保持版型一致进行试穿'
      }
    }
  },
  {
    identifier: 'glasses-tryon',
    name: '配件试戴',
    description: '眼镜、配件试戴效果图生成',
    type: 'image_to_image',
    category: '创意生成',
    credit_cost: 10,
    enabled: true,
    tags: ['accessory', 'glasses', 'face'],
    config: {
      instruction: "Take the glasses (or other accessory) from the second image and place them onto the face in the first image. The glasses must fit perfectly on the person's face - adjust the size, angle, rotation, and position to match the face's perspective and proportions exactly. Ensure the glasses appear natural with proper shadows, reflections, and lighting. The glasses should look like they are actually being worn by the person, not just overlaid. Pay extremely close attention to: 1) Correct size relative to face, 2) Proper angle matching face orientation, 3) Natural positioning on nose and ears, 4) Realistic shadows and reflections, 5) Integration with existing lighting.",
      max_resolution: '2560x1440',
      max_prompt_length: 500,
      supported_formats: ['image/png', 'image/jpeg', 'image/webp'],
      workflow: {
        no_main_image: false,
        require_reference: true,
        requires_prompt: false,
        max_images: 2,
        show_color_picker: false,
        show_scene_picker: false,
        main_label: '人脸图片',
        main_placeholder: '上传人脸图片',
        reference_label: '配件图片',
        reference_placeholder: '上传眼镜或配件图片',
        helper_text: '上传人脸图和配件图，AI将生成自然的试戴效果'
      }
    }
  },
  {
    identifier: 'shoe-tryon',
    name: '鞋靴试穿',
    description: '鞋靴电商穿着效果图生成',
    type: 'image_to_image',
    category: '创意生成',
    credit_cost: 11,
    enabled: true,
    tags: ['shoes', 'footwear', 'try-on'],
    config: {
      instruction: "Replace the footwear on the person in the first image with the shoes from the second image. The shoes must fit perfectly on the person's feet - adjust the size, angle, perspective, and position to match the person's stance, foot angle, and body proportions exactly. Keep the person's pose, body, and everything else exactly the same, only change the shoes. Ensure the shoes appear natural with proper shadows, reflections, ground contact, and lighting that matches the scene. The shoes should look like they are actually being worn by the person with realistic fit and positioning. Pay extremely close attention to: 1) Correct size and scale relative to the person, 2) Proper angle matching foot orientation and perspective, 3) Natural positioning on the ground with realistic contact, 4) Realistic shadows under and around the shoes, 5) Integration with existing lighting and scene, 6) Maintaining the exact pose and stance of the person.",
      max_resolution: '2560x1440',
      max_prompt_length: 500,
      supported_formats: ['image/png', 'image/jpeg', 'image/webp'],
      workflow: {
        no_main_image: false,
        require_reference: true,
        requires_prompt: false,
        max_images: 2,
        show_color_picker: false,
        show_scene_picker: false,
        main_label: '模特图片',
        main_placeholder: '上传模特全身图片',
        reference_label: '鞋靴图片',
        reference_placeholder: '上传鞋靴图片',
        helper_text: '上传模特全身图和鞋靴图，AI将生成自然的试穿效果'
      }
    }
  },
  {
    identifier: 'ai-model',
    name: 'AI模特生成',
    description: '上传服饰图片，生成专业模特穿着效果图',
    type: 'image_to_image',
    category: '创意生成',
    credit_cost: 15,
    enabled: true,
    tags: ['model', 'fashion', 'studio'],
    config: {
      instruction: "Seamlessly replace the face in the first image with the face from the second image. Maintain the original lighting, angle, and style. Make it look natural and professional.",
      max_resolution: '2560x1440',
      max_prompt_length: 500,
      supported_formats: ['image/png', 'image/jpeg', 'image/webp'],
      workflow: {
        no_main_image: false,
        require_reference: true,
        requires_prompt: false,
        max_images: 2,
        show_color_picker: false,
        show_scene_picker: false,
        main_label: '服饰图片',
        main_placeholder: '上传服饰商品图',
        reference_label: '模特参考图',
        reference_placeholder: '上传模特参考图（可选）',
        helper_text: '上传服饰图片，AI将生成专业模特穿着效果'
      }
    }
  }
];

/**
 * 连接MongoDB数据库
 */
async function connectDB() {
  try {
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/naodongai';
    await mongoose.connect(mongoUri, {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });
    console.log('✅ MongoDB连接成功');
  } catch (error) {
    console.error('❌ MongoDB连接失败:', error);
    process.exit(1);
  }
}

/**
 * 删除旧的white-bg工具（已被white-background替代）
 */
async function removeDeprecatedTools() {
  try {
    const result = await AITool.deleteOne({ identifier: 'white-bg' });
    if (result.deletedCount > 0) {
      console.log('🗑️  已删除废弃的工具: white-bg');
    }
  } catch (error) {
    console.error('⚠️  删除废弃工具失败:', error.message);
  }
}

/**
 * 同步单个AI工具配置到数据库
 */
async function syncToolConfig(toolConfig) {
  try {
    const result = await AITool.findOneAndUpdate(
      { identifier: toolConfig.identifier },
      { $set: toolConfig },
      { 
        upsert: true, 
        new: true,
        runValidators: true
      }
    );
    
    console.log(`✅ 同步成功: ${toolConfig.name} (${toolConfig.identifier}) - ${toolConfig.credit_cost}积分`);
    return result;
  } catch (error) {
    console.error(`❌ 同步失败: ${toolConfig.name}`, error.message);
    throw error;
  }
}

/**
 * 同步所有AI工具配置
 */
async function syncAllTools() {
  console.log('\n📦 开始同步AI工具配置...\n');
  
  let successCount = 0;
  let failCount = 0;
  
  for (const toolConfig of AI_TOOLS_CONFIG) {
    try {
      await syncToolConfig(toolConfig);
      successCount++;
    } catch (error) {
      failCount++;
    }
  }
  
  console.log('\n📊 同步完成统计:');
  console.log(`   ✅ 成功: ${successCount}个工具`);
  console.log(`   ❌ 失败: ${failCount}个工具`);
  console.log(`   📝 总计: ${AI_TOOLS_CONFIG.length}个工具\n`);
}

/**
 * 验证数据库中的工具配置
 */
async function verifyToolsConfig() {
  console.log('🔍 验证数据库配置...\n');
  
  const tools = await AITool.find({}).sort({ identifier: 1 });
  
  console.log(`数据库中共有 ${tools.length} 个AI工具:\n`);
  
  tools.forEach((tool, index) => {
    const hasInstruction = tool.config?.instruction ? '✓' : '✗';
    const hasWorkflow = tool.config?.workflow ? '✓' : '✗';
    const enabled = tool.enabled ? '✓' : '✗';
    
    console.log(`${index + 1}. ${tool.name} (${tool.identifier})`);
    console.log(`   积分: ${tool.credit_cost} | 启用: ${enabled} | 指令: ${hasInstruction} | 工作流: ${hasWorkflow}`);
    
    if (tool.config?.workflow) {
      const wf = tool.config.workflow;
      console.log(`   工作流: 主图=${!wf.no_main_image} 参考图=${wf.require_reference} 提示词=${wf.requires_prompt} 最大图片=${wf.max_images || 2}`);
    }
    console.log('');
  });
  
  // 验证是否有white-bg（应该被删除）
  const whiteBg = await AITool.findOne({ identifier: 'white-bg' });
  if (whiteBg) {
    console.warn('⚠️  警告: white-bg 工具仍然存在，应该已被删除');
  } else {
    console.log('✅ 确认: white-bg 工具已成功删除');
  }
  
  // 验证是否恰好有11个工具
  if (tools.length === 11) {
    console.log('✅ 验证通过: 数据库中有且仅有11个AI工具\n');
  } else {
    console.warn(`⚠️  警告: 数据库中有${tools.length}个工具，应该是11个\n`);
  }
}

/**
 * 主函数
 */
async function main() {
  try {
    console.log('🚀 AI工具配置同步脚本');
    console.log('========================================\n');
    
    // 1. 连接数据库
    await connectDB();
    
    // 2. 删除废弃工具
    await removeDeprecatedTools();
    
    // 3. 同步所有工具配置
    await syncAllTools();
    
    // 4. 验证配置
    await verifyToolsConfig();
    
    console.log('========================================');
    console.log('✅ 所有操作完成\n');
    
    process.exit(0);
  } catch (error) {
    console.error('\n❌ 执行失败:', error);
    process.exit(1);
  }
}

// 执行脚本
if (require.main === module) {
  main();
}

module.exports = { AI_TOOLS_CONFIG, syncToolConfig, syncAllTools };

