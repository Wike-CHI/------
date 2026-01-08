const multer = require('multer');
const path = require('path');
const fs = require('fs').promises;
const { authenticateToken, requireAdmin } = require('../middleware/auth');

// 配置multer用于图片上传
// 【生产环境替换】上传目录路径：
// 开发环境：../uploads/images (相对于 controllers 目录，即 kairos-backend/uploads/images)
// 生产环境：/www/wwwroot/kairos-backend/uploads/images
// 如需修改，请同时更新：
// 1. server.js 中的静态文件服务路径
// 2. nginx.conf 中的 /uploads/ location 配置
const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    // 开发环境路径（相对路径）
    const uploadDir = path.join(__dirname, '../uploads/images');
    // 【生产环境替换】如需使用绝对路径，取消下面的注释并注释上面的行
    // const uploadDir = '/www/wwwroot/kairos-backend/uploads/images';
    try {
      await fs.mkdir(uploadDir, { recursive: true });
      cb(null, uploadDir);
    } catch (error) {
      cb(error);
    }
  },
  filename: (req, file, cb) => {
    // 生成唯一文件名：时间戳 + 随机字符串 + 原始扩展名
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    // 根据文件类型使用不同的前缀
    const prefix = file.mimetype.startsWith('video/') ? 'video' : 'image';
    cb(null, `${prefix}-${uniqueSuffix}${ext}`);
  }
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB (支持视频文件)
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = [
      // 图片类型
      'image/jpeg', 
      'image/jpg', 
      'image/png', 
      'image/webp',
      // 视频类型
      'video/mp4',
      'video/webm',
      'video/ogg',
      'video/quicktime' // .mov
    ];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('只支持 JPG、PNG、WebP 格式的图片，或 MP4、WebM、OGG 格式的视频'), false);
    }
  }
});

// 上传图片/视频（管理员接口）
const uploadImage = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: '请选择要上传的文件'
      });
    }

    // 生成文件URL（相对于uploads目录）
    // 【生产环境替换】URL路径格式：
    // 开发环境：/uploads/images/${filename} (通过 server.js 的静态服务提供)
    // 生产环境：/uploads/images/${filename} (通过 nginx 的 /uploads/ location 提供)
    // 前端访问：如果使用相对路径，前端会添加 VITE_API_URL 前缀
    // 生产环境前端 VITE_API_URL 应设置为：https://kairos.xingjuai.icu
    const fileUrl = `/uploads/images/${req.file.filename}`;
    const filePath = req.file.path;
    
    // 验证路径一致性：确保 URL 中的文件名与实际文件名一致
    const expectedUrl = `/uploads/images/${req.file.filename}`;
    if (fileUrl !== expectedUrl) {
      console.warn('⚠️ 文件URL与文件名不一致:', {
        fileUrl,
        expectedUrl,
        filename: req.file.filename
      });
    }
    
    // 验证文件是否真实存在
    try {
      const fs = require('fs');
      if (!fs.existsSync(filePath)) {
        console.error('❌ 上传的文件不存在:', filePath);
        return res.status(500).json({
          success: false,
          message: '文件保存失败：文件不存在'
        });
      }
    } catch (error) {
      console.error('❌ 验证文件存在性失败:', error);
    }

    const fileType = req.file.mimetype.startsWith('video/') ? '视频' : '图片';
    
    res.json({
      success: true,
      message: `${fileType}上传成功`,
      data: {
        files: [{
          url: fileUrl,
          file_path: filePath,
          filename: req.file.filename,
          originalname: req.file.originalname,
          mimetype: req.file.mimetype,
          size: req.file.size
        }]
      }
    });
  } catch (error) {
    console.error('Upload file error:', error);
    res.status(500).json({
      success: false,
      message: '文件上传失败: ' + error.message
    });
  }
};

// 上传文件（通用接口）
const uploadFile = async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        success: false,
        message: '请选择要上传的文件'
      });
    }

    const files = req.files.map(file => ({
      url: `/uploads/files/${file.filename}`,
      file_path: file.path,
      filename: file.filename,
      originalname: file.originalname,
      mimetype: file.mimetype,
      size: file.size
    }));

    res.json({
      success: true,
      message: '文件上传成功',
      data: {
        files: files
      }
    });
  } catch (error) {
    console.error('Upload file error:', error);
    res.status(500).json({
      success: false,
      message: '文件上传失败: ' + error.message
    });
  }
};

// 获取网站资源（Favicon、Logo等，允许直接访问）
const getSiteResource = async (req, res) => {
  try {
    const { filename } = req.params;
    
    // 验证文件名格式（防止路径遍历攻击）
    if (!filename || filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
      return res.status(400).json({
        success: false,
        message: '无效的文件名'
      });
    }
    
    // 验证文件扩展名（只允许图片格式）
    const allowedExtensions = ['.jpg', '.jpeg', '.png', '.webp', '.ico', '.svg'];
    const ext = path.extname(filename).toLowerCase();
    if (!allowedExtensions.includes(ext)) {
      return res.status(400).json({
        success: false,
        message: '不支持的文件格式'
      });
    }
    
    // 检查文件是否存在
    const uploadDir = path.join(__dirname, '../uploads/images');
    const filePath = path.join(uploadDir, filename);
    
    // 验证文件路径在允许的目录内（防止路径遍历）
    const normalizedPath = path.normalize(filePath);
    const normalizedDir = path.normalize(uploadDir);
    if (!normalizedPath.startsWith(normalizedDir)) {
      return res.status(403).json({
        success: false,
        message: '访问被拒绝'
      });
    }
    
    // 检查文件是否存在
    const fs = require('fs');
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({
        success: false,
        message: '文件不存在'
      });
    }
    
    // 根据文件扩展名设置 Content-Type
    const contentTypeMap = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
      '.ico': 'image/x-icon',
      '.svg': 'image/svg+xml'
    };
    const contentType = contentTypeMap[ext] || 'image/png';
    
    // 返回文件（Favicon 和 Logo 允许直接访问，不需要验证 Referer）
    res.sendFile(filePath, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=86400', // 缓存1天
      }
    });
  } catch (error) {
    console.error('Get site resource error:', error);
    res.status(500).json({
      success: false,
      message: '获取网站资源失败: ' + error.message
    });
  }
};

// 获取占位图（带验证，禁止直接访问）
const getPlaceholderImage = async (req, res) => {
  try {
    const { filename } = req.params;
    
    // 验证文件名格式（防止路径遍历攻击）
    if (!filename || filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
      return res.status(400).json({
        success: false,
        message: '无效的文件名'
      });
    }
    
    // 验证文件扩展名（只允许图片格式）
    const allowedExtensions = ['.jpg', '.jpeg', '.png', '.webp'];
    const ext = path.extname(filename).toLowerCase();
    if (!allowedExtensions.includes(ext)) {
      return res.status(400).json({
        success: false,
        message: '不支持的文件格式'
      });
    }
    
    // 检查文件是否存在
    const uploadDir = path.join(__dirname, '../uploads/images');
    const filePath = path.join(uploadDir, filename);
    
    // 验证文件路径在允许的目录内（防止路径遍历）
    const normalizedPath = path.normalize(filePath);
    const normalizedDir = path.normalize(uploadDir);
    if (!normalizedPath.startsWith(normalizedDir)) {
      return res.status(403).json({
        success: false,
        message: '访问被拒绝'
      });
    }
    
    // 检查文件是否存在
    const fs = require('fs');
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({
        success: false,
        message: '文件不存在'
      });
    }
    
    // 验证请求来源（检查 Referer 或 Origin）
    const referer = req.get('Referer') || req.get('Origin') || '';
    const allowedDomains = [
      'kairos.xingjuai.icu',
      'admin.kairos.xingjuai.icu',
      'www.kairos.xingjuai.icu',
      'localhost',
      '127.0.0.1'
    ];
    
    // 如果 Referer/Origin 存在，验证是否来自允许的域名
    if (referer) {
      const isAllowed = allowedDomains.some(domain => {
        return referer.includes(domain);
      });
      
      if (!isAllowed) {
        return res.status(403).json({
          success: false,
          message: '禁止直接访问占位图'
        });
      }
    }
    
    // 设置CORS头（必须在sendFile之前）
    const origin = req.get('Origin') || req.get('Referer') || '*';
    res.set('Access-Control-Allow-Origin', origin === '*' ? '*' : origin);
    res.set('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.set('Access-Control-Expose-Headers', 'Content-Length, Content-Range');
    
    // 返回文件
    res.sendFile(filePath, {
      headers: {
        'Content-Type': `image/${ext === '.jpg' || ext === '.jpeg' ? 'jpeg' : ext.slice(1)}`,
        'Cache-Control': 'public, max-age=86400', // 缓存1天
      }
    });
  } catch (error) {
    console.error('Get placeholder image error:', error);
    res.status(500).json({
      success: false,
      message: '获取占位图失败: ' + error.message
    });
  }
};

// 导出multer中间件
const uploadSingle = upload.single('image');
const uploadMultiple = upload.array('files', 10);

module.exports = {
  uploadImage,
  uploadFile,
  uploadSingle,
  uploadMultiple,
  getSiteResource,
  getPlaceholderImage
};

