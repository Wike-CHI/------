const express = require('express');
const router = express.Router();
const { authenticateToken, requireAdmin } = require('../middleware/auth');
const paymentController = require('../controllers/paymentController');

/**
 * 支付相关路由
 */

// 创建支付宝订单（PC端跳转支付，需要认证）
router.post('/alipay/create', authenticateToken, paymentController.createAlipayOrder);

// 创建支付宝扫码支付订单（当面付，需要认证）
router.post('/alipay/qrcode/create', authenticateToken, paymentController.createAlipayQROrder);

// 查询支付宝交易状态（轮询查询，需要认证）
router.get('/alipay/query/:orderNo', authenticateToken, paymentController.queryAlipayTradeStatus);

// 支付宝支付回调（无需认证）
router.post('/alipay/notify', paymentController.handleAlipayNotify);

// 支付宝应用网关（用于沙箱配置，无需认证）
router.post('/alipay/gateway', paymentController.handleAlipayGateway);
router.get('/alipay/gateway', paymentController.handleAlipayGateway);

// 查询支付订单状态（需要认证）
router.get('/orders/:orderNo/status', authenticateToken, paymentController.getPaymentOrderStatus);

// 查询用户支付订单列表（需要认证）
router.get('/orders', authenticateToken, paymentController.getUserPaymentOrders);

// 管理员接口：获取所有支付订单列表
router.get('/admin/orders', authenticateToken, requireAdmin, paymentController.getAllPaymentOrders);

// 管理员接口：获取支付订单统计
router.get('/admin/stats', authenticateToken, requireAdmin, paymentController.getPaymentStats);

module.exports = router;