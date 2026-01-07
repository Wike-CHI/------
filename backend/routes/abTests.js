const express = require('express');
const router = express.Router();
const abTestController = require('../controllers/abTestController');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

// 获取工具的A/B测试列表
router.get('/tool/:toolId', authenticateToken, requireAdmin, abTestController.getTests);

// 获取测试详情
router.get('/:testId', authenticateToken, requireAdmin, abTestController.getTestById);

// 创建A/B测试
router.post('/tool/:toolId', authenticateToken, requireAdmin, abTestController.createTest);

// 开始测试
router.post('/:testId/start', authenticateToken, requireAdmin, abTestController.startTest);

// 结束测试
router.post('/:testId/complete', authenticateToken, requireAdmin, abTestController.completeTest);

// 暂停测试
router.post('/:testId/pause', authenticateToken, requireAdmin, abTestController.pauseTest);

// 获取测试统计
router.get('/:testId/stats', authenticateToken, requireAdmin, abTestController.getTestStats);

module.exports = router;

