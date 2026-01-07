const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const mongoose = require('mongoose');
const { authenticateToken } = require('../middleware/auth');
const { validate, schemas } = require('../middleware/validation');
const { aiGenerationLimiter } = require('../middleware/rateLimiter');
const { generateWithTool, getPaginatedHistory, getGenerationStats, getHistoryRecord } = require('../services/aiGenerationService');

// 配置临时文件存储目录（按用户ID隔离）
const getTempUploadDir = (userId) => {
  const now = new Date();
  const dateDir = now.toISOString().slice(0, 10).replace(/-/g, ''); // YYYYMMDD格式
  
  const baseDir = process.env.NODE_ENV === 'production'
    ? '/www/wwwroot/naodong-backend/uploads/temp'
    : path.join(__dirname, '..', 'uploads', 'temp');
  
  // 按用户ID分目录存储，确保用户间文件隔离
  // 格式：uploads/temp/用户ID/YYYYMMDD/
  const userDir = userId ? userId.toString() : 'anonymous';
  const dateDirPath = path.join(baseDir, userDir, dateDir);
  
  // 确保目录存在
  if (!fs.existsSync(dateDirPath)) {
    fs.mkdirSync(dateDirPath, { recursive: true });
  }
  
  return dateDirPath;
};

// 使用 diskStorage 替代 memoryStorage，避免高并发下的 OOM 风险
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    try {
      // 从请求中获取用户ID（在 authenticateToken 中间件后，req.user 已存在）
      const userId = req.user?.id || req.user?._id || null;
      const uploadDir = getTempUploadDir(userId);
      cb(null, uploadDir);
    } catch (error) {
      cb(error);
    }
  },
  filename: (req, file, cb) => {
    // 生成安全的随机文件名：使用crypto生成32字节随机字符串（base64编码后约44字符）
    // 移除base64编码中的特殊字符（+、/、=），只保留字母数字，确保文件名安全
    const randomBytes = crypto.randomBytes(32);
    const randomString = randomBytes.toString('base64')
      .replace(/\+/g, '')  // 移除+
      .replace(/\//g, '')  // 移除/
      .replace(/=/g, '')   // 移除=
      .substring(0, 48);    // 取前48个字符（32字节base64编码后约44字符，取48确保足够长）
    
    // 优先使用原始文件名的扩展名，保持原始格式（.jpg、.jpeg、.png、.webp）
    let ext = path.extname(file.originalname).toLowerCase();
    
    // 如果原始文件名没有扩展名，根据 MIME 类型推断扩展名
    if (!ext || ext === '') {
      const mimeToExt = {
        'image/jpeg': '.jpg',
        'image/jpg': '.jpg',
        'image/png': '.png',
        'image/webp': '.webp'
      };
      ext = mimeToExt[file.mimetype] || '.jpg'; // 如果无法识别，默认使用 .jpg
    }
    
    // 确保扩展名格式正确（必须以点开头）
    if (!ext.startsWith('.')) {
      ext = '.' + ext;
    }
    
    // 文件名格式：upload_随机字符串.扩展名（保持原始格式，不进行任何转换）
    const fileName = `upload_${randomString}${ext}`;
    cb(null, fileName);
  }
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB
    files: 4
  },
  fileFilter: (_req, file, cb) => {
    // 同时支持 image/jpeg 和 image/jpg（虽然 image/jpg 不是标准MIME类型，但某些浏览器可能发送）
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('只支持 JPEG, PNG, WebP 格式的图片'));
    }
  }
});

const isValidObjectId = (value) => mongoose.Types.ObjectId.isValid(value);

router.post(
  '/generate/:toolKey',
  authenticateToken,
  aiGenerationLimiter,
  upload.array('images', 4),
  async (req, res) => {
    // AI生成结果禁用缓存
    res.set('Cache-Control', 'no-store');
    try {
      const { toolKey } = req.params;
      const userId = req.user?.id || req.user?._id;

      // 验证 toolKey 是否存在
      if (!toolKey || toolKey.trim() === '') {
        return res.status(400).json({ 
          success: false, 
          error: '工具标识符不能为空' 
        });
      }

      if (!userId || !isValidObjectId(userId)) {
        return res.status(400).json({ success: false, error: '无法识别用户身份' });
      }

      // 检查用户状态
      const user = req.user;
      if (!user.is_active) {
        return res.status(403).json({
          success: false,
          error: '账户已被封禁，无法使用生图服务',
          code: 'ACCOUNT_BANNED'
        });
      }

      // 不再检查订阅等级，只检查积分是否充足

      // 图片验证需要根据工具配置进行，不同工具有不同要求
      // 例如：漫画插画等纯文本生成工具不需要图片
      // 这个验证移到 aiGenerationService 中根据工具配置进行

      // 记录上传文件信息（已取消压缩策略，直接使用原始图片）

      // 解析前端发送的字符串化的options和metadata
      let parsedBody = { ...req.body };
      
      // 解析options字符串
      if (typeof req.body.options === 'string') {
        try {
          parsedBody.options = JSON.parse(req.body.options);
        } catch (error) {
          console.warn('解析options失败，使用默认值:', error);
          parsedBody.options = {};
        }
      }
      
      // 解析metadata字符串
      if (typeof req.body.metadata === 'string') {
        try {
          parsedBody.metadata = JSON.parse(req.body.metadata);
        } catch (error) {
          console.warn('解析metadata失败，使用空对象:', error);
          parsedBody.metadata = {};
        }
      }

      const bodyValidation = schemas.aiGenerate.validate(parsedBody || {}, { abortEarly: false, stripUnknown: false ,allowUnknown: true});
      if (bodyValidation.error) {
        return res.status(400).json({
          success: false,
          error: bodyValidation.error.details.map((detail) => detail.message).join(', ')
        });
      }

      // 向后兼容：如果 options 中有 quantity 但没有 n，将 quantity 转换为 n
      if (bodyValidation.value.options) {
        if (bodyValidation.value.options.quantity !== undefined && bodyValidation.value.options.n === undefined) {
          bodyValidation.value.options.n = bodyValidation.value.options.quantity;
        }
      }

      // 根据工具类型验证n值的范围
      if (bodyValidation.value.options?.n !== undefined) {
        const nValue = parseInt(bodyValidation.value.options.n);
        // 模特换姿工具支持1、2、4张
        if (toolKey === 'model-pose-change') {
          if (![1, 2, 4].includes(nValue)) {
            return res.status(400).json({
              success: false,
              error: `模特换姿工具只支持生成1、2、4张图片，当前选择：${nValue}张`
            });
          }
        } else {
          // 其他工具默认只支持1张
          if (nValue > 1) {
            return res.status(400).json({
              success: false,
              error: `该工具只支持生成1张图片，当前选择：${nValue}张`
            });
          }
        }
      }

      // 保持options和metadata为对象，不要转换为字符串
      const serviceResult = await generateWithTool({
        toolKey,
        userId,
        body: bodyValidation.value,
        files: req.files
      });

      // 🔒 优化：输出返回给前端的响应日志（开发环境）
      if (process.env.NODE_ENV === 'development') {
        console.log('📤 [返回前端] 准备返回响应:', {
          success: true,
          imagesCount: serviceResult.result.images?.length || 0,
          images: serviceResult.result.images?.map(img => ({
            url: img.url?.substring(0, 100) || 'null',
            public_url: img.public_url?.substring(0, 100) || 'null',
            hasFilePath: !!img.file_path,
            fileName: img.file_name || 'null'
          })) || [],
          creditsUsed: serviceResult.creditsUsed,
          toolKey: toolKey
        });
      }

      res.json({
        success: true,
        data: {
          images: serviceResult.result.images,
          text_outputs: serviceResult.result.text_outputs,
          timing_ms: serviceResult.result.timing_ms,
          tool: {
            id: toolKey,
            name: serviceResult.tool.name,
            creditCost: serviceResult.tool.credit_cost
          },
          credits_used: serviceResult.creditsUsed
        }
      });
    } catch (error) {
      const toolKey = req.params?.toolKey || '未知工具';
      const userId = req.user?.id || req.user?._id || '未知用户';
      
      console.error('❌ AI生成失败:', {
        message: error.message,
        stack: error.stack,
        code: error.code,
        status: error.response?.status,
        statusText: error.response?.statusText,
        data: error.response?.data,
        toolKey,
        userId
      });
      
      // 更详细的错误信息
      let errorMessage = error.message || '生成失败，请稍后重试';
      let statusCode = 500;
      
      if (error.code === 'ECONNABORTED') {
        errorMessage = '请求超时，请尝试使用更小的图片或稍后重试';
      } else if (error.response?.status === 413) {
        errorMessage = '图片太大，请使用更小的图片';
        statusCode = 413;
      } else if (error.response?.status === 401 || error.response?.status === 403) {
        errorMessage = 'API密钥验证失败，请联系管理员检查配置';
        statusCode = error.response.status;
      } else if (error.response?.status === 429) {
        errorMessage = '请求过于频繁，请稍后再试';
        statusCode = 429;
      } else if (error.message?.includes('积分不足')) {
        statusCode = 402;
      } else if (error.message?.includes('账户已被封禁')) {
        statusCode = 403;
      } else if (error.message?.includes('用户不存在')) {
        statusCode = 404;
      }
      
      res.status(statusCode).json({
        success: false,
        error: errorMessage,
        code: error.code,
        details: process.env.NODE_ENV === 'development' ? error.stack : undefined
      });
    }
  }
);

router.get('/health', async (_req, res) => {
  res.json({ success: true, status: 'ok', message: 'AI生成服务正常运行' });
});

// 预览接口（不实际生成，仅返回预览数据，所有用户可用）
router.post(
  '/preview/:toolKey',
  authenticateToken,
  upload.array('images', 4),
  async (req, res) => {
    try {
      const { toolKey } = req.params;
      const userId = req.user?.id || req.user?._id;

      if (!userId || !isValidObjectId(userId)) {
        return res.status(400).json({ success: false, error: '无法识别用户身份' });
      }

      // 检查用户状态
      const user = req.user;
      if (!user.is_active) {
        return res.status(403).json({
          success: false,
          error: '账户已被封禁，无法使用预览功能',
          code: 'ACCOUNT_BANNED'
        });
      }

      // 预览功能对所有用户开放
      // 但只返回模拟数据，不实际生成
      if (!req.files || req.files.length === 0) {
        return res.status(400).json({ success: false, error: '请至少上传一张图片用于预览' });
      }
      
      // 已取消压缩策略，直接使用原始图片

      // 返回预览数据（不实际生成）
      res.json({
        success: true,
        data: {
          preview: true,
          message: '这是预览模式，实际生成需要有足够积分',
          tool: {
            id: toolKey,
            name: '预览工具'
          },
          images: req.files.map((file, index) => ({
            index,
            file_name: file.originalname,
            size: file.size,
            mime_type: file.mimetype,
            preview_note: '预览模式：订阅套餐后可生成实际图片'
          }))
        }
      });
    } catch (error) {
      console.error('预览失败:', error);
      res.status(500).json({
        success: false,
        error: error.message || '预览失败，请稍后重试'
      });
    }
  }
);

router.get(
  '/history',
  authenticateToken,
  validate(schemas.generateHistoryQuery, 'query'),
  async (req, res) => {
    // AI生成历史禁用缓存
    res.set('Cache-Control', 'no-store');
    try {
      const queryUserId = req.userType === 'admin' && req.query.userId && isValidObjectId(req.query.userId)
        ? req.query.userId
        : req.user._id;

      const CacheService = require('../services/cacheService');
      const cacheKey = {
        userId: queryUserId.toString(),
        page: req.query.page || 1,
        limit: req.query.limit || 20,
        toolId: req.query.toolId || '',
        status: req.query.status || '',
        days: req.query.days || ''
      };

      const history = await CacheService.getUserGenerationHistory(
        queryUserId.toString(),
        cacheKey,
        async () => {
          return await getPaginatedHistory({
            userId: queryUserId,
            page: req.query.page,
            limit: req.query.limit,
            toolId: req.query.toolId,
            status: req.query.status,
            days: req.query.days,
            includeAdminView: req.userType === 'admin'
          });
        }
      );

      res.json({ success: true, data: history });
    } catch (error) {
      console.error('获取生成历史失败:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  }
);

router.get(
  '/history/:recordId',
  authenticateToken,
  validate(schemas.generationIdParam, 'params'),
  async (req, res) => {
    try {
      const record = await getHistoryRecord({
        recordId: req.params.recordId,
        userId: req.userType === 'admin' ? null : req.user._id
      });

      if (!record) {
        return res.status(404).json({ success: false, error: '记录不存在' });
      }

      res.json({ success: true, data: record });
    } catch (error) {
      console.error('获取生成记录失败:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  }
);

router.delete(
  '/history/:recordId',
  authenticateToken,
  validate(schemas.generationIdParam, 'params'),
  async (req, res) => {
    try {
      const isAdmin = req.userType === 'admin';
      const removed = await getHistoryRecord({
        recordId: req.params.recordId,
        userId: isAdmin ? null : req.user._id,
        remove: true
      });

      if (!removed) {
        return res.status(404).json({ success: false, error: '记录不存在' });
      }

      res.json({ success: true, message: '记录已删除' });
    } catch (error) {
      console.error('删除生成记录失败:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  }
);

router.get(
  '/stats',
  authenticateToken,
  async (req, res) => {
    try {
      const stats = await getGenerationStats({
        userId: req.userType === 'admin' ? null : req.user._id,
        includeAdminView: req.userType === 'admin'
      });

      res.json({ success: true, data: stats });
    } catch (error) {
      console.error('获取生成统计失败:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  }
);

// 获取用户任务列表（用于侧边栏显示，返回最近的任务）
router.get(
  '/tasks',
  authenticateToken,
  async (req, res) => {
    // 轮询接口禁用缓存
    res.set('Cache-Control', 'no-store');
    try {
      const CacheService = require('../services/cacheService');
      const userId = req.user._id.toString();
      const limit = parseInt(req.query.limit) || 50; // 默认返回最近50个任务

      const tasks = await CacheService.getUserTaskList(
        userId,
        async () => {
          // 从数据库获取最近的任务
          const history = await getPaginatedHistory({
            userId: req.user._id,
            page: 1,
            limit: limit,
            status: 'completed',
            includeAdminView: false
          });

          // 转换为任务列表格式，优先从Redis缓存获取图片
          const CacheService = require('../services/cacheService');
          const tasks = await Promise.all(
            history.records.map(async (record) => {
              const taskId = record._id.toString();
              // 优先从Redis缓存获取图片
              let resultImage = await CacheService.getCachedImage(taskId);
              
              // 如果缓存中没有，使用数据库中的URL或data_url
              if (!resultImage) {
                resultImage = record.output_data?.images?.[0]?.data_url ||
                             record.output_data?.images?.[0]?.public_url || '';
              }
              
              return {
                id: taskId,
                toolId: record.tool_key,
                toolName: record.tool_id?.name || record.tool_key,
                resultImage: resultImage,
                resultImageUrl: record.output_data?.images?.[0]?.public_url || '',
                createdAt: record.created_at,
                creditsCost: record.credits_used || 0,
                status: record.status,
                metadata: record.metadata || {}
              };
            })
          );
          
          return tasks;
        }
      );

      // 如果缓存中的数据不足，只返回请求的数量
      const limitedTasks = tasks.slice(0, limit);

      res.json({ success: true, data: { tasks: limitedTasks } });
    } catch (error) {
      console.error('获取任务列表失败:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  }
);

router.use((error, _req, res, _next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ success: false, error: '文件大小超过限制（最大10MB）' });
    }
    if (error.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({ success: false, error: '文件数量超过限制（最多4个）' });
    }
  }

  res.status(500).json({ success: false, error: error.message });
});

module.exports = router;