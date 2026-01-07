/**
 * 管理员在线用户路由
 */

const express = require('express');
const router = express.Router();
const onlineController = require('../../controllers/onlineController');
const { authenticateToken, requireAdmin } = require('../../middleware/auth');

// 获取在线用户统计
router.get('/stats', authenticateToken, requireAdmin, onlineController.getOnlineStats);

// 获取在线用户列表
router.get('/', authenticateToken, requireAdmin, onlineController.getOnlineUsers);

module.exports = router;

