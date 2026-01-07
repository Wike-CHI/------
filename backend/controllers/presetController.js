const Preset = require('../models/Preset');

// 获取预设列表（公开接口，只返回启用的预设）
const getPresets = async (req, res) => {
  try {
    const { tool_identifier, type } = req.query;
    
    const query = { enabled: true }; // 只返回启用的预设
    if (tool_identifier) {
      query.tool_identifier = tool_identifier;
    }
    if (type) {
      query.type = type;
    }
    
    const presets = await Preset.find(query)
      .sort({ tool_identifier: 1, type: 1, order: 1, created_at: -1 })
      .select('tool_identifier type value label prompt description order metadata thumbnail_url')
      .lean();
    
    res.json({
      success: true,
      data: presets
    });
  } catch (error) {
    console.error('获取预设列表失败:', error);
    res.status(500).json({
      success: false,
      message: '获取预设列表失败',
      error: error.message
    });
  }
};

// 获取单个预设
const getPresetById = async (req, res) => {
  try {
    const { id } = req.params;
    const preset = await Preset.findById(id)
      .populate('created_by', 'username')
      .lean();
    
    if (!preset) {
      return res.status(404).json({
        success: false,
        message: '预设不存在'
      });
    }
    
    res.json({
      success: true,
      data: preset
    });
  } catch (error) {
    console.error('获取预设失败:', error);
    res.status(500).json({
      success: false,
      message: '获取预设失败',
      error: error.message
    });
  }
};

// 创建预设
const createPreset = async (req, res) => {
  try {
    const { tool_identifier, type, value, label, prompt, description, order, enabled, thumbnail_url, metadata } = req.body;
    
    // 验证必填字段
    if (!tool_identifier || !type || !value || !label || !prompt) {
      return res.status(400).json({
        success: false,
        message: '缺少必填字段：tool_identifier, type, value, label, prompt'
      });
    }
    
    // 验证工具标识
    if (!['scene-change', 'color-change'].includes(tool_identifier)) {
      return res.status(400).json({
        success: false,
        message: '工具标识必须是 scene-change 或 color-change'
      });
    }
    
    // 验证类型
    if (!['scene', 'color'].includes(type)) {
      return res.status(400).json({
        success: false,
        message: '预设类型必须是 scene 或 color'
      });
    }
    
    // 检查是否已存在相同的预设值
    const existing = await Preset.findOne({
      tool_identifier,
      type,
      value
    });
    
    if (existing) {
      return res.status(400).json({
        success: false,
        message: '该预设值已存在'
      });
    }
    
    // 创建预设
    const preset = new Preset({
      tool_identifier,
      type,
      value,
      label,
      prompt,
      description,
      order: order !== undefined ? order : 0,
      enabled: enabled !== undefined ? enabled : true,
      thumbnail_url,
      metadata: metadata || {},
      created_by: req.user?.id || null
    });
    
    await preset.save();
    
    res.status(201).json({
      success: true,
      message: '预设创建成功',
      data: preset
    });
  } catch (error) {
    console.error('创建预设失败:', error);
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: '预设值已存在（唯一性冲突）'
      });
    }
    res.status(500).json({
      success: false,
      message: '创建预设失败',
      error: error.message
    });
  }
};

// 更新预设
const updatePreset = async (req, res) => {
  try {
    const { id } = req.params;
    const { value, label, prompt, description, order, enabled, thumbnail_url, metadata } = req.body;
    
    const preset = await Preset.findById(id);
    if (!preset) {
      return res.status(404).json({
        success: false,
        message: '预设不存在'
      });
    }
    
    // 如果更新value，检查是否与其他预设冲突
    if (value && value !== preset.value) {
      const existing = await Preset.findOne({
        tool_identifier: preset.tool_identifier,
        type: preset.type,
        value,
        _id: { $ne: id }
      });
      
      if (existing) {
        return res.status(400).json({
          success: false,
          message: '该预设值已存在'
        });
      }
    }
    
    // 更新字段
    if (value !== undefined) preset.value = value;
    if (label !== undefined) preset.label = label;
    if (prompt !== undefined) preset.prompt = prompt;
    if (description !== undefined) preset.description = description;
    if (order !== undefined) preset.order = order;
    if (enabled !== undefined) preset.enabled = enabled;
    if (thumbnail_url !== undefined) preset.thumbnail_url = thumbnail_url;
    if (metadata !== undefined) preset.metadata = { ...preset.metadata, ...metadata };
    
    await preset.save();
    
    res.json({
      success: true,
      message: '预设更新成功',
      data: preset
    });
  } catch (error) {
    console.error('更新预设失败:', error);
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: '预设值已存在（唯一性冲突）'
      });
    }
    res.status(500).json({
      success: false,
      message: '更新预设失败',
      error: error.message
    });
  }
};

// 删除预设
const deletePreset = async (req, res) => {
  try {
    const { id } = req.params;
    
    const preset = await Preset.findById(id);
    if (!preset) {
      return res.status(404).json({
        success: false,
        message: '预设不存在'
      });
    }
    
    await Preset.findByIdAndDelete(id);
    
    res.json({
      success: true,
      message: '预设删除成功'
    });
  } catch (error) {
    console.error('删除预设失败:', error);
    res.status(500).json({
      success: false,
      message: '删除预设失败',
      error: error.message
    });
  }
};

// 批量更新预设顺序
const updatePresetOrder = async (req, res) => {
  try {
    const { presets } = req.body; // [{ id, order }, ...]
    
    if (!Array.isArray(presets)) {
      return res.status(400).json({
        success: false,
        message: 'presets 必须是数组'
      });
    }
    
    // 安全处理预设更新
    const { safeMap, safeNumber } = require('../utils/safeHelpers');
    const updatePromises = safeMap(presets, ({ id, order }) => {
      if (!id) return null;
      const orderNum = safeNumber(order, 0, 0);
      return Preset.findByIdAndUpdate(id, { order: orderNum }, { new: true });
    }).filter(Boolean);
    
    if (updatePromises.length > 0) {
      await Promise.all(updatePromises);
    }
    
    res.json({
      success: true,
      message: '预设顺序更新成功'
    });
  } catch (error) {
    console.error('更新预设顺序失败:', error);
    res.status(500).json({
      success: false,
      message: '更新预设顺序失败',
      error: error.message
    });
  }
};

// 批量删除预设
const batchDeletePresets = async (req, res) => {
  try {
    const { ids } = req.body;
    
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'ids 必须是非空数组'
      });
    }
    
    const result = await Preset.deleteMany({ _id: { $in: ids } });
    
    res.json({
      success: true,
      message: `成功删除 ${result.deletedCount} 个预设`,
      deletedCount: result.deletedCount
    });
  } catch (error) {
    console.error('批量删除预设失败:', error);
    res.status(500).json({
      success: false,
      message: '批量删除预设失败',
      error: error.message
    });
  }
};

module.exports = {
  getPresets,
  getPresetById,
  createPreset,
  updatePreset,
  deletePreset,
  updatePresetOrder,
  batchDeletePresets
};

