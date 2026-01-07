/**
 * AI模型控制器统一导出入口
 * 从各个功能模块统一导出所有函数，保持向后兼容
 */

// 模型CRUD模块
const {
  getAiModels,
  getAiModelById,
  createAiModel,
  updateAiModel,
  deleteAiModel
} = require('./modelCRUD');

// 模型绑定管理模块
const {
  getToolModelBindings,
  bindModelToTool,
  updateToolModelBinding,
  unbindModelFromTool,
  setDefaultModel
} = require('./modelBinding');

// 元数据和统计模块
const {
  getVendors,
  getModelStats,
  getTemplatePresets
} = require('./modelMetadata');

// 统一导出（保持与原文件相同的导出结构）
module.exports = {
  // 模型CRUD
  getAiModels,
  getAiModelById,
  createAiModel,
  updateAiModel,
  deleteAiModel,
  
  // 模型绑定管理
  getToolModelBindings,
  bindModelToTool,
  updateToolModelBinding,
  unbindModelFromTool,
  setDefaultModel,
  
  // 元数据和统计
  getVendors,
  getModelStats,
  getTemplatePresets
};

