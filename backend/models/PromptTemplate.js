const mongoose = require('mongoose');

const promptTemplateSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, '模板名称是必需的'],
    trim: true,
    maxlength: [100, '模板名称长度不能超过100个字符']
  },
  description: {
    type: String,
    maxlength: [500, '模板描述长度不能超过500个字符']
  },
  category: {
    type: String,
    enum: ['时尚', '商业', '艺术', '自然', '科技', '复古', '现代', '其他'],
    default: '其他'
  },
  style: {
    type: String,
    enum: ['简约', '精致', '专业', '创意', '真实', '梦幻', '商务', '其他'],
    default: '其他'
  },
  prompt_template: {
    type: String,
    required: [true, '提示词模板是必需的'],
    maxlength: [2000, '提示词模板长度不能超过2000个字符']
  },
  negative_prompt: {
    type: String,
    maxlength: [500, '负向提示词长度不能超过500个字符']
  },
  applicable_tools: [{
    type: String,
    enum: ['ai-model', 'try-on-clothes', 'glasses-tryon', 'shoe-tryon', 'scene-change', 'color-change', 'all'],
    default: 'all'
  }],
  placeholder_guide: {
    type: Map,
    of: String,
    default: {}
  },
  usage_count: {
    type: Number,
    default: 0
  },
  is_public: {
    type: Boolean,
    default: true
  },
  created_by: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'AdminUser',
    required: true
  },
  tags: [{
    type: String,
    trim: true
  }],
  metadata: {
    rating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5
    },
    difficulty: {
      type: String,
      enum: ['简单', '中等', '复杂'],
      default: '中等'
    }
  }
}, {
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }
});

// 创建索引
promptTemplateSchema.index({ name: 1 });
promptTemplateSchema.index({ category: 1 });
promptTemplateSchema.index({ style: 1 });
promptTemplateSchema.index({ applicable_tools: 1 });
promptTemplateSchema.index({ is_public: 1 });
promptTemplateSchema.index({ created_at: -1 });
promptTemplateSchema.index({ usage_count: -1 });

// 增加使用次数
promptTemplateSchema.methods.incrementUsage = function() {
  this.usage_count += 1;
  return this.save();
};

module.exports = mongoose.model('PromptTemplate', promptTemplateSchema);

