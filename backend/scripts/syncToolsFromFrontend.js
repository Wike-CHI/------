/**
 * 同步工具配置脚本 - 以前端硬编码为准
 * 
 * 功能：
 * 1. 以前端硬编码的工具列表为准，更新后端数据库
 * 2. 如果前端没有该工具，删除后端对应的工具
 * 3. 确保白底图的提示词准确匹配
 * 
 * 使用方法：
 *   node scripts/syncToolsFromFrontend.js
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const AITool = require('../models/AiTool');
const { newTools } = require('../services/new-tools');

// 前端硬编码的工具列表（从 Sidebar.tsx 获取）
const frontendTools = [
  { id: 'white-bg', name: '白底图' },
  { id: 'pose-change', name: '模特换姿' },
  { id: 'model-dress', name: '模特试衣' },
  { id: 'fashion-design', name: '服装设计' },
  { id: 'comic-art', name: '漫画插画' },
  { id: 'style-to-sketch', name: '款生线稿' },
  { id: 'fabric-tryon', name: '线稿生款' },
  { id: 'print-design', name: '印花上稿' },
  { id: 'pattern-extract', name: '印花提取' },
  { id: 'ai-video', name: 'AI视频' }
];

// 前端ID到后端identifier的映射
const frontendToBackendMapping = {
  'white-bg': 'white-background',
  'pose-change': 'model-pose-change',
  'model-dress': 'model-tryon',
  'fashion-design': 'fashion-design',
  'comic-art': 'comic-illustration',
  'style-to-sketch': 'style-to-sketch',
  'fabric-tryon': 'fabric-tryon',
  'print-design': 'print-design',
  'pattern-extract': 'pattern-extract',
  'ai-video': 'ai-video'
};

// 工具完整配置（以前端为准，包含白底图的详细提示词）
const toolConfigs = {
  'white-background': {
    identifier: 'white-background',
    name: '白底图',
    description: '智能去除背景，生成纯白底商品图',
    type: 'image_editing',
    category: '图像处理',
    credit_cost: 10,
    enabled: true,
    // 白底图的详细提示词（从 addNewAITools.js 获取）
    prompt_template: `严格按照此原图的｛类目｝进行视角转换，基于原图｛类目｝的**精确面料、纹理、图案和文字**生成其｛方向｝｛类型｝展示图，视角正向对准｛方向｝中心，纯白色无缝背景。输出画面必须满足：1. 内部空置无人 2. 无任何衣架或支撑物 3. **面料肌理、颜色和图案文字必须作为原图的连贯延伸** 4. **背景为纯白色** 5. **无任何原图中不存在的标签、商标或文字**。
(head:1.5), (human:1.5)`,
    negative_prompt: 'blurry, low quality, artifacts, distorted, people, human, mannequin, hanger, background color, shadows, text, logo, label',
    config: {
      workflow: {
        main_label: '商品图片',
        main_placeholder: '上传需要去背景的图片',
        require_reference: false,
        requires_prompt: false,
        helper_text: '自动去除背景，生成白底图'
      },
      max_file_size: '10MB',
      supported_formats: ['jpg', 'jpeg', 'png']
    }
  },
  'model-pose-change': {
    identifier: 'model-pose-change',
    name: '模特换姿',
    description: '根据参考姿势图改变模特姿态',
    type: 'image_to_image',
    category: '图像处理',
    credit_cost: 15,
    enabled: true,
    prompt_template: 'Change model pose to match reference pose, maintain model appearance and clothing, natural body movement, professional fashion photography, realistic proportions',
    negative_prompt: 'distorted limbs, unnatural pose, blurry, low quality',
    config: {
      workflow: {
        main_label: '模特图片',
        main_placeholder: '上传模特主图',
        reference_label: '姿势参考图',
        reference_placeholder: '上传参考姿势图',
        require_reference: true,
        requires_prompt: false,
        helper_text: '模特将变换为参考图的姿势'
      },
      max_file_size: '10MB',
      supported_formats: ['jpg', 'jpeg', 'png']
    }
  },
  'model-tryon': {
    identifier: 'model-tryon',
    name: '模特试衣',
    description: '模特智能试穿服装，支持单件或多件上身',
    type: 'image_to_image',
    category: '图像处理',
    credit_cost: 20,
    enabled: true,
    prompt_template: 'Virtual try-on, model wearing clothes naturally, realistic fit and draping, maintain model pose and appearance, professional fashion photography, high quality garment details',
    negative_prompt: 'distorted clothing, unrealistic fit, blurry, low quality, deformed',
    config: {
      workflow: {
        main_label: '服装图片',
        main_placeholder: '上传服装照片',
        reference_label: '上传模特图片',
        reference_placeholder: '上传模特照片进行试穿',
        require_reference: true,
        requires_prompt: false,
        helper_text: '支持单件或多件服装上身，自动适配模特身形',
        max_images: 3
      },
      max_file_size: '10MB',
      supported_formats: ['jpg', 'jpeg', 'png'],
      batch_processing: true,
      max_batch_size: 2
    }
  },
  'fashion-design': {
    identifier: 'fashion-design',
    name: '服装设计',
    description: 'AI智能服装设计生成',
    type: 'text_to_image',
    category: '创意生成',
    credit_cost: 25,
    enabled: true,
    prompt_template: 'Fashion design illustration, {style}, professional fashion sketch, detailed garment structure, fabric textures, design annotations',
    negative_prompt: 'blurry, low quality, amateur, distorted proportions',
    config: {
      workflow: {
        requires_prompt: true,
        helper_text: '描述您想要的服装设计风格和细节'
      },
      supported_styles: ['现代', '复古', '街头', '优雅', '运动', '休闲', '商务', '民族'],
      resolutions: [
        { label: '1:1 方形', value: '1024x1024', credits: 0 },
        { label: '16:9 横版', value: '1024x576', credits: 0 },
        { label: '9:16 竖版', value: '576x1024', credits: 0 }
      ],
      max_file_size: '10MB',
      supported_formats: ['jpg', 'jpeg', 'png']
    }
  },
  'comic-illustration': {
    identifier: 'comic-illustration',
    name: '漫画插画',
    description: 'AI生成漫画风格插画',
    type: 'text_to_image',
    category: '创意生成',
    credit_cost: 18,
    enabled: true,
    prompt_template: 'Comic illustration, {style}, vibrant colors, professional artwork, detailed line work, dynamic composition',
    negative_prompt: 'blurry, low quality, amateur, distorted, ugly',
    config: {
      workflow: {
        requires_prompt: true,
        helper_text: '描述您想要的漫画场景、角色和风格'
      },
      supported_styles: ['日式漫画', '美式漫画', '水彩', '水墨', '油画', '赛博朋克', '蒸汽朋克'],
      resolutions: [
        { label: '1:1 方形', value: '1024x1024', credits: 0 },
        { label: '4:3 横版', value: '1024x768', credits: 0 },
        { label: '3:4 竖版', value: '768x1024', credits: 0 }
      ],
      max_file_size: '10MB',
      supported_formats: ['jpg', 'jpeg', 'png']
    }
  },
  'style-to-sketch': {
    identifier: 'style-to-sketch',
    name: '款生线稿',
    description: '将服装款式转换为线稿',
    type: 'image_to_image',
    category: '图像处理',
    credit_cost: 12,
    enabled: true,
    prompt_template: 'Convert fashion design to line art sketch, clean lines, professional fashion illustration style',
    negative_prompt: 'blurry, low quality, incomplete lines',
    config: {
      workflow: {
        main_label: '款式图',
        main_placeholder: '上传款式图',
        require_reference: false,
        requires_prompt: false,
        helper_text: '将服装款式转换为线稿'
      },
      max_file_size: '10MB',
      supported_formats: ['jpg', 'jpeg', 'png']
    }
  },
  'fabric-tryon': {
    identifier: 'fabric-tryon',
    name: '线稿生款',
    description: '从线稿生成服装款式',
    type: 'image_to_image',
    category: '图像处理',
    credit_cost: 15,
    enabled: true,
    prompt_template: 'Generate fashion design from line art, add fabric textures and colors, professional fashion illustration',
    negative_prompt: 'blurry, low quality, distorted proportions',
    config: {
      workflow: {
        main_label: '线稿图',
        main_placeholder: '上传线稿图',
        reference_label: '面料图片',
        reference_placeholder: '上传面料图片',
        require_reference: true,
        requires_prompt: false,
        helper_text: '从线稿生成服装款式'
      },
      max_file_size: '10MB',
      supported_formats: ['jpg', 'jpeg', 'png']
    }
  },
  'print-design': {
    identifier: 'print-design',
    name: '印花上稿',
    description: '为服装添加印花设计',
    type: 'image_to_image',
    category: '图像处理',
    credit_cost: 12,
    enabled: true,
    prompt_template: 'Add print pattern to clothing, maintain garment structure, professional fashion design',
    negative_prompt: 'blurry, low quality, distorted pattern',
    config: {
      workflow: {
        main_label: '服饰图片',
        main_placeholder: '上传服饰图片',
        reference_label: '印花图案',
        reference_placeholder: '上传印花图案',
        require_reference: true,
        requires_prompt: false,
        helper_text: '为服装添加印花设计'
      },
      max_file_size: '10MB',
      supported_formats: ['jpg', 'jpeg', 'png']
    }
  },
  'pattern-extract': {
    identifier: 'pattern-extract',
    name: '印花提取',
    description: '从图片中提取印花图案',
    type: 'image_editing',
    category: '图像处理',
    credit_cost: 10,
    enabled: true,
    prompt_template: 'Extract print pattern from image, clean pattern, high quality texture',
    negative_prompt: 'blurry, low quality, incomplete pattern',
    config: {
      workflow: {
        main_label: '图片',
        main_placeholder: '上传包含印花的图片',
        require_reference: false,
        requires_prompt: false,
        helper_text: '从图片中提取印花图案'
      },
      max_file_size: '10MB',
      supported_formats: ['jpg', 'jpeg', 'png']
    }
  },
  'ai-video': {
    identifier: 'ai-video',
    name: 'AI视频',
    description: 'AI生成视频内容',
    type: 'image_generation', // 使用有效的枚举值
    category: '创意生成',
    credit_cost: 50,
    enabled: true,
    prompt_template: 'Generate high quality video content, smooth transitions, professional production',
    negative_prompt: 'blurry, low quality, choppy motion',
    config: {
      workflow: {
        requires_prompt: true,
        helper_text: '描述您想要的视频内容'
      },
      max_file_size: '100MB',
      supported_formats: ['mp4', 'mov', 'avi']
    }
  }
};

async function syncToolsFromFrontend() {
  try {
    // 连接数据库
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/naodongai');
    console.log('✅ MongoDB 连接成功');

    // 获取所有后端工具
    const allBackendTools = await AITool.find({});
    console.log(`📋 后端共有 ${allBackendTools.length} 个工具`);

    // 获取前端需要的工具identifier列表
    const frontendIdentifiers = frontendTools.map(t => frontendToBackendMapping[t.id]).filter(Boolean);
    console.log(`📋 前端需要 ${frontendIdentifiers.length} 个工具:`, frontendIdentifiers);

    let updatedCount = 0;
    let createdCount = 0;
    let deletedCount = 0;

    // 1. 更新或创建前端需要的工具
    for (const frontendTool of frontendTools) {
      const backendIdentifier = frontendToBackendMapping[frontendTool.id];
      if (!backendIdentifier) {
        console.log(`⚠️  前端工具 "${frontendTool.id}" 没有对应的后端identifier，跳过`);
        continue;
      }

      const config = toolConfigs[backendIdentifier];
      if (!config) {
        console.log(`⚠️  工具 "${backendIdentifier}" 没有配置，跳过`);
        continue;
      }

      // 查找是否已存在
      const existingTool = await AITool.findOne({ identifier: backendIdentifier });
      
      if (existingTool) {
        // 更新现有工具（如果没有api_endpoint，也设置默认值）
        const updateData = {
          name: config.name,
          description: config.description,
          type: config.type,
          category: config.category,
          credit_cost: config.credit_cost,
          prompt_template: config.prompt_template,
          negative_prompt: config.negative_prompt,
          config: config.config,
          enabled: config.enabled
        };
        
        // 如果现有工具没有api_endpoint，设置默认值
        if (!existingTool.api_endpoint || existingTool.api_endpoint.trim() === '') {
          updateData.api_endpoint = 'https://aihubmix.com/v1/chat/completions';
        }
        
        await AITool.findByIdAndUpdate(
          existingTool._id,
          { $set: updateData },
          { new: true, runValidators: true }
        );
        console.log(`✅ 已更新工具: ${config.name} (${backendIdentifier})`);
        updatedCount++;
      } else {
        // 创建新工具
        const newTool = new AITool({
          identifier: config.identifier,
          name: config.name,
          description: config.description,
          type: config.type,
          category: config.category,
          credit_cost: config.credit_cost,
          prompt_template: config.prompt_template,
          negative_prompt: config.negative_prompt,
          config: config.config,
          enabled: config.enabled,
          api_endpoint: 'https://aihubmix.com/v1/chat/completions' // 默认API端点
        });
        await newTool.save();
        console.log(`✨ 已创建工具: ${config.name} (${backendIdentifier})`);
        createdCount++;
      }
    }

    // 2. 删除前端没有的工具
    for (const backendTool of allBackendTools) {
      if (!frontendIdentifiers.includes(backendTool.identifier)) {
        await AITool.findByIdAndDelete(backendTool._id);
        console.log(`🗑️  已删除工具: ${backendTool.name} (${backendTool.identifier}) - 前端没有此功能`);
        deletedCount++;
      }
    }

    console.log('\n📊 同步总结:');
    console.log(`   ✅ 更新: ${updatedCount} 个工具`);
    console.log(`   ✨ 创建: ${createdCount} 个工具`);
    console.log(`   🗑️  删除: ${deletedCount} 个工具`);
    console.log(`   📋 总计: ${frontendIdentifiers.length} 个工具（与前端一致）`);

    // 验证：显示所有工具
    const finalTools = await AITool.find({}).sort({ created_at: -1 });
    console.log('\n📋 最终工具列表:');
    finalTools.forEach(tool => {
      console.log(`   - ${tool.name} (${tool.identifier}) - 积分: ${tool.credit_cost}, 提示词: ${tool.prompt_template ? '已配置' : '未配置'}`);
    });

  } catch (error) {
    console.error('❌ 同步工具配置失败:', error);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    console.log('✅ 数据库连接已关闭');
  }
}

syncToolsFromFrontend();

