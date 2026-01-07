const mongoose = require('mongoose');

const aiToolSchema = new mongoose.Schema({
  identifier: {
    type: String,
    required: [true, '工具标识是必需的'],
    trim: true,
    maxlength: [60, '工具标识长度不能超过60个字符']
  },
  name: {
    type: String,
    required: [true, '工具名称是必需的'],
    trim: true,
    maxlength: [100, '工具名称不能超过100个字符']
  },
  description: {
    type: String,
    required: false, // 允许为空，与验证规则保持一致
    default: null,
    maxlength: [500, '工具描述不能超过500个字符']
  },
  config: {
    // AI指令（已废弃，现在使用统一的 HTTP API 服务）
    instruction: {
      type: String,
      default: null,
      maxlength: [2000, 'AI指令长度不能超过2000个字符']
    },
    // 图像生成配置
    max_resolution: {
      type: String,
      default: '1024x1024'
    },
    supported_styles: [{
      type: String
    }],
    max_prompt_length: {
      type: Number,
      default: 500
    },
    resolutions: [{
      label: String,
      value: String,
      credits: Number
    }],
    // 文件上传配置
    max_file_size: {
      type: String,
      default: '10MB'
    },
    supported_formats: [{
      type: String
    }],
    // 编辑类型
    edit_types: [{
      type: String
    }],
    // 风格选项
    styles: [{
      type: String
    }],
    // 图片质量积分配置（向后兼容，保留用于旧工具）
    quality_credits: {
      '标准版': {
        type: Number,
        default: null,
        comment: '标准版质量的积分消耗，如果为null则使用默认credit_cost（已废弃，推荐使用quality_pricing）'
      },
      '高清版': {
        type: Number,
        default: null,
        comment: '高清版质量的积分消耗，如果为null则使用默认credit_cost（已废弃，推荐使用quality_pricing）'
      }
    },
    // 积分价格矩阵（质量版本 × 分辨率 × 张数）
    // 格式：{ "标准版": { "1K": { "1": 10, "2": 18, "3": 25, "4": 30 }, "2K": {...}, "4K": {...} }, "高清版": {...} }
    quality_pricing: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
      comment: '积分价格矩阵，支持按质量版本（标准版/高清版）× 分辨率（1K/2K/4K）× 张数（1-4张）精确配置积分价格'
    },
    // 占位图URL（用于生成区域显示）
    placeholder_image_url: {
      type: String,
      default: null,
      comment: '占位图URL，可以是相对路径（如：/uploads/images/xxx.png）或完整URL'
    },
    batch_processing: {
      type: Boolean,
      default: false
    },
    max_batch_size: {
      type: Number,
      default: 1
    },
    // 排序顺序（数值越小越靠前）
    sort_order: {
      type: Number,
      default: null,
      comment: '工具排序顺序，数值越小越靠前'
    },
    // 工具工作流配置（用于前端UI展示）
    workflow: {
      main_label: {
        type: String,
        default: '主图'
      },
      main_placeholder: {
        type: String,
        default: '上传主图'
      },
      reference_label: {
        type: String,
        default: null
      },
      reference_placeholder: {
        type: String,
        default: null
      },
      require_reference: {
        type: Boolean,
        default: false
      },
      requires_prompt: {
        type: Boolean,
        default: false
      },
      no_main_image: {
        type: Boolean,
        default: false,
        comment: '是否不需要主图（如漫画插画等纯文本生成工具）'
      },
      helper_text: {
        type: String,
        default: ''
      },
      show_color_picker: {
        type: Boolean,
        default: false
      },
      show_scene_picker: {
        type: Boolean,
        default: false
      },
      max_images: {
        type: Number,
        default: 2,
        comment: '最大图片数量。2=双图（主图+参考图），3=三图（模特+上装+下装）'
      },
      // 图片质量选择器显示控制（固定控件，只允许显示/隐藏）
      quality_selector_visible: {
        type: Boolean,
        default: true,
        comment: '是否显示图片质量选择器（标准版/高清版）。这是一个固定控件，只允许控制显示/隐藏'
      },
      image_count_selector_visible: {
        type: Boolean,
        default: true,
        comment: '是否显示生成张数选择器（1张/2张/3张/4张）。这是一个固定控件，只允许控制显示/隐藏'
      },
      // 支持的质量级别（1K, 2K, 4K）- 用于前端禁用不支持的选项
      supported_qualities: [{
        type: String,
        enum: ['1K', '2K', '4K'],
        comment: '该工具支持的质量级别列表，前端会根据此配置禁用不支持的选项。如果为空数组，则默认全部支持'
      }],
      // 支持的生成张数（1-4张）- 用于前端禁用不支持的选项
      supported_counts: [{
        type: Number,
        enum: [1, 2, 3, 4],
        comment: '该工具支持的生成张数列表，前端会根据此配置禁用不支持的选项。如果为空数组，则默认全部支持'
      }]
    },
    // 前端控件配置（已废弃，不再使用）
    // 提示词占位符配置已改为前端硬编码（toolUIControls.ts）
    // 此字段保留用于向后兼容，但不再被读取或使用
    ui_controls: {
      // 下拉框配置
      dropdowns: [{
        field: {
          type: String,
          required: true,
          comment: '字段名（如：category, direction, type等）'
        },
        label: {
          type: String,
          required: true,
          comment: '显示标签（如：类目、方向、类型等）'
        },
        // 显示类型：dropdown（下拉框）或 button_group（平铺选择框/按钮组）
        display_type: {
          type: String,
          enum: ['dropdown', 'button_group'],
          default: 'dropdown',
          comment: '显示类型：dropdown（下拉框）或 button_group（平铺选择框/按钮组）'
        },
        // 选项列表（支持两种格式：字符串数组或对象数组）
        // 字符串数组格式（向后兼容）：['选项1', '选项2', '选项3']
        // 对象数组格式（新格式，用于平铺选择框）：[{label: '显示文本', value: '选项值', field: '字段名'}]
        options: {
          type: [mongoose.Schema.Types.Mixed],
          default: [],
          comment: '选项列表。字符串数组格式（向后兼容）或对象数组格式（新格式，用于平铺选择框，每个选项可独立配置字段名）'
        },
        placeholder: {
          type: String,
          default: '',
          comment: '占位符文本（前端下拉框的placeholder）'
        },
        placeholder_name: {
          type: String,
          default: null,
          comment: '提示词模板中的占位符名称（如：类目、方向、类型等）。如果为空，则使用label作为占位符名称'
        },
        required: {
          type: Boolean,
          default: false,
          comment: '是否必填'
        },
        visible: {
          type: Boolean,
          default: true,
          comment: '是否显示此控件（true=显示，false=隐藏）'
        }
      }],
      // 提示词框配置
      prompts: [{
        field: {
          type: String,
          required: true,
          comment: '字段名（如：prompt等），前端提交时使用此字段名'
        },
        label: {
          type: String,
          required: true,
          comment: '显示标签（如：提示词、描述等）'
        },
        placeholder: {
          type: String,
          default: '',
          comment: '占位符文本（前端输入框的placeholder）'
        },
        placeholder_name: {
          type: String,
          default: null,
          comment: '提示词模板中的占位符名称（如：提示词、描述等）。如果为空，则使用field字段名。如果field是prompt，默认映射到"提示词"'
        },
        rows: {
          type: Number,
          default: 3,
          comment: '文本域行数'
        },
        required: {
          type: Boolean,
          default: false,
          comment: '是否必填'
        }
      }]
    },
    // HTTP请求体结构模板（用于适配不同厂商的JSON层级差异）
    // 请求体结构模板，支持占位符替换，如：{ "model": "{{model}}", "prompt": "{{prompt}}", "size": "{{size}}" }
    request_struct: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    // 扩展参数映射配置（业务参数到厂商参数的映射）
    // 配置列表，每个配置包含：business_param（业务侧参数名）、vendor_param（厂商API参数名，支持嵌套路径）、
    // default_value（默认值）、required（是否必需）、validation（验证规则）、transform（转换函数）
    extra_params_mapping: {
      type: [{
        // 业务侧参数名，如：prompt, temperature, size
        business_param: {
          type: String,
          required: true
        },
        // 厂商API参数名，支持嵌套路径，如：parameters.temperature 或 content[1].size
        vendor_param: {
          type: String,
          required: true
        },
        // 默认值，当业务侧未传该参数时使用
        default_value: {
          type: mongoose.Schema.Types.Mixed,
          default: null
        },
        // 是否为必需参数
        required: {
          type: Boolean,
          default: false
        },
        // 参数验证规则
        validation: {
          type: {
            type: String,
            enum: ['string', 'number', 'boolean', 'array', 'object'],
            required: false // 明确标记为可选，避免 Mongoose 自动填充
          },
          min: {
            type: Number,
            required: false
          },
          max: {
            type: Number,
            required: false
          },
          pattern: {
            type: String,
            required: false
          },
          enum: {
            type: [mongoose.Schema.Types.Mixed],
            required: false
          }
        },
        // 参数转换函数名，如：toUpperCase, parseInt, split
        transform: {
          type: String,
          default: null
        }
      }],
      default: []
    },
    // 响应格式统一化配置
    // 用于统一不同厂商的响应格式，包含：image_path（图片URL路径）、error_path（错误信息路径）
    response_mapping: {
      type: {
        // 图片URL在响应中的路径，支持点号和数组索引，如：data.images[0].url
        image_path: {
          type: String,
          default: 'data.images[0].url'
        },
        // 错误信息在响应中的路径
        error_path: {
          type: String,
          default: 'error.message'
        }
      },
      default: null
    }
  },
  credit_cost: {
    type: Number,
    required: [true, '积分消耗是必需的'],
    min: [1, '积分消耗至少为1']
  },
  enabled: {
    type: Boolean,
    default: true
  },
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
  tags: [{
    type: String,
    trim: true
  }],
  // 导航分类（用于前端和管理后台分类显示）
  nav_section: {
    type: String,
    enum: ['product', 'material', 'video', 'ecommerce'],
    default: 'product',
    comment: '工具所属的导航分类：product（服装板块）、material（商品素材）、video（视频素材）、ecommerce（跨境电商）'
  },
  maintenance_mode: {
    type: Boolean,
    default: false
  },
  maintenance_message: {
    type: String,
    default: null
  },
  prompt_template: {
    type: String,
    default: null,
    maxlength: [10000, '提示词模板长度不能超过10000个字符'] // 增加长度限制以支持中文长文本
  },
  negative_prompt: {
    type: String,
    default: null,
    required: false, // 明确允许为空
    maxlength: [2000, '负向提示词长度不能超过2000个字符'] // 增加长度限制
  },
  current_prompt_version: {
    type: Number,
    default: 1
  },
  active_ab_test_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ABTest',
    default: null
  }
}, {
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }
});

// 增加使用次数
aiToolSchema.methods.incrementUsage = function() {
  this.usage_count += 1;
  return this.save();
};

// 更新成功率
aiToolSchema.methods.updateSuccessRate = function(isSuccess) {
  const totalAttempts = this.usage_count;
  if (totalAttempts === 0) {
    this.success_rate = isSuccess ? 100 : 0;
  } else {
    const currentSuccesses = Math.round((this.success_rate / 100) * totalAttempts);
    const newSuccesses = isSuccess ? currentSuccesses + 1 : currentSuccesses;
    this.success_rate = Math.round((newSuccesses / (totalAttempts + 1)) * 100);
  }
  return this.save();
};

// 更新平均处理时间
aiToolSchema.methods.updateProcessingTime = function(processingTime) {
  if (this.usage_count === 0) {
    this.average_processing_time = processingTime;
  } else {
    this.average_processing_time = Math.round(
      (this.average_processing_time * this.usage_count + processingTime) / (this.usage_count + 1)
    );
  }
  return this.save();
};

// 检查工具是否可用
aiToolSchema.methods.isAvailable = function() {
  return this.enabled && !this.maintenance_mode;
};

// 获取工具状态
aiToolSchema.methods.getStatus = function() {
  if (this.maintenance_mode) return 'maintenance';
  if (!this.enabled) return 'disabled';
  return 'active';
};

// 创建索引
// 使用 createIndex 的稀疏唯一索引，允许 null 值
aiToolSchema.index({ identifier: 1 }, { unique: true, sparse: true, name: 'identifier_1_unique' });
aiToolSchema.index({ name: 1 }, { unique: true, sparse: true, name: 'name_1_unique' });
// type 和 category 字段已删除，移除相关索引
aiToolSchema.index({ enabled: 1 });
aiToolSchema.index({ created_at: -1 });
aiToolSchema.index({ usage_count: -1 });
aiToolSchema.index({ nav_section: 1 }); // 为nav_section添加索引，提高查询性能

// 避免重复编译模型（nodemon 热重载时可能出现）
module.exports = mongoose.models.AITool || mongoose.model('AITool', aiToolSchema);