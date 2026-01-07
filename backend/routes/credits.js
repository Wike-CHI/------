const express = require('express');
const router = express.Router();
const creditController = require('../controllers/creditController');
const { validate, schemas } = require('../middleware/validation');
const { authenticateToken, requireAdmin, requireUserOrAdmin } = require('../middleware/auth');

// ========== 原有路由（保持兼容） ==========
// 获取积分记录列表
router.get('/', authenticateToken, validate(schemas.pagination), creditController.getCreditRecords);

// 获取积分历史（别名，兼容前端）
router.get('/history', authenticateToken, validate(schemas.pagination), creditController.getCreditRecords);

// 获取积分余额
router.get('/balance', authenticateToken, creditController.getCreditBalance);

// 管理员调整用户积分
router.post('/adjust', authenticateToken, requireAdmin, validate(schemas.adjustCredits), creditController.adjustUserCredits);

// 批量调整用户积分（管理员）
router.post('/batch-adjust', authenticateToken, requireAdmin, validate(schemas.batchAdjustCredits), creditController.batchAdjustCredits);

// 获取积分统计
router.get('/stats', authenticateToken, creditController.getCreditStats);

// 获取积分类型统计
router.get('/type-stats', authenticateToken, creditController.getCreditTypeStats);

// 获取积分排行榜
router.get('/leaderboard', authenticateToken, creditController.getCreditLeaderboard);

// 导出积分记录
router.get('/export', authenticateToken, creditController.exportCreditRecords);

// 管理员获取积分交易记录（订单记录）
router.get('/transactions', authenticateToken, requireAdmin, validate(schemas.pagination, 'query'), creditController.getCreditTransactions);

// 管理员获取所有用户积分流水（订单流水页面）
router.get('/flows', authenticateToken, requireAdmin, validate(schemas.pagination, 'query'), creditController.getAllCreditFlows);

// ========== 统一积分路由（新设计） ==========
// 注意：特定路由必须放在通用路由（/:userId）之前，避免路由冲突

// 冻结积分列表（管理员）
router.get('/frozen/list', authenticateToken, requireAdmin, validate(schemas.pagination, 'query'), creditController.getAllFrozenCredits);

// 统计
router.get('/reward/stats', authenticateToken, requireAdmin, creditController.getRewardCreditStats);
router.get('/subscription/stats', authenticateToken, requireAdmin, creditController.getSubscriptionCreditStats);

// 积分详情
router.get('/:userId/details', authenticateToken, requireUserOrAdmin, creditController.getCreditDetails);

// 奖励积分
router.get('/:userId/reward', authenticateToken, requireUserOrAdmin, creditController.getUserRewardCredits);
router.post('/:userId/reward/grant', authenticateToken, requireAdmin, creditController.grantRewardCredits);
router.post('/:userId/reward/deduct', authenticateToken, requireAdmin, creditController.deductRewardCredits);

// 订阅积分
router.get('/:userId/subscription', authenticateToken, requireUserOrAdmin, creditController.getUserSubscriptionCredits);
router.post('/:userId/subscription/grant', authenticateToken, requireAdmin, creditController.grantSubscriptionCredits);
router.post('/:userId/subscription/deduct', authenticateToken, requireAdmin, creditController.deductSubscriptionCredits);

// 冻结积分
router.get('/:userId/frozen', authenticateToken, requireUserOrAdmin, creditController.getUserFrozenCredits);
router.post('/:userId/freeze', authenticateToken, requireAdmin, creditController.freezeUserCredits);
router.post('/:userId/unfreeze', authenticateToken, requireAdmin, creditController.unfreezeUserCredits);

module.exports = router;