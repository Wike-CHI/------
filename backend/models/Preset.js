                                                                                                                                                           const mongoose = require('mongoose');

const presetSchema = new mongoose.Schema({
  tool_identifier: {
    type: String,
    required: [true, '工具标识是必需的'],
    trim: true,
    enum: ['scene-change', 'color-change'],
    index: true
  },
  type: {
    type: String,
    required: [true, '预设类型是必需的'],
    enum: ['scene', 'color'],
    index: true
  },
  value: {
    type: String,
    required: [true, '预设值是必需的'],
    trim: true,
    maxlength: [100, '预设值长度不能超过100个字符']
  },
  label: {
    type: String,
    required: [true, '预设标签是必需的'],
    trim: true,
    maxlength: [100, '预设标签长度不能超过100个字符']
  },
  prompt: {
    type: String,
    required: [true, '预设提示词是必需的'],
    maxlength: [500, '预设提示词长度不能超过500个字符']
  },
  description: {
    type: String,
    maxlength: [500, '描述长度不能超过500个字符']
  },
  order: {
    type: Number,
    default: 0,
    index: true
  },
  enabled: {
    type: Boolean,
    default: true,
    index: true
  },
  thumbnail_url: {
    type: String,
    default: null
  },
  metadata: {
    color_code: {
      type: String,
      default: null // 用于颜色预设，存储颜色代码（如 #FF0000）
    },
    category: {
      type: String,
      default: null // 分类，如：室内、室外、自然等
    },
    tags: [{
      type: String,
      trim: true
    }]
  },
  usage_count: {
    type: Number,
    default: 0
  },
  created_by: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'AdminUser',
    default: null
  }
}, {
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }
});

// 复合索引：工具标识 + 类型 + 预设值唯一性
presetSchema.index({ tool_identifier: 1, type: 1, value: 1 }, { unique: true });

// 索引：按顺序排序
presetSchema.index({ tool_identifier: 1, type: 1, order: 1 });

// 索引：启用状态
presetSchema.index({ tool_identifier: 1, type: 1, enabled: 1 });

// 增加使用次数
presetSchema.methods.incrementUsage = function() {
  this.usage_count += 1;
  return this.save();
};

module.exports = mongoose.model('Preset', presetSchema);

