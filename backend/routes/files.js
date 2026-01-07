const express = require('express');
const router = express.Router();
const fileController = require('../controllers/fileController');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

// 上传图片（管理员接口）
router.post(
  '/upload/image',
  authenticateToken,
  requireAdmin,
  fileController.uploadSingle,
  fileController.uploadImage
);

// 上传文件（管理员接口）
router.post(
  '/upload',
  authenticateToken,
  requireAdmin,
  fileController.uploadMultiple,
  fileController.uploadFile
);

// 获取网站资源（Favicon、Logo等，允许直接访问）
// 注意：这个接口不需要认证，允许直接访问
router.get('/site-resource/:filename', fileController.getSiteResource);

// 获取占位图（带验证，禁止直接访问）
// 注意：这个接口不需要认证，但会验证 Referer/Origin
router.get('/placeholder/:filename', fileController.getPlaceholderImage);

module.exports = router;

