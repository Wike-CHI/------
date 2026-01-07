const express = require('express');
const router = express.Router();
const referralAdminController = require('../../controllers/admin/referralAdminController');
const { authenticateToken, requireAdmin } = require('../../middleware/auth');

// 所有管理接口都需要管理员认证
router.use(authenticateToken);
router.use(requireAdmin);

// 数据概览
router.get('/overview', referralAdminController.getOverview);

// 推广关系列表
router.get('/list', referralAdminController.getReferralList);

// 邀请记录详细列表
router.get('/invite-records', referralAdminController.getInviteRecords);

// 推广排行榜
router.get('/top-referrers', referralAdminController.getTopReferrers);

// 用户推广详情
router.get('/user/:userId', referralAdminController.getUserReferralDetail);

// 删除推广关系
router.delete('/relation/:userId', referralAdminController.deleteReferralRelation);

// 图表数据
router.get('/chart-data', referralAdminController.getChartData);

module.exports = router;

