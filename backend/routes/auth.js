const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const onlineController = require('../controllers/onlineController');
const { validate, schemas } = require('../middleware/validation');
const { authenticateToken, optionalAuth } = require('../middleware/auth');
const { loginLimiter, registerLimiter, passwordResetLimiter, captchaLimiter } = require('../middleware/rateLimiter');
const { generateSubscribeQRCode, checkSubscribeStatus, generateBindWechatQRCode } = require('../controllers/wechatMpLoginController');
const { requireCSRF, getCSRFToken } = require('../middleware/csrf');

router.post('/register', registerLimiter, validate(schemas.userRegister), authController.registerUser);
router.post('/login', loginLimiter, validate(schemas.userLogin), authController.loginUser);
router.post('/admin-login', validate(schemas.adminLogin), authController.adminLogin);
router.get('/me', authenticateToken, authController.getCurrentUser);
router.post('/refresh', authController.refreshToken);
// 🔒 CSRF防护：获取CSRF Token（需要认证）
router.get('/csrf-token', authenticateToken, getCSRFToken);
// 🔒 CSRF防护：修改密码需要CSRF Token
router.post('/change-password', authenticateToken, requireCSRF, validate(schemas.changePassword), authController.changePassword);
router.post('/logout', optionalAuth, authController.logout);
router.get('/sessions', authenticateToken, authController.getSessions);
router.post('/sessions/remove', authenticateToken, authController.removeSession);
router.post('/send-sms-code', captchaLimiter, validate(schemas.sendSMSCode), authController.sendSMSCode);
router.post('/sms/send', captchaLimiter, validate(schemas.sendSMSCode), authController.sendSMSCode); 
router.post('/phone-login', loginLimiter, validate(schemas.phoneLogin), authController.phoneLogin);

// 微信公众号关注登录路由
router.get('/wechat-mp/qrcode', generateSubscribeQRCode);
router.post('/wechat-mp/qrcode', generateSubscribeQRCode);
router.get('/wechat-mp/status/:sceneId', checkSubscribeStatus);

// 已登录用户绑定微信路由
router.get('/wechat-mp/bind-qrcode', authenticateToken, generateBindWechatQRCode);
router.post('/wechat-mp/bind-qrcode', authenticateToken, generateBindWechatQRCode);
router.get('/wechat-mp/bind-status/:sceneId', authenticateToken, checkSubscribeStatus);

// 兼容前端路由（前端使用 /wechat-qrcode，保留用于兼容）
router.get('/wechat-qrcode', generateSubscribeQRCode);
router.post('/wechat-qrcode', generateSubscribeQRCode);

router.get('/check-phone', authController.checkPhoneExists);

// 🔒 新增：心跳接口（保持在线状态）
router.post('/heartbeat', authenticateToken, onlineController.heartbeat);

module.exports = router;