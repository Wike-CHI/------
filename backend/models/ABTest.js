const mongoose = require('mongoose');

const abTestSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, '测试名称是必需的'],
    trim: true,
    maxlength: [100, '测试名称长度不能超过100个字符']
  },
  description: {
    type: String,
    maxlength: [500, '测试描述长度不能超过500个字符']
  },
  tool_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'AITool',
    required: [true, '工具ID是必需的'],
    index: true
  },
  versions: [{
    version_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PromptVersion',
      required: true
    },
    version_number: {
      type: Number,
      required: true
    },
    traffic_percentage: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
      default: 50
    },
    prompt_template: String,
    negative_prompt: String
  }],
  status: {
    type: String,
    enum: ['draft', 'running', 'paused', 'completed', 'cancelled'],
    default: 'draft',
    index: true
  },
  start_date: {
    type: Date,
    default: null
  },
  end_date: {
    type: Date,
    default: null
  },
  traffic_split: {
    type: String,
    enum: ['equal', 'custom'],
    default: 'equal'
  },
  metrics: {
    total_generations: {
      type: Number,
      default: 0
    },
    success_rate: {
      type: Map,
      of: Number,
      default: {}
    },
    avg_quality_score: {
      type: Map,
      of: Number,
      default: {}
    },
    user_satisfaction: {
      type: Map,
      of: Number,
      default: {}
    }
  },
  winning_version: {
    version_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PromptVersion',
      default: null
    },
    version_number: {
      type: Number,
      default: null
    },
    determined_at: {
      type: Date,
      default: null
    },
    criteria: String
  },
  created_by: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'AdminUser',
    required: true
  },
  metadata: {
    min_sample_size: {
      type: Number,
      default: 100
    },
    confidence_level: {
      type: Number,
      default: 0.95,
      min: 0,
      max: 1
    }
  }
}, {
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }
});

// 创建索引
abTestSchema.index({ tool_id: 1, status: 1 });
abTestSchema.index({ status: 1, start_date: 1 });
abTestSchema.index({ created_at: -1 });

// 验证流量分配总和为100%
abTestSchema.pre('validate', function(next) {
  if (this.versions && this.versions.length > 0) {
    const totalPercentage = this.versions.reduce((sum, v) => sum + (v.traffic_percentage || 0), 0);
    if (totalPercentage !== 100) {
      return next(new Error('所有版本的流量百分比总和必须等于100%'));
    }
  }
  next();
});

// 静态方法：获取当前正在运行的测试
abTestSchema.statics.getActiveTest = async function(toolId) {
  return await this.findOne({
    tool_id: toolId,
    status: 'running'
  }).populate('versions.version_id');
};

// 实例方法：开始测试
abTestSchema.methods.start = async function() {
  if (this.versions.length < 2) {
    throw new Error('A/B测试至少需要2个版本');
  }
  
  this.status = 'running';
  this.start_date = new Date();
  return await this.save();
};

// 实例方法：结束测试
abTestSchema.methods.complete = async function(winningVersionId, criteria) {
  const winningVersion = this.versions.find(v => v.version_id.toString() === winningVersionId.toString());
  if (!winningVersion) {
    throw new Error('获胜版本不存在');
  }
  
  this.status = 'completed';
  this.end_date = new Date();
  this.winning_version = {
    version_id: winningVersionId,
    version_number: winningVersion.version_number,
    determined_at: new Date(),
    criteria: criteria || '手动确定'
  };
  
  return await this.save();
};

module.exports = mongoose.model('ABTest', abTestSchema);

