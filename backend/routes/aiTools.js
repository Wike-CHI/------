const express = require('express');
const router = express.Router();
const aiToolController = require('../controllers/aiToolController');
const { validate, schemas } = require('../middleware/validation');
const { authenticateToken, requireAdmin, optionalAuth } = require('../middleware/auth');

// 获取启用的AI工具列表（公开接口，前端使用）
router.get('/enabled', aiToolController.getEnabledTools);

// 获取AI工具列表（管理员接口，需要认证）
router.get('/', authenticateToken, requireAdmin, validate(schemas.pagination), aiToolController.getAITools);

// 获取AI工具详情（公开接口，支持可选认证）
router.get('/:id', optionalAuth, validate(schemas.idParam, 'params'), aiToolController.getAIToolById);

// 创建AI工具（管理员）
router.post('/', authenticateToken, requireAdmin, validate(schemas.aiTool), aiToolController.createAITool);

// 更新AI工具（管理员）
router.put('/:id', authenticateToken, requireAdmin, validate(schemas.idParam, 'params'), validate(schemas.aiTool), aiToolController.updateAITool);

// 删除AI工具（管理员）
router.delete('/:id', authenticateToken, requireAdmin, validate(schemas.idParam, 'params'), aiToolController.deleteAITool);

// 切换工具启用状态（管理员）
// 注意：不使用body验证，因为enabled可能从body或query中获取，或者使用当前状态的取反值
router.post('/:id/toggle', authenticateToken, requireAdmin, validate(schemas.idParam, 'params'), aiToolController.toggleAIToolStatus);

// 获取工具类型列表
router.get('/meta/types', aiToolController.getToolTypes);

// 获取工具分类列表
router.get('/meta/categories', aiToolController.getToolCategories);

// 获取工具统计（管理员）
router.get('/meta/stats', authenticateToken, requireAdmin, aiToolController.getToolStats);

// 测试工具可用性（管理员）
router.post('/:id/test', authenticateToken, requireAdmin, validate(schemas.idParam, 'params'), aiToolController.testToolAvailability);

// 批量操作工具（管理员）
router.post('/batch', authenticateToken, requireAdmin, validate(schemas.batchAIToolUpdate), aiToolController.batchUpdateTools);

// 预览提示词（替换占位符）
router.post('/:id/preview-prompt', authenticateToken, requireAdmin, validate(schemas.idParam, 'params'), aiToolController.previewPrompt);

// 获取硬编码的内置提示词模板（管理员）
router.get('/meta/builtin-prompts', authenticateToken, requireAdmin, aiToolController.getBuiltinPrompts);

module.exports = router;