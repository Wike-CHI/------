const express = require('express');
const router = express.Router();
const subscriptionController = require('../controllers/subscriptionController');
const subscriptionManagementController = require('../controllers/subscriptionManagementController');
const notificationConfigController = require('../controllers/notificationConfigController');
const { validate, schemas } = require('../middleware/validation');
const { authenticateToken, requireAdmin, optionalAuth } = require('../middleware/auth');

// 订阅管理相关接口（管理员）- 必须在动态路由之前定义
// 获取订阅管理统计信息
router.get('/admin/stats', authenticateToken, requireAdmin, subscriptionManagementController.getSubscriptionStats);

// 获取订阅即将到期7天的用户列表
router.get('/admin/expiring-users', authenticateToken, requireAdmin, subscriptionManagementController.getExpiringUsers);

// 获取冻结积分7天即将清理的用户列表
router.get('/admin/frozen-credits-expiring', authenticateToken, requireAdmin, subscriptionManagementController.getUsersWithExpiringFrozenCredits);

// 定时任务管理
router.post('/admin/scheduled-task', authenticateToken, requireAdmin, subscriptionManagementController.manageScheduledTask);

// 批量发送订阅到期通知
router.post('/admin/notify-expiry', authenticateToken, requireAdmin, subscriptionManagementController.sendExpiryNotifications);

// 批量发送冻结积分清理通知
router.post('/admin/notify-credit-freeze', authenticateToken, requireAdmin, subscriptionManagementController.sendCreditFreezeNotifications);

// 清理单个用户的冻结积分
router.post('/admin/clean-user-frozen-credits/:userId', authenticateToken, requireAdmin, subscriptionManagementController.cleanUserFrozenCredits);

// 通知配置管理
router.get('/admin/notification-config', authenticateToken, requireAdmin, notificationConfigController.getNotificationConfig);
router.put('/admin/notification-config', authenticateToken, requireAdmin, notificationConfigController.updateNotificationConfig);

// 获取订阅套餐列表（公开接口）
router.get('/plans', optionalAuth, subscriptionController.getSubscriptionPlans);

// 创建订阅套餐（管理员）
router.post('/plans', authenticateToken, requireAdmin, validate(schemas.subscriptionPlan), subscriptionController.createSubscriptionPlan);

// 更新订阅套餐（管理员）
// 注意：id从URL参数获取，不需要在请求体中
router.put('/plans/:id', authenticateToken, requireAdmin, validate(schemas.idParam, 'params'), validate(schemas.subscriptionPlan, 'body'), subscriptionController.updateSubscriptionPlan);

// 删除订阅套餐（管理员）
router.delete('/plans/:id', authenticateToken, requireAdmin, validate(schemas.idParam, 'params'), subscriptionController.deleteSubscriptionPlan);

// 获取当前用户订阅信息
router.get('/current', authenticateToken, subscriptionController.getCurrentUserSubscription);

// 获取即将到期的订阅（管理员）
router.get('/meta/expiring', authenticateToken, requireAdmin, subscriptionController.getExpiringSubscriptions);

// 批量操作订阅（管理员）
router.post('/batch', authenticateToken, requireAdmin, validate(schemas.batchSubscriptionUpdate), subscriptionController.batchUpdateSubscriptions);

// 创建订阅
router.post('/', authenticateToken, validate(schemas.createSubscription), subscriptionController.createSubscription);

// 取消订阅（动态路由，必须在最后）
router.post('/:id/cancel', authenticateToken, validate(schemas.idParam), subscriptionController.cancelSubscription);

// 续费订阅（动态路由，必须在最后）
router.post('/:id/renew', authenticateToken, validate(schemas.idParam), validate(schemas.renewSubscription), subscriptionController.renewSubscription);

module.exports = router;