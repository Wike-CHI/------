const express = require('express');
const router = express.Router();
const referralController = require('../controllers/referralController');
const { authenticateToken } = require('../middleware/auth');

// 获取当前用户的推广码（简化接口）
router.get('/my-referral-code', authenticateToken, referralController.getMyReferralCode);

// 获取用户推广数据
router.get('/user/:userId', authenticateToken, referralController.getUserReferralData);

// 获取推广列表
router.get('/list/:userId', authenticateToken, referralController.getReferralList);

// 获取推广积分记录
router.get('/credits/:userId', authenticateToken, referralController.getReferralCredits);

// 验证推广码（公开接口）
router.post('/code/validate', referralController.validateCode);

module.exports = router;

