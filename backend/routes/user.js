/**
 * 用户个人中心相关路由
 * 提供前端个人中心所需的数据接口
 */
const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const userController = require('../controllers/userController');

// 获取当前用户的订单记录（积分消耗记录）
router.get('/orders', authenticateToken, userController.getUserOrders);

// 获取当前用户的生成作品记录
router.get('/works', authenticateToken, userController.getUserWorks);

// 绑定手机号（首次微信登录）
router.post('/bind-phone', authenticateToken, userController.bindPhone);

// 验证当前手机号（修改手机号第一步）
router.post('/verify-current-phone', authenticateToken, userController.verifyCurrentPhone);

// 更新手机号（修改手机号第二步）
router.post('/update-phone', authenticateToken, userController.updatePhone);

module.exports = router;

