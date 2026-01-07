const mongoose = require('mongoose');

const promptVersionSchema = new mongoose.Schema({
  tool_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'AITool',
    required: [true, '工具ID是必需的'],
    index: true
  },
  version: {
    type: Number,
    required: true,
    default: 1
  },
  prompt_template: {
    type: String,
    maxlength: [2000, '提示词模板长度不能超过2000个字符']
  },
  negative_prompt: {
    type: String,
    maxlength: [500, '负向提示词长度不能超过500个字符']
  },
  created_by: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'AdminUser',
    required: true
  },
  change_description: {
    type: String,
    maxlength: [500, '变更描述长度不能超过500个字符']
  },
  is_current: {
    type: Boolean,
    default: false,
    index: true
  },
  usage_stats: {
    total_usage: {
      type: Number,
      default: 0
    },
    success_count: {
      type: Number,
      default: 0
    },
    failure_count: {
      type: Number,
      default: 0
    },
    avg_quality_score: {
      type: Number,
      default: 0,
      min: 0,
      max: 10
    }
  },
  metadata: {
    test_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ABTest'
    },
    parent_version: {
      type: Number,
      default: null
    }
  }
}, {
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }
});

// 复合索引：工具ID + 版本号
promptVersionSchema.index({ tool_id: 1, version: 1 }, { unique: true });
promptVersionSchema.index({ tool_id: 1, is_current: 1 });
promptVersionSchema.index({ created_at: -1 });

// 静态方法：获取工具的下一个版本号
promptVersionSchema.statics.getNextVersion = async function(toolId) {
  const lastVersion = await this.findOne({ tool_id: toolId })
    .sort({ version: -1 })
    .select('version');
  return lastVersion ? lastVersion.version + 1 : 1;
};

// 静态方法：创建新版本
promptVersionSchema.statics.createVersion = async function(toolId, data) {
  const version = await this.getNextVersion(toolId);
  
  // 将之前的版本标记为非当前版本
  await this.updateMany(
    { tool_id: toolId, is_current: true },
    { $set: { is_current: false } }
  );
  
  const newVersion = new this({
    tool_id: toolId,
    version,
    prompt_template: data.prompt_template,
    negative_prompt: data.negative_prompt,
    created_by: data.created_by,
    change_description: data.change_description,
    is_current: true,
    metadata: data.metadata || {}
  });
  
  return await newVersion.save();
};

// 静态方法：回滚到指定版本
promptVersionSchema.statics.rollbackToVersion = async function(toolId, targetVersion, adminUserId) {
  const targetVersionDoc = await this.findOne({
    tool_id: toolId,
    version: targetVersion
  });
  
  if (!targetVersionDoc) {
    throw new Error(`版本 ${targetVersion} 不存在`);
  }
  
  // 创建新版本（基于目标版本）
  const rollbackVersion = await this.createVersion(toolId, {
    prompt_template: targetVersionDoc.prompt_template,
    negative_prompt: targetVersionDoc.negative_prompt,
    created_by: adminUserId,
    change_description: `回滚到版本 ${targetVersion}`,
    metadata: {
      parent_version: targetVersion
    }
  });
  
  // 更新工具表的提示词
  const AITool = require('./AiTool');
  await AITool.findByIdAndUpdate(toolId, {
    prompt_template: targetVersionDoc.prompt_template,
    negative_prompt: targetVersionDoc.negative_prompt
  });
  
  return rollbackVersion;
};

module.exports = mongoose.model('PromptVersion', promptVersionSchema);

