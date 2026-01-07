const express = require('express');
const router = express.Router();
const promptVersionController = require('../controllers/promptVersionController');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

// 获取工具的所有版本历史
router.get('/tool/:toolId', authenticateToken, requireAdmin, promptVersionController.getVersions);

// 获取指定版本详情
router.get('/:versionId', authenticateToken, requireAdmin, promptVersionController.getVersionById);

// 创建新版本
router.post('/tool/:toolId', authenticateToken, requireAdmin, promptVersionController.createVersion);

// 回滚到指定版本
router.post('/tool/:toolId/rollback', authenticateToken, requireAdmin, promptVersionController.rollbackVersion);

// 比较两个版本
router.get('/tool/:toolId/compare', authenticateToken, requireAdmin, promptVersionController.compareVersions);

module.exports = router;

