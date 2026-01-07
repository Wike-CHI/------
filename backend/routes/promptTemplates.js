const express = require('express');
const router = express.Router();
const promptTemplateController = require('../controllers/promptTemplateController');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

// 获取模板库列表
router.get('/', authenticateToken, requireAdmin, promptTemplateController.getTemplates);

// 获取模板详情
router.get('/:id', authenticateToken, requireAdmin, promptTemplateController.getTemplateById);

// 创建模板
router.post('/', authenticateToken, requireAdmin, promptTemplateController.createTemplate);

// 更新模板
router.put('/:id', authenticateToken, requireAdmin, promptTemplateController.updateTemplate);

// 删除模板
router.delete('/:id', authenticateToken, requireAdmin, promptTemplateController.deleteTemplate);

// 应用模板到工具
router.post('/:templateId/apply', authenticateToken, requireAdmin, promptTemplateController.applyTemplate);

// 获取分类和风格列表
router.get('/meta/categories', authenticateToken, requireAdmin, promptTemplateController.getCategories);

module.exports = router;

