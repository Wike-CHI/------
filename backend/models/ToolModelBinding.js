const mongoose = require('mongoose');

const toolModelBindingSchema = new mongoose.Schema({
  // 关联的工具ID
  tool_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'AITool',
    required: [true, '工具ID是必需的'],
    index: true
  },
  // 关联的模型ID
  model_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'AiModel',
    required: [true, '模型ID是必需的'],
    index: true
  },
  // 是否为默认模型（每个工具只能有一个默认模型）
  is_default: {
    type: Boolean,
    default: false,
    index: true
  },
  // 图片质量版本（直接关联标准版或高清版）
  quality_version: {
    type: String,
    enum: ['标准版', '高清版'],
    default: null,
    comment: '关联的图片质量版本：标准版或高清版。如果为null，则作为默认模型使用（当没有匹配的质量版本时）'
  },
  // 参数条件（已废弃，保留用于向后兼容）
  param_conditions: [{
    tool_field: {
      type: String,
      maxlength: [50, '字段名长度不能超过50个字符']
    },
    standard_param: {
      type: String,
      maxlength: [50, '标准参数名长度不能超过50个字符']
    },
    param_value: {
      type: String,
      maxlength: [50, '参数值长度不能超过50个字符']
    },
    display_label: {
      type: String,
      maxlength: [50, '显示标签长度不能超过50个字符']
    }
  }],
  // 兼容旧的质量级别字段（已废弃，保留用于向后兼容）
  quality_levels: [{
    type: String,
    enum: ['1K', '2K', '4K'],
    comment: '关联的质量级别（已废弃，请使用param_conditions）'
  }],
  // 是否启用此绑定
  enabled: {
    type: Boolean,
    default: true
  },
  // HTTP配置覆盖项（覆盖模型的基础配置）
  http_config_override: {
    // 覆盖API端点
    endpoint: {
      type: String,
      default: null
    },
    // 覆盖请求头
    headers: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    // 覆盖超时时间
    timeout: {
      type: Number,
      default: null
    },
    // 覆盖请求体结构（部分覆盖）
    request_struct_override: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    }
  },
  // 自定义参数（覆盖模型的默认参数）
  custom_params: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  // 工具参数到模型标准参数的映射配置
  // 用于将工具的用户参数转换为模型的标准参数
  tool_to_standard_param_mapping: [{
    // 工具参数名（工具侧使用的参数名，如：resolution, n, mode等）
    // 可选：如果为空，表示这是后端管理员为每个工具独立配置的参数值（如：temperature），客户不需要填写
    tool_param: {
      type: String,
      required: false,
      default: null,
      comment: '工具参数名，如果为空则表示这是后端管理员独立配置的参数值（如temperature），客户不需要填写'
    },
    // 模型标准参数名（模型侧的标准参数名，如：size, n, temperature, quality等）
    standard_param: {
      type: String,
      required: true
    },
    // 值映射配置（可选，用于值的转换）
    value_mapping: [{
      // 工具参数值
      tool_value: {
        type: mongoose.Schema.Types.Mixed,
        required: true
      },
      // 对应的标准参数值
      standard_value: {
        type: mongoose.Schema.Types.Mixed,
        required: true
      }
    }],
    // 默认值（如果工具参数不存在时使用）
    default_value: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    // 是否必需
    required: {
      type: Boolean,
      default: false
    }
  }],
  // 自定义HTTP配置（完全自定义的HTTP配置，优先级高于http_config_override）
  custom_http_config: {
    endpoint: String,
    method: {
      type: String,
      enum: ['GET', 'POST', 'PUT', 'DELETE']
    },
    headers: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    request_struct: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    timeout: Number
  },
  // 积分价格矩阵（分辨率 × 张数）- 该模型绑定的价格矩阵（优先级高于工具级别的价格矩阵）
  // 格式：{ "1K": { "1": 10, "2": 18, "3": 25, "4": 30 }, "2K": {...}, "4K": {...} }
  // 注意：这里不需要质量版本（标准版/高清版），因为 quality_version 字段已经标识了该绑定属于哪个质量版本
  quality_pricing: {
    type: mongoose.Schema.Types.Mixed,
    default: {},
    comment: '积分价格矩阵，支持按分辨率（1K/2K/4K）× 张数（1-4张）精确配置积分价格。优先级高于工具级别的价格矩阵。'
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

// 确保每个工具只有一个默认模型
toolModelBindingSchema.pre('save', async function(next) {
  if (this.is_default && this.isModified('is_default')) {
    // 取消该工具下其他绑定的默认状态
    await this.constructor.updateMany(
      { tool_id: this.tool_id, _id: { $ne: this._id } },
      { $set: { is_default: false } }
    );
  }
  next();
});

// 创建复合索引，确保工具-模型组合唯一
toolModelBindingSchema.index({ tool_id: 1, model_id: 1 }, { unique: true });
toolModelBindingSchema.index({ tool_id: 1, is_default: 1 });
toolModelBindingSchema.index({ enabled: 1 });
toolModelBindingSchema.index({ created_at: -1 });

// 优化：添加复合索引，提升常用查询性能
// 索引1：用于按质量版本查询模型绑定（getToolModelConfig 中最常用的查询）
toolModelBindingSchema.index({ tool_id: 1, enabled: 1, quality_version: 1 });
// 索引2：用于查询默认模型绑定（getToolModelConfig 中的备用查询）
toolModelBindingSchema.index({ tool_id: 1, is_default: 1, enabled: 1 });

module.exports = mongoose.model('ToolModelBinding', toolModelBindingSchema);

