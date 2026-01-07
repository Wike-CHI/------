const PromptVersion = require('../models/PromptVersion');
const AITool = require('../models/AiTool');

// 获取工具的所有版本历史
const getVersions = async (req, res) => {
  try {
    const { toolId } = req.params;
    const { page = 1, limit = 20 } = req.query;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const [versions, total] = await Promise.all([
      PromptVersion.find({ tool_id: toolId })
        .populate('created_by', 'username')
        .sort({ version: -1 })
        .skip(skip)
        .limit(parseInt(limit)),
      PromptVersion.countDocuments({ tool_id: toolId })
    ]);

    res.json({
      success: true,
      data: {
        versions,
        pagination: {
          current_page: parseInt(page),
          total_pages: Math.ceil(total / limit),
          total_items: total,
          items_per_page: parseInt(limit)
        }
      }
    });
  } catch (error) {
    console.error('Get versions error:', error);
    res.status(500).json({
      success: false,
      message: '获取版本历史失败'
    });
  }
};

// 获取指定版本详情
const getVersionById = async (req, res) => {
  try {
    const { versionId } = req.params;
    
    const version = await PromptVersion.findById(versionId)
      .populate('tool_id', 'name identifier')
      .populate('created_by', 'username');
    
    if (!version) {
      return res.status(404).json({
        success: false,
        message: '版本不存在'
      });
    }

    res.json({
      success: true,
      data: version
    });
  } catch (error) {
    console.error('Get version error:', error);
    res.status(500).json({
      success: false,
      message: '获取版本详情失败'
    });
  }
};

// 创建新版本
const createVersion = async (req, res) => {
  try {
    const { toolId } = req.params;
    const { prompt_template, negative_prompt, change_description } = req.body;
    const adminUserId = req.user.id;

    // 验证工具是否存在
    const tool = await AITool.findById(toolId);
    if (!tool) {
      return res.status(404).json({
        success: false,
        message: '工具不存在'
      });
    }

    // 创建新版本
    const newVersion = await PromptVersion.createVersion(toolId, {
      prompt_template: prompt_template || tool.prompt_template,
      negative_prompt: negative_prompt || tool.negative_prompt,
      created_by: adminUserId,
      change_description: change_description || '更新提示词'
    });

    // 更新工具表的提示词
    await AITool.findByIdAndUpdate(toolId, {
      prompt_template: newVersion.prompt_template,
      negative_prompt: newVersion.negative_prompt,
      current_prompt_version: newVersion.version
    });

    res.status(201).json({
      success: true,
      message: '版本创建成功',
      data: newVersion
    });
  } catch (error) {
    console.error('Create version error:', error);
    res.status(500).json({
      success: false,
      message: '创建版本失败'
    });
  }
};

// 回滚到指定版本
const rollbackVersion = async (req, res) => {
  try {
    const { toolId } = req.params;
    const { version } = req.body;
    const adminUserId = req.user.id;

    if (!version) {
      return res.status(400).json({
        success: false,
        message: '请指定要回滚的版本号'
      });
    }

    const rollbackVersion = await PromptVersion.rollbackToVersion(
      toolId,
      version,
      adminUserId
    );

    res.json({
      success: true,
      message: `已回滚到版本 ${version}`,
      data: rollbackVersion
    });
  } catch (error) {
    console.error('Rollback version error:', error);
    res.status(500).json({
      success: false,
      message: error.message || '回滚版本失败'
    });
  }
};

// 比较两个版本
const compareVersions = async (req, res) => {
  try {
    const { toolId } = req.params;
    const { version1, version2 } = req.query;

    if (!version1 || !version2) {
      return res.status(400).json({
        success: false,
        message: '请指定要比较的两个版本号'
      });
    }

    const [v1, v2] = await Promise.all([
      PromptVersion.findOne({ tool_id: toolId, version: parseInt(version1) }),
      PromptVersion.findOne({ tool_id: toolId, version: parseInt(version2) })
    ]);

    if (!v1 || !v2) {
      return res.status(404).json({
        success: false,
        message: '版本不存在'
      });
    }

    res.json({
      success: true,
      data: {
        version1: v1,
        version2: v2,
        differences: {
          prompt_template: v1.prompt_template !== v2.prompt_template,
          negative_prompt: v1.negative_prompt !== v2.negative_prompt
        }
      }
    });
  } catch (error) {
    console.error('Compare versions error:', error);
    res.status(500).json({
      success: false,
      message: '比较版本失败'
    });
  }
};

module.exports = {
  getVersions,
  getVersionById,
  createVersion,
  rollbackVersion,
  compareVersions
};

