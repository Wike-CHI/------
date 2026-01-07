/**
 * 为AI模型补充完整的参数配置脚本
 * 
 * 功能：
 * 1. 为所有已创建的AI模型补充完整的生图参数配置
 * 2. 为所有已创建的AI模型补充完整的视频参数配置
 * 3. 包含所有常见的参数类型，方便对接各种服务
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const AiModel = require('../models/AiModel');

// 连接数据库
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

// 完整的生图参数配置模板
const getDefaultImageParams = () => ({
  supported_sizes: [
    { label: '512x512', value: '512x512', credits: 1 },
    { label: '768x768', value: '768x768', credits: 1 },
    { label: '1024x1024', value: '1024x1024', credits: 1 },
    { label: '1280x720', value: '1280x720', credits: 1 },
    { label: '1920x1080', value: '1920x1080', credits: 2 },
    { label: '512x768', value: '512x768', credits: 1 },
    { label: '768x512', value: '768x512', credits: 1 }
  ],
  supported_styles: ['写实', '卡通', '水彩', '油画', '素描', '3D', '二次元', '商业摄影'],
  quality_levels: [
    { label: '标准质量', value: 'standard', credits_multiplier: 1.0 },
    { label: '高质量', value: 'high', credits_multiplier: 1.5 },
    { label: '超高质量', value: 'ultra', credits_multiplier: 2.0 }
  ],
  defaults: {
    size: '1024x1024',
    quality: 'standard',
    temperature: 0.7,
    steps: 20,
    guidance_scale: 7.5,
    seed: -1
  },
  param_mapping: [
    {
      business_param: 'prompt',
      vendor_param: 'prompt',
      default_value: '',
      required: true,
      validation: { type: 'string', min: 1, max: 2000 }
    },
    {
      business_param: 'negative_prompt',
      vendor_param: 'negative_prompt',
      default_value: '',
      required: false,
      validation: { type: 'string', max: 1000 }
    },
    {
      business_param: 'size',
      vendor_param: 'size',
      default_value: '1024x1024',
      required: false,
      validation: { 
        type: 'string',
        enum: ['512x512', '768x768', '1024x1024', '1280x720', '1920x1080', '512x768', '768x512']
      }
    },
    {
      business_param: 'width',
      vendor_param: 'width',
      default_value: 1024,
      required: false,
      validation: { type: 'number', min: 256, max: 4096 }
    },
    {
      business_param: 'height',
      vendor_param: 'height',
      default_value: 1024,
      required: false,
      validation: { type: 'number', min: 256, max: 4096 }
    },
    {
      business_param: 'temperature',
      vendor_param: 'temperature',
      default_value: 0.7,
      required: false,
      validation: { type: 'float', min: 0, max: 2 }
    },
    {
      business_param: 'steps',
      vendor_param: 'steps',
      default_value: 20,
      required: false,
      validation: { type: 'number', min: 1, max: 100 }
    },
    {
      business_param: 'guidance_scale',
      vendor_param: 'guidance_scale',
      default_value: 7.5,
      required: false,
      validation: { type: 'float', min: 1, max: 20 }
    },
    {
      business_param: 'seed',
      vendor_param: 'seed',
      default_value: -1,
      required: false,
      validation: { type: 'number', min: -1, max: 2147483647 }
    },
    {
      business_param: 'n',
      vendor_param: 'n',
      default_value: 1,
      required: false,
      validation: { type: 'number', min: 1, max: 10 }
    },
    {
      business_param: 'quality',
      vendor_param: 'quality',
      default_value: 'standard',
      required: false,
      validation: { 
        type: 'string',
        enum: ['standard', 'high', 'ultra', 'hd', 'sd']
      }
    },
    {
      business_param: 'style',
      vendor_param: 'style',
      default_value: '',
      required: false,
      validation: { type: 'string' }
    },
    {
      business_param: 'aspect_ratio',
      vendor_param: 'aspect_ratio',
      default_value: '1:1',
      required: false,
      validation: { 
        type: 'string',
        enum: ['1:1', '3:4', '4:3', '9:16', '16:9', '2:3', '3:2']
      }
    },
    {
      business_param: 'strength',
      vendor_param: 'strength',
      default_value: 0.8,
      required: false,
      validation: { type: 'float', min: 0, max: 1 }
    },
    {
      business_param: 'response_format',
      vendor_param: 'response_format',
      default_value: 'url',
      required: false,
      validation: { 
        type: 'string',
        enum: ['url', 'b64_json', 'base64']
      }
    }
  ]
});

// 完整的视频参数配置模板
const getDefaultVideoParams = () => ({
  supported_ratios: [
    { label: '9:16', value: '9:16', credits: 1 },
    { label: '16:9', value: '16:9', credits: 1 },
    { label: '1:1', value: '1:1', credits: 1 },
    { label: '4:3', value: '4:3', credits: 1 },
    { label: '3:4', value: '3:4', credits: 1 }
  ],
  supported_qualities: [
    { label: '720P', value: '720p', credits: 1 },
    { label: '1080P', value: '1080p', credits: 2 },
    { label: '4K', value: '4k', credits: 4 }
  ],
  supported_durations: [
    { label: '5秒', value: '5', credits: 1 },
    { label: '10秒', value: '10', credits: 2 },
    { label: '15秒', value: '15', credits: 3 },
    { label: '30秒', value: '30', credits: 5 }
  ],
  defaults: {
    ratio: '9:16',
    quality: '720p',
    duration: '5',
    fps: 24,
    bitrate: 2000
  },
  param_mapping: [
    {
      business_param: 'prompt',
      vendor_param: 'prompt',
      default_value: '',
      required: true,
      validation: { type: 'string', min: 1, max: 2000 }
    },
    {
      business_param: 'ratio',
      vendor_param: 'aspect_ratio',
      default_value: '9:16',
      required: false,
      validation: { 
        type: 'string',
        enum: ['9:16', '16:9', '1:1', '4:3', '3:4']
      }
    },
    {
      business_param: 'quality',
      vendor_param: 'quality',
      default_value: '720p',
      required: false,
      validation: { 
        type: 'string',
        enum: ['720p', '1080p', '4k', 'hd', 'sd']
      }
    },
    {
      business_param: 'duration',
      vendor_param: 'duration',
      default_value: '5',
      required: false,
      validation: { 
        type: 'string',
        enum: ['5', '10', '15', '30']
      }
    },
    {
      business_param: 'fps',
      vendor_param: 'fps',
      default_value: 24,
      required: false,
      validation: { type: 'number', min: 15, max: 60 }
    },
    {
      business_param: 'bitrate',
      vendor_param: 'bitrate',
      default_value: 2000,
      required: false,
      validation: { type: 'number', min: 500, max: 10000 }
    },
    {
      business_param: 'width',
      vendor_param: 'width',
      default_value: 720,
      required: false,
      validation: { type: 'number', min: 360, max: 3840 }
    },
    {
      business_param: 'height',
      vendor_param: 'height',
      default_value: 1280,
      required: false,
      validation: { type: 'number', min: 360, max: 2160 }
    },
    {
      business_param: 'seed',
      vendor_param: 'seed',
      default_value: -1,
      required: false,
      validation: { type: 'number', min: -1, max: 2147483647 }
    },
    {
      business_param: 'temperature',
      vendor_param: 'temperature',
      default_value: 0.7,
      required: false,
      validation: { type: 'float', min: 0, max: 2 }
    }
  ]
});

// 补充模型参数配置
async function enrichModelParams() {
  try {
    await connectDB();
    console.log('\n🚀 开始为AI模型补充完整参数配置...\n');

    // 获取所有模型
    const models = await AiModel.find({});
    console.log(`📋 找到 ${models.length} 个模型\n`);

    let updatedCount = 0;
    for (const model of models) {
      try {
        let updated = false;

        // 补充生图参数（如果是图片相关模型）
        if (['image_generation', 'text_to_image', 'image_to_image', 'image_editing'].includes(model.model_type)) {
          if (!model.image_params || !model.image_params.param_mapping || model.image_params.param_mapping.length === 0) {
            const defaultImageParams = getDefaultImageParams();
            model.image_params = {
              ...defaultImageParams,
              // 保留已有的配置
              ...(model.image_params || {}),
              // 合并参数映射（避免重复）
              param_mapping: model.image_params?.param_mapping?.length > 0 
                ? model.image_params.param_mapping 
                : defaultImageParams.param_mapping
            };
            updated = true;
            console.log(`✅ 已为 ${model.name} 补充生图参数配置`);
          }
        }

        // 补充视频参数（如果是视频模型）
        if (model.model_type === 'video_generation') {
          if (!model.video_params || !model.video_params.param_mapping || model.video_params.param_mapping.length === 0) {
            const defaultVideoParams = getDefaultVideoParams();
            model.video_params = {
              ...defaultVideoParams,
              // 保留已有的配置
              ...(model.video_params || {}),
              // 合并参数映射（避免重复）
              param_mapping: model.video_params?.param_mapping?.length > 0 
                ? model.video_params.param_mapping 
                : defaultVideoParams.param_mapping
            };
            updated = true;
            console.log(`✅ 已为 ${model.name} 补充视频参数配置`);
          }
        }

        // 如果模型类型是other，也补充生图参数（通用）
        if (model.model_type === 'other') {
          if (!model.image_params || !model.image_params.param_mapping || model.image_params.param_mapping.length === 0) {
            const defaultImageParams = getDefaultImageParams();
            model.image_params = {
              ...defaultImageParams,
              ...(model.image_params || {}),
              param_mapping: model.image_params?.param_mapping?.length > 0 
                ? model.image_params.param_mapping 
                : defaultImageParams.param_mapping
            };
            updated = true;
            console.log(`✅ 已为 ${model.name} 补充通用参数配置`);
          }
        }

        if (updated) {
          await model.save();
          updatedCount++;
        }
      } catch (error) {
        console.error(`❌ 更新模型 ${model.name} 失败:`, error.message);
      }
    }

    console.log(`\n✅ 成功更新 ${updatedCount} 个模型的参数配置`);
    console.log('='.repeat(60));

  } catch (error) {
    console.error('❌ 补充参数配置过程出错:', error);
    throw error;
  } finally {
    await mongoose.connection.close();
    console.log('\n✅ 数据库连接已关闭');
  }
}

// 运行脚本
if (require.main === module) {
  enrichModelParams()
    .then(() => {
      console.log('\n✅ 参数补充完成');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\n❌ 参数补充失败:', error);
      process.exit(1);
    });
}

module.exports = { enrichModelParams };

