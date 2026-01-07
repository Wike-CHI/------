/**
 * 模型绑定管理模块
 * 包含：获取绑定列表、绑定模型、更新绑定、解绑模型、设置默认模型
 */

const AiModel = require('../../models/AiModel');
const ToolModelBinding = require('../../models/ToolModelBinding');
const AITool = require('../../models/AiTool'); // 🔒 修复：文件名是 AiTool.js，不是 AITool.js
const logger = require('../../utils/logger');
const { invalidateModelCache, createErrorResponse } = require('./helpers');

/**
 * 获取工具绑定的模型列表
 */
const getToolModelBindings = async (req, res) => {
  try {
    const { tool_id } = req.params;
    
    const bindings = await ToolModelBinding.find({ tool_id })
      .populate('model_id', 'name identifier vendor model_type enabled')
      .populate('created_by', 'username')
      .populate('updated_by', 'username')
      .sort({ is_default: -1, created_at: -1 })
      .lean();
    
    res.json({
      success: true,
      data: bindings
    });
  } catch (error) {
    logger.error('获取工具模型绑定失败:', error);
    const errorResponse = createErrorResponse(error, '获取工具模型绑定失败');
    res.status(errorResponse.statusCode).json(errorResponse);
  }
};

/**
 * 为工具绑定模型
 */
const bindModelToTool = async (req, res) => {
  try {
    const { tool_id } = req.params;
    const {
      model_id,
      is_default = false,
      quality_version = null,
      quality_levels = [],
      param_conditions = [],
      http_config_override,
      custom_params,
      custom_http_config,
      tool_to_standard_param_mapping,
      quality_pricing
    } = req.body;
    const created_by = req.user.id;
    
    // 验证工具和模型是否存在
    const [tool, model] = await Promise.all([
      AITool.findById(tool_id),
      AiModel.findById(model_id)
    ]);
    
    if (!tool) {
      return res.status(404).json({
        success: false,
        message: '工具未找到'
      });
    }
    
    if (!model) {
      return res.status(404).json({
        success: false,
        message: '模型未找到'
      });
    }
    
    // 检查是否已绑定
    const existingBinding = await ToolModelBinding.findOne({ tool_id, model_id });
    if (existingBinding) {
      return res.status(400).json({
        success: false,
        message: '该模型已绑定到此工具'
      });
    }
    
    // 如果设置为默认，先取消其他绑定的默认状态
    if (is_default) {
      await ToolModelBinding.updateMany(
        { tool_id, is_default: true },
        { $set: { is_default: false } }
      );
    }
    
    const binding = new ToolModelBinding({
      tool_id,
      model_id,
      is_default,
      quality_levels: Array.isArray(quality_levels) ? quality_levels : [], // 向后兼容
      quality_version: (quality_version === '标准版' || quality_version === '高清版') ? quality_version : null,
      param_conditions: Array.isArray(param_conditions) ? param_conditions : [],
      http_config_override,
      custom_params,
      custom_http_config,
      tool_to_standard_param_mapping: tool_to_standard_param_mapping || [],
      quality_pricing: quality_pricing && typeof quality_pricing === 'object' && Object.keys(quality_pricing).length > 0 ? quality_pricing : {},
      created_by
    });
    
    await binding.save();
    
    // 清除模型配置缓存，确保绑定操作后模型列表能正确显示
    await invalidateModelCache('绑定模型');
    
    const populatedBinding = await ToolModelBinding.findById(binding._id)
      .populate('model_id', 'name identifier vendor model_type enabled')
      .populate('created_by', 'username')
      .lean();
    
    res.status(201).json({
      success: true,
      message: '模型绑定成功',
      data: populatedBinding
    });
  } catch (error) {
    logger.error('绑定模型失败:', error);
    
    // 处理 MongoDB 重复键错误
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: '该模型已绑定到此工具'
      });
    }
    
    const errorResponse = createErrorResponse(error, '绑定模型失败');
    res.status(errorResponse.statusCode).json(errorResponse);
  }
};

/**
 * 更新工具模型绑定
 */
const updateToolModelBinding = async (req, res) => {
  try {
    const { binding_id } = req.params;
    const updated_by = req.user.id;
    const {
      is_default,
      quality_version,
      quality_levels,
      param_conditions,
      http_config_override,
      custom_params,
      custom_http_config,
      enabled,
      tool_to_standard_param_mapping,
      quality_pricing
    } = req.body;
    
    const binding = await ToolModelBinding.findById(binding_id);
    if (!binding) {
      return res.status(404).json({
        success: false,
        message: '绑定关系未找到'
      });
    }
    
    // 如果设置为默认，先取消其他绑定的默认状态
    if (is_default !== undefined && is_default) {
      await ToolModelBinding.updateMany(
        { tool_id: binding.tool_id, _id: { $ne: binding_id }, is_default: true },
        { $set: { is_default: false } }
      );
    }
    
    const updateData = {
      updated_by,
      updated_at: new Date()
    };
    
    if (is_default !== undefined) updateData.is_default = is_default;
    if (quality_levels !== undefined) updateData.quality_levels = Array.isArray(quality_levels) ? quality_levels : []; // 向后兼容
    if (quality_version !== undefined) {
      // 处理空字符串或无效值，转换为 null
      if (quality_version === '' || quality_version === null || quality_version === undefined) {
        updateData.quality_version = null;
      } else if (quality_version === '标准版' || quality_version === '高清版') {
        updateData.quality_version = quality_version;
      } else {
        updateData.quality_version = null;
      }
    }
    if (param_conditions !== undefined) updateData.param_conditions = Array.isArray(param_conditions) ? param_conditions : [];
    if (http_config_override !== undefined) updateData.http_config_override = http_config_override;
    if (custom_params !== undefined) updateData.custom_params = custom_params;
    if (custom_http_config !== undefined) updateData.custom_http_config = custom_http_config;
    if (enabled !== undefined) updateData.enabled = enabled;
    if (tool_to_standard_param_mapping !== undefined) updateData.tool_to_standard_param_mapping = tool_to_standard_param_mapping;
    if (quality_pricing !== undefined) {
      // 如果 quality_pricing 是空对象或未定义，设为空对象；否则使用传入的值
      updateData.quality_pricing = (quality_pricing && typeof quality_pricing === 'object' && Object.keys(quality_pricing).length > 0) ? quality_pricing : {};
    }
    
    Object.assign(binding, updateData);
    await binding.save();
    
    // 清除模型配置缓存，确保更新绑定后模型列表能正确显示
    await invalidateModelCache('更新模型绑定');
    
    const populatedBinding = await ToolModelBinding.findById(binding._id)
      .populate('model_id', 'name identifier vendor model_type enabled')
      .populate('updated_by', 'username')
      .lean();
    
    res.json({
      success: true,
      message: '绑定关系更新成功',
      data: populatedBinding
    });
  } catch (error) {
    logger.error('更新绑定关系失败:', error);
    const errorResponse = createErrorResponse(error, '更新绑定关系失败');
    res.status(errorResponse.statusCode).json(errorResponse);
  }
};

/**
 * 解绑模型
 */
const unbindModelFromTool = async (req, res) => {
  try {
    const { binding_id } = req.params;
    
    const binding = await ToolModelBinding.findById(binding_id);
    if (!binding) {
      return res.status(404).json({
        success: false,
        message: '绑定关系未找到'
      });
    }
    
    // 如果是默认模型，不允许解绑（需要先设置其他模型为默认）
    if (binding.is_default) {
      return res.status(400).json({
        success: false,
        message: '无法解绑默认模型，请先设置其他模型为默认'
      });
    }
    
    await ToolModelBinding.findByIdAndDelete(binding_id);
    
    // 清除模型配置缓存，确保解绑后模型列表能正确显示
    await invalidateModelCache('解绑模型');
    
    res.json({
      success: true,
      message: '模型解绑成功'
    });
  } catch (error) {
    logger.error('解绑模型失败:', error);
    const errorResponse = createErrorResponse(error, '解绑模型失败');
    res.status(errorResponse.statusCode).json(errorResponse);
  }
};

/**
 * 切换默认模型
 */
const setDefaultModel = async (req, res) => {
  try {
    const { binding_id } = req.params;
    
    const binding = await ToolModelBinding.findById(binding_id);
    if (!binding) {
      return res.status(404).json({
        success: false,
        message: '绑定关系未找到'
      });
    }
    
    if (!binding.enabled) {
      return res.status(400).json({
        success: false,
        message: '无法设置非启用状态的绑定为默认'
      });
    }
    
    // 取消该工具下其他绑定的默认状态
    await ToolModelBinding.updateMany(
      { tool_id: binding.tool_id, _id: { $ne: binding_id } },
      { $set: { is_default: false } }
    );
    
    // 设置当前绑定为默认
    binding.is_default = true;
    binding.updated_by = req.user.id;
    await binding.save();
    
    // 清除模型配置缓存，确保设置默认模型后模型列表能正确显示
    await invalidateModelCache('设置默认模型');
    
    res.json({
      success: true,
      message: '默认模型设置成功'
    });
  } catch (error) {
    logger.error('设置默认模型失败:', error);
    const errorResponse = createErrorResponse(error, '设置默认模型失败');
    res.status(errorResponse.statusCode).json(errorResponse);
  }
};

module.exports = {
  getToolModelBindings,
  bindModelToTool,
  updateToolModelBinding,
  unbindModelFromTool,
  setDefaultModel
};

