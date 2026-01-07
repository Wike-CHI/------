const mongoose = require('mongoose');

const aiModelSchema = new mongoose.Schema({
  // 模型基本信息
  name: {
    type: String,
    required: [true, '模型名称是必需的'],
    trim: true,
    maxlength: [100, '模型名称长度不能超过100个字符']
  },
  // 模型标识符（用于API调用）
  // 注意：已移除唯一性约束，允许同一模型创建多个实例（用于不同的配置、密钥等）
  identifier: {
    type: String,
    required: [true, '模型标识符是必需的'],
    trim: true,
    // unique: true, // 已移除：允许同一模型创建多个实例
    maxlength: [60, '模型标识符长度不能超过60个字符']
  },
  // 厂商名称（如：aihubmix, openai, stability-ai等）
  vendor: {
    type: String,
    required: [true, '厂商名称是必需的'],
    trim: true,
    maxlength: [50, '厂商名称长度不能超过50个字符']
  },
  // 平台类型（用于模板预设和配置优化）
  platform_type: {
    type: String,
    enum: [
      'openai_compatible',    // OpenAI兼容平台（如：OpenAI, AIHubMix, 其他兼容OpenAI API的平台）
      'stability_ai',          // Stability AI平台
      'midjourney',            // Midjourney平台
      'dalle',                 // DALL-E平台
      'stable_diffusion',      // Stable Diffusion平台
      'google_ai',             // Google AI平台（如：Gemini）
      'anthropic',              // Anthropic平台（Claude）
      'aliyun_bailian',        // 阿里云百炼（万相）平台
      'volcano_ark',           // 字节跳动火山方舟（豆包）平台
      'custom',                 // 自定义平台
      'other'                   // 其他平台
    ],
    default: 'openai_compatible'
  },
  // 模型描述
  description: {
    type: String,
    maxlength: [500, '模型描述长度不能超过500个字符']
  },
  // 模型类型（image_generation, video_generation, text_to_image, image_to_image等）
  model_type: {
    type: String,
    required: [true, '模型类型是必需的'],
    enum: ['image_generation', 'video_generation', 'text_to_image', 'image_to_image', 'image_editing', 'other'],
    default: 'image_generation'
  },
  // 是否启用
  enabled: {
    type: Boolean,
    default: true
  },
  
  // API配置
  api_config: {
    // API端点URL
    endpoint: {
      type: String,
      required: [true, 'API端点是必需的'],
      trim: true
    },
    // 请求方法
    method: {
      type: String,
      enum: ['GET', 'POST', 'PUT', 'DELETE'],
      default: 'POST'
    },
    // API密钥ID（关联到ApiKey模型）
    api_key_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ApiKey',
      default: null
    },
    // 请求头配置（JSON格式）
    headers: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    // 超时时间（毫秒）
    timeout: {
      type: Number,
      default: 80000
    }
  },
  
  // HTTP请求体结构模板（支持占位符，如：{{prompt}}, {{model}}等）
  request_struct: {
    type: mongoose.Schema.Types.Mixed,
    required: [true, '请求体结构模板是必需的']
  },
  
  // 响应格式映射配置
  response_mapping: {
    // 图片URL在响应中的路径（支持点号和数组索引，如：data.images[0].url）
    image_path: {
      type: String,
      default: 'data.images[0].url'
    },
    // 视频URL在响应中的路径
    video_path: {
      type: String,
      default: null
    },
    // 错误信息在响应中的路径
    error_path: {
      type: String,
      default: 'error.message'
    },
    // 任务ID路径（用于异步任务）
    task_id_path: {
      type: String,
      default: null
    }
  },
  
  // 生图参数配置（全量参数）
  image_params: {
    // 支持的尺寸列表
    supported_sizes: [{
      label: String,
      value: String,
      credits: Number
    }],
    // 支持的风格列表
    supported_styles: [{
      type: String
    }],
    // 质量级别
    quality_levels: [{
      label: String,
      value: String,
      credits_multiplier: Number
    }],
    // 默认参数
    defaults: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    // 参数映射（业务参数到厂商参数的映射）
    param_mapping: [{
      business_param: {
        type: String,
        required: true
      },
      vendor_param: {
        type: String,
        required: true
      },
      default_value: {
        type: mongoose.Schema.Types.Mixed,
        default: null
      },
      required: {
        type: Boolean,
        default: false
      },
      validation: {
        type: {
          type: String,
          enum: ['string', 'number', 'boolean', 'array', 'object', 'float'],
          required: false
        },
        min: Number,
        max: Number,
        pattern: String,
        enum: [mongoose.Schema.Types.Mixed]
      },
      transform: String,
      // 图片格式配置：仅当 business_param 为图片相关字段时使用
      // 'base64': 使用 Base64 编码的图片数据（默认，向后兼容）
      // 'url': 使用公开 URL 格式（压缩为 PNG 后保存到临时目录）
      image_format: {
        type: String,
        enum: ['base64', 'url'],
        default: 'base64',
        comment: '图片格式：base64（默认）或 url（公开URL）。仅当 business_param 为图片相关字段时生效'
      }
    }]
  },
  
  // 视频参数配置（全量参数）
  video_params: {
    // 支持的视频比例
    supported_ratios: [{
      label: String,
      value: String,
      credits: Number
    }],
    // 支持的视频质量
    supported_qualities: [{
      label: String,
      value: String,
      credits: Number
    }],
    // 支持的视频时长
    supported_durations: [{
      label: String,
      value: String,
      credits: Number
    }],
    // 默认参数
    defaults: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    // 参数映射
    param_mapping: [{
      business_param: {
        type: String,
        required: true
      },
      vendor_param: {
        type: String,
        required: true
      },
      default_value: {
        type: mongoose.Schema.Types.Mixed,
        default: null
      },
      required: {
        type: Boolean,
        default: false
      },
      validation: {
        type: {
          type: String,
          enum: ['string', 'number', 'boolean', 'array', 'object', 'float'],
          required: false
        },
        min: Number,
        max: Number,
        pattern: String,
        enum: [mongoose.Schema.Types.Mixed]
      },
      transform: String,
      // 图片格式配置：仅当 business_param 为图片相关字段时使用
      // 'base64': 使用 Base64 编码的图片数据（默认，向后兼容）
      // 'url': 使用公开 URL 格式（压缩为 PNG 后保存到临时目录）
      image_format: {
        type: String,
        enum: ['base64', 'url'],
        default: 'base64',
        comment: '图片格式：base64（默认）或 url（公开URL）。仅当 business_param 为图片相关字段时生效'
      }
    }]
  },
  
  // 使用统计
  usage_count: {
    type: Number,
    default: 0
  },
  success_rate: {
    type: Number,
    default: 0,
    min: 0,
    max: 100
  },
  average_processing_time: {
    type: Number,
    default: 0 // 秒
  },
  
  // 创建和更新信息
  created_by: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'AdminUser',
    required: true
  },
  updated_by: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'AdminUser',
    default: null
  }
}, {
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }
});

// 增加使用次数
aiModelSchema.methods.incrementUsage = function() {
  this.usage_count += 1;
  return this.save();
};

// 更新成功率
aiModelSchema.methods.updateSuccessRate = function(isSuccess) {
  const totalAttempts = this.usage_count || 0;
  // 确保 success_rate 是有效数字（默认值 100 表示 100%）
  const currentSuccessRate = (typeof this.success_rate === 'number' && !isNaN(this.success_rate)) 
    ? this.success_rate 
    : 100;
  
  if (totalAttempts === 0) {
    this.success_rate = isSuccess ? 100 : 0;
  } else {
    const currentSuccesses = Math.round((currentSuccessRate / 100) * totalAttempts);
    const newSuccesses = isSuccess ? currentSuccesses + 1 : currentSuccesses;
    const newSuccessRate = Math.round((newSuccesses / (totalAttempts + 1)) * 100);
    // 确保结果是有效数字
    this.success_rate = isNaN(newSuccessRate) ? 100 : newSuccessRate;
  }
  return this.save();
};

// 更新平均处理时间
aiModelSchema.methods.updateProcessingTime = function(processingTime) {
  if (this.usage_count === 0) {
    this.average_processing_time = processingTime;
  } else {
    this.average_processing_time = Math.round(
      (this.average_processing_time * this.usage_count + processingTime) / (this.usage_count + 1)
    );
  }
  return this.save();
};

// 创建索引
// 注意：已移除 identifier 的唯一索引，允许同一模型创建多个实例
// aiModelSchema.index({ identifier: 1 }, { unique: true }); // 已移除：允许同一模型创建多个实例
aiModelSchema.index({ vendor: 1 });
aiModelSchema.index({ model_type: 1 });
aiModelSchema.index({ enabled: 1 });
aiModelSchema.index({ created_at: -1 });

module.exports = mongoose.model('AiModel', aiModelSchema);

