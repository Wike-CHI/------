const mongoose = require('mongoose');
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
// 连接数据库
const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('MongoDB连接成功');
  } catch (error) {
    console.error('MongoDB连接失败:', error);
    process.exit(1);
  }
};

// 新增的5个AI工具配置
const newTools = [
  {
    identifier: 'white-background',
    name: '白底图生成',
    description: '智能去除背景，生成纯白底商品图',
    type: 'image_editing',
    category: '图像处理',
    credit_cost: 10,
    enabled: true,
    prompt_template: `严格按照此原图的｛类目｝进行视角转换，基于原图｛类目｝的**精确面料、纹理、图案和文字**生成其｛方向｝｛类型｝展示图，视角正向对准｛方向｝中心，纯白色无缝背景。输出画面必须满足：1. 内部空置无人 2. 无任何衣架或支撑物 3. **面料肌理、颜色和图案文字必须作为原图的连贯延伸** 4. **背景为纯白色** 5. **无任何原图中不存在的标签、商标或文字**。
(head:1.5), (human:1.5)`,
    negative_prompt: 'blurry, low quality, artifacts, distorted',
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
  {
    identifier: 'model-pose-change',
    name: '模特换姿',
    description: '根据参考姿势图改变模特姿态',
    type: 'image_to_image',
    category: '图像处理',
    credit_cost: 15,
    enabled: true,
    prompt_template: `基于提供的图片，保留原图中模特的： **面部特征，发型，妆容，服装，必须精确复刻原图，完全一致**
把姿势替换为：{prompt}
**除了姿势，不允许对上述提及的任何原始图片细节（特别是面部特征、发型、妆容、服装）进行任何改变或调整。** **不露出牙齿**`,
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
  {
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
        helper_text: '支持单件或多件服装上身，自动适配模特身形'
      },
      max_file_size: '10MB',
      supported_formats: ['jpg', 'jpeg', 'png'],
      batch_processing: true,
      max_batch_size: 2
    }
  },
  {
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
  {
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
  }
];

// 添加工具到数据库
const addTools = async () => {
  try {
    const AITool = require('../models/AiTool');
    
    console.log('开始添加新的AI工具...\n');
    
    for (const toolData of newTools) {
      // 检查工具是否已存在
      const existingTool = await AITool.findOne({ identifier: toolData.identifier });
      
      if (existingTool) {
        console.log(`✓ 工具 "${toolData.name}" (${toolData.identifier}) 已存在，跳过`);
        // 更新现有工具
        existingTool.set(toolData);
        await existingTool.save();
        console.log(`✓ 成功更新工具: ${toolData.name} (${toolData.identifier})`);
        continue;
      } 
      
      // 创建新工具
      const tool = new AITool(toolData);
      await tool.save();
      
      console.log(`✓ 成功添加工具: ${toolData.name} (${toolData.identifier})`);
      console.log(`  - 类型: ${toolData.type}`);
      console.log(`  - 分类: ${toolData.category}`);
      console.log(`  - 积分消耗: ${toolData.credit_cost}`);
      console.log('');
    }
    
    console.log('所有工具添加完成！');
    
    // 显示统计
    const totalTools = await AITool.countDocuments();
    const enabledTools = await AITool.countDocuments({ enabled: true });
    console.log(`\n当前系统工具统计:`);
    console.log(`  总工具数: ${totalTools}`);
    console.log(`  启用工具数: ${enabledTools}`);
    
  } catch (error) {
    console.error('添加工具失败:', error);
    throw error;
  }
};

// 主函数
const main = async () => {
  try {
    await connectDB();
    await addTools();
    console.log('\n✓ 脚本执行成功！');
    process.exit(0);
  } catch (error) {
    console.error('\n✗ 脚本执行失败:', error);
    process.exit(1);
  }
};

// 执行脚本
main();

