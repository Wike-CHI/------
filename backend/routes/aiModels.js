const express = require('express');
const router = express.Router();
const aiModelController = require('../controllers/aiModelController');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

// 获取AI模型列表（管理员）
router.get('/', authenticateToken, requireAdmin, aiModelController.getAiModels);

// 获取单个AI模型详情（管理员）
router.get('/:id', authenticateToken, requireAdmin, aiModelController.getAiModelById);

// 创建AI模型（管理员）
router.post('/', authenticateToken, requireAdmin, aiModelController.createAiModel);

// 更新AI模型（管理员）
router.put('/:id', authenticateToken, requireAdmin, aiModelController.updateAiModel);

// 删除AI模型（管理员）
router.delete('/:id', authenticateToken, requireAdmin, aiModelController.deleteAiModel);

// 获取厂商列表（管理员）
router.get('/meta/vendors', authenticateToken, requireAdmin, aiModelController.getVendors);

// 获取模型统计（管理员）
router.get('/meta/stats', authenticateToken, requireAdmin, aiModelController.getModelStats);

// 获取模板预设（管理员）
router.get('/meta/template-presets', authenticateToken, requireAdmin, aiModelController.getTemplatePresets);

// 获取工具绑定的模型列表（管理员）
router.get('/tool/:tool_id/bindings', authenticateToken, requireAdmin, aiModelController.getToolModelBindings);

// 为工具绑定模型（管理员）
router.post('/tool/:tool_id/bind', authenticateToken, requireAdmin, aiModelController.bindModelToTool);

// 更新工具模型绑定（管理员）
router.put('/binding/:binding_id', authenticateToken, requireAdmin, aiModelController.updateToolModelBinding);

// 解绑模型（管理员）
router.delete('/binding/:binding_id', authenticateToken, requireAdmin, aiModelController.unbindModelFromTool);

// 设置默认模型（管理员）
router.post('/binding/:binding_id/set-default', authenticateToken, requireAdmin, aiModelController.setDefaultModel);

module.exports = router;

