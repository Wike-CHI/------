// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '.env') });
const path = require('path');
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const mongoose = require('mongoose');
const logger = require('./utils/logger');
const connectDB = require('./config/database');
const { initializeModels } = require('./startup/initializeModels');
const seedToolPresets = require('./startup/seedToolPresets');
const { responseMiddleware } = require('./middleware/dataNormalization');
const { validate } = require('./middleware/dataValidation');
const { startCleanupTask } = require('./utils/cleanupTempFiles');

const app = express();
// 端口配置：优先使用 USED_PORT（来自端口检测脚本），否则使用 PORT 环境变量
const PORT = parseInt(process.env.USED_PORT || process.env.PORT || '10015', 10);

const FRONTEND_ORIGINS = [
  process.env.FRONTEND_URL,
  process.env.ADMIN_URL,
  // 生产环境域名
  'https://kairos.xingjuai.icu',
  'http://kairos.xingjuai.icu',
  'https://www.kairos.xingjuai.icu',
  'http://www.kairos.xingjuai.icu',
  'https://admin.kairos.xingjuai.icu',
  'http://admin.kairos.xingjuai.icu',
  // 微信相关域名
  'https://open.weixin.qq.com',
  'https://res.wx.qq.com',
  'https://open.wechat.qq.com',
  // 开发环境
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:5175',
  'http://localhost:3000',
  'http://localhost:3001',
  'http://localhost:3002',
  'http://localhost:3003',
  'http://localhost:3004',
  'http://localhost:3005',
  'http://localhost:3006',
  'http://localhost:3007',
  'http://localhost:8002',  // 管理后台（统一硬编码）
  'http://localhost:8082',
  'http://localhost:8083',
  'http://localhost:8084',
  'http://localhost:52330' // 添加测试页面的端口
].filter(Boolean);

// CORS配置：支持动态端口（开发环境）
const corsOptions = {
  origin: function (origin, callback) {
    // 允许没有origin的请求（如Postman、移动应用、图片请求等）
    if (!origin) return callback(null, true);
    
    // 检查是否在白名单中
    if (FRONTEND_ORIGINS.includes(origin)) {
      callback(null, true);
    } 
    // 开发环境：允许所有localhost端口（方便开发）
    else if (process.env.NODE_ENV !== 'production' && origin.startsWith('http://localhost:')) {
      callback(null, true);
    }
    // 微信相关域名：特殊处理
    else if (origin.includes('weixin.qq.com') || origin.includes('wechat.qq.com') || origin.includes('wx.qq.com')) {
      callback(null, true);
    }
    // 生产环境：允许来自同一域名的请求（包括子域名）
    else if (process.env.NODE_ENV === 'production') {
      // 检查是否是允许的域名（包括子域名）
      const allowedDomains = [
        'kairos.xingjuai.icu',
        'admin.kairos.xingjuai.icu',
        'www.kairos.xingjuai.icu'
      ];
      const isAllowed = allowedDomains.some(domain => {
        try {
          const url = new URL(origin);
          return url.hostname === domain || url.hostname.endsWith('.' + domain);
        } catch (e) {
          return origin.includes(domain);
        }
      });
      if (isAllowed) {
        callback(null, true);
      } else {
        // 生产环境：对于图片等静态资源，也允许跨域（但记录警告）
        console.warn('⚠️ [CORS] 未授权的Origin:', origin);
        callback(new Error('Not allowed by CORS'));
      }
    }
    // 其他情况：允许（开发环境或未知环境）
    else {
      callback(null, true);
    }
  },
  credentials: true,
  allowedHeaders: [
    'Content-Type', 
    'Authorization', 
    'authorization',  // 小写版本（某些浏览器/代理可能转换）
    'AUTHORIZATION',  // 大写版本
    'Cache-Control', 
    'Pragma', 
    'Expires', 
    'X-Requested-With',
    'X-Auth-Token',
    'X-Access-Token'
  ],
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  exposedHeaders: ['Content-Range', 'X-Content-Range'],
  maxAge: 86400 // 24小时
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

// 🔒 修复：启用 cookie-parser，支持从 Cookie 读取 Token
app.use(cookieParser());

// 微信公众号消息接收（需要处理XML格式，必须在bodyParser之前）
const { verifyWechatServer, handleWechatMessage } = require('./controllers/wechatMpMessageController');

// GET /api/wechat-mp/message：服务器验证请求
app.get('/api/wechat-mp/message', verifyWechatServer);

// POST /api/wechat-mp/message：处理微信推送消息（关注事件等）
app.post('/api/wechat-mp/message', express.text({ type: 'text/xml', limit: '1mb' }), handleWechatMessage);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// 🔒 优化：启用请求限流保护（防止突发流量导致服务器崩溃）
const { apiLimiter } = require('./middleware/rateLimiter');
app.use('/api/', apiLimiter);

// 添加数据标准化中间件 - 必须在路由之前
app.use(responseMiddleware);
// 【生产环境替换】静态文件服务路径配置：
// 开发环境：使用相对路径，文件存储在项目目录下
// 生产环境：nginx 会直接提供静态文件服务，不需要 Express 提供
// 如果需要在生产环境使用 Express 提供静态服务，请修改路径为绝对路径：
// ⚠️ 权限控制：/generated 目录仅后端可写，前端通过接口只读访问
// 生产环境建议使用 nginx 提供静态文件服务，性能更好
// 开发环境：使用 Express 静态文件服务（只读访问）
// 注意：实际的文件写入权限由文件系统控制，这里只是提供只读访问
// 使用环境变量 GENERATED_DIR 配置路径（最灵活），如果没有设置则根据 NODE_ENV 自动判断
const generatedDir = process.env.GENERATED_DIR ||
  (process.env.NODE_ENV === 'production'
    ? '/www/wwwroot/kairos-backend/generated'
    : path.join(__dirname, 'generated'));

// 静态文件服务：确保 CORS 头正确设置
// 注意：CORS 中间件已经在全局应用，但为了确保静态文件也能正确处理 CORS，
// 我们使用 setHeaders 选项显式设置 CORS 头
app.use('/generated', express.static(generatedDir, { 
  maxAge: '1d',
  setHeaders: (res, path) => {
    // 确保 CORS 头在所有响应中设置（包括 404）
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Range, Content-Type');
    res.set('Access-Control-Expose-Headers', 'Content-Length, Content-Range');
  },
  // 只读访问：不允许通过 HTTP 直接写入文件
  // 文件写入只能通过后端代码（saveImageToDisk）完成
}));

app.use('/uploads', express.static(path.join(__dirname, 'uploads'), { 
  maxAge: '1d',
  setHeaders: (res, path) => {
    // 确保 CORS 头在所有响应中设置
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Range, Content-Type');
    res.set('Access-Control-Expose-Headers', 'Content-Length, Content-Range');
  }
}));

const { createRedisClient } = require('./config/redis');

const bootstrapDatabase = async () => {
  try {
    await connectDB();
    await initializeModels();
    await seedToolPresets();
    if (typeof logger.log === 'function') {
      logger.log('✅ 数据库初始化完成');
    } else {
      console.log('[startup] 数据库初始化完成');
    }
  } catch (error) {
    if (typeof logger.error === 'function') {
      logger.error('❌ 数据库初始化失败:', error);
    } else {
      console.error('[startup] 数据库初始化失败:', error);
    }
    process.exit(1);
  }
};

const bootstrapRedis = async () => {
  try {
    const client = await createRedisClient();
    if (!client) {
      // 🔒 修复：如果 createRedisClient 返回 null（连接失败），记录警告但不阻止启动
      logger.warn('⚠️ Redis 连接失败，系统将降级运行（部分功能可能受影响）');
      return;
    }
    // Redis连接成功，系统正常运行
    logger.log('✅ Redis 初始化完成');

    // 初始化缓存统计服务
    try {
      const { getCacheStatsService } = require('./services/cacheStatsService');
      getCacheStatsService();
      logger.log('✅ 缓存统计服务已初始化');
    } catch (cacheStatsError) {
      logger.warn('⚠️ 缓存统计服务初始化失败:', cacheStatsError.message);
    }

    // 异步执行缓存预热（不阻塞服务启动）
    try {
      const { executeCacheWarmup } = require('./services/cacheWarmupService');
      executeCacheWarmup({ blocking: false });
      logger.log('ℹ️  缓存预热已在后台启动');
    } catch (warmupError) {
      logger.warn('⚠️ 缓存预热启动失败:', warmupError.message);
    }
  } catch (error) {
    // 🔒 修复：捕获异常，记录错误但不阻止启动
    logger.error('⚠️ Redis初始化失败，系统将降级运行:', error.message);
  }
};

// 全局错误处理：捕获未处理的Promise rejection和未捕获的异常
process.on('unhandledRejection', (reason, promise) => {
  logger.error('❌ 未处理的Promise rejection:', {
    reason: reason instanceof Error ? reason.message : reason,
    stack: reason instanceof Error ? reason.stack : undefined
  });
  // 生产环境：记录错误但不退出进程（允许服务继续运行）
  // 开发环境：可以退出以便快速发现问题
  if (process.env.NODE_ENV === 'development') {
    console.error('开发环境：未处理的Promise rejection，进程将退出');
    process.exit(1);
  }
});

process.on('uncaughtException', (error) => {
  logger.error('❌ 未捕获的异常:', {
    message: error.message,
    stack: error.stack
  });
  // 未捕获的异常是致命错误，必须退出进程
  process.exit(1);
});

// 初始化Redis和数据库
(async () => {
  try {
    await bootstrapRedis();
    await bootstrapDatabase();
  
  // 启动检查订阅过期并冻结积分的定时任务
  try {
    const ScheduledTaskService = require('./services/scheduledTaskService');
    const checkResult = ScheduledTaskService.startCheckSubscriptionExpiryTask('0 1 * * *'); // 每天凌晨1点执行
    if (checkResult.success) {
      logger.log('✅ 检查订阅过期并冻结积分的定时任务已启动');
      logger.log(`   执行时间: 每天凌晨1点 (${checkResult.schedule})`);
      logger.log('   功能: 查找已过期但状态仍为active的订阅，更新状态为expired，并冻结用户的订阅积分');
    }
  } catch (error) {
    logger.error('⚠️ 启动检查订阅过期定时任务失败:', error.message);
    logger.error('   请确保已安装 node-cron: npm install node-cron');
  }

  // 启动自动清理7天前生成记录的定时任务（包括数据库记录和图片文件）
  try {
    const ScheduledTaskService = require('./services/scheduledTaskService');
    const result = ScheduledTaskService.startCleanOldGenerationsTask('0 3 * * *'); // 每天凌晨3点执行
    if (result.success) {
      logger.log('✅ 自动清理7天前生成记录的定时任务已启动');
      logger.log(`   执行时间: 每天凌晨3点 (${result.schedule})`);
      logger.log('   清理规则: 删除创建时间超过7天的AIGeneration记录和对应的图片文件');
      logger.log('   图片存储路径: ' + generatedDir);
    }
  } catch (error) {
    logger.error('⚠️ 启动自动清理定时任务失败:', error.message);
    logger.error('   请确保已安装 node-cron: npm install node-cron');
  }

  // 积分清理任务已改为手动执行，不再自动启动
  // 如需手动执行，请调用: const { runCleanupManually } = require('./jobs/creditCleanupJob'); await runCleanupManually();
  logger.log('ℹ️  积分清理任务已改为手动执行，不再自动清理');
  logger.log('   手动执行方法: 调用 jobs/creditCleanupJob.js 中的 runCleanupManually() 函数');
  logger.log('   清理规则: 清理冻结时间超过30天的订阅积分');
  
  // 启动积分扣费补偿任务（自动重试扣费失败的记录）
  try {
    const { startCompensationJob } = require('./jobs/creditCompensationJob');
    startCompensationJob({ interval: 5 * 60 * 1000 }); // 每5分钟执行一次
    logger.log('✅ [补偿任务] 积分扣费补偿任务已启动（每5分钟执行一次）');
  } catch (compensationError) {
    logger.error('❌ [补偿任务] 启动积分扣费补偿任务失败:', compensationError);
  }
  
  // 启动清理过期会话的定时任务（每天凌晨2点执行）
  try {
    const ScheduledTaskService = require('./services/scheduledTaskService');
    const SessionService = require('./services/sessionService');
    
    // 使用 node-cron 每天凌晨2点执行
    const cron = require('node-cron');
    cron.schedule('0 2 * * *', async () => {
      try {
        const cleanedCount = await SessionService.cleanupExpiredSessions(30 * 24 * 60 * 60 * 1000); // 清理30天未活动的会话
        logger.info(`✅ [会话清理] 已清理 ${cleanedCount} 个过期会话`);
      } catch (error) {
        logger.error('❌ [会话清理] 清理过期会话失败:', error.message);
      }
    });
    logger.log('✅ [会话清理] 清理过期会话定时任务已启动（每天凌晨2点执行）');
  } catch (sessionCleanupError) {
    logger.error('❌ [会话清理] 启动清理过期会话定时任务失败:', sessionCleanupError);
  }
  } catch (error) {
    logger.error('❌ 服务器初始化失败:', {
      message: error.message,
      stack: error.stack
    });
    process.exit(1);
  }
})();

// 引入路由
const authRoutes = require('./routes/auth');
const aiToolsRouter = require('./routes/aiTools');
const aiGenerationRouter = require('./routes/aiGeneration');
const aiStatsRouter = require('./routes/aiStats'); // 添加这一行
const aiModelsRouter = require('./routes/aiModels');
const usersRoutes = require('./routes/users');
const subscriptionsRoutes = require('./routes/subscriptions');
const creditsRoutes = require('./routes/credits');
// 🔒 已删除：积分套餐功能已废弃，积分只通过订阅获得
const systemRoutes = require('./routes/system');
const promptVersionsRoutes = require('./routes/promptVersions');
const promptTemplatesRoutes = require('./routes/promptTemplates');
const abTestsRoutes = require('./routes/abTests');
const presetsRoutes = require('./routes/presets');
const referralRoutes = require('./routes/referral');
const userRoutes = require('./routes/user');
const filesRoutes = require('./routes/files');

app.get('/api/health', (req, res) => {
  const mongoStates = ['disconnected', 'connected', 'connecting', 'disconnecting'];
  const connectionState = mongoStates[mongoose.connection.readyState] || 'unknown';
  res.json({
    status: 'ok',
    dbState: connectionState,
    dbName: mongoose.connection.db?.databaseName || null,
    timestamp: new Date().toISOString()
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/user', userRoutes);
app.use('/api/ai-tools', aiToolsRouter);
app.use('/api/ai', aiGenerationRouter);
app.use('/api/ai-stats', aiStatsRouter); // 添加这一行
app.use('/api/admin/ai-models', aiModelsRouter);
app.use('/api/admin/users', usersRoutes);
app.use('/api/admin/online-users', require('./routes/admin/online'));
app.use('/api/subscriptions', subscriptionsRoutes);
app.use('/api/credits', creditsRoutes);
// 🔒 已删除：积分套餐路由已废弃
app.use('/api/admin/system', systemRoutes);
// 公开的系统接口（隐私协议、服务协议等）
app.use('/api/system', systemRoutes);
app.use('/api/admin/prompt-versions', promptVersionsRoutes);
app.use('/api/admin/prompt-templates', promptTemplatesRoutes);
app.use('/api/admin/ab-tests', abTestsRoutes);
// 公开的预设接口（前端调用）
app.use('/api/presets', presetsRoutes);
// 管理员的预设接口（管理后台调用）
app.use('/api/admin/presets', presetsRoutes);
// 推广系统路由
app.use('/api/referral', referralRoutes);
// 管理后台推广系统路由
const adminReferralRoutes = require('./routes/admin/referral');
app.use('/api/admin/referral', adminReferralRoutes);
// 管理后台仪表板路由
const dashboardRoutes = require('./routes/admin/dashboard');
app.use('/api/admin/dashboard', dashboardRoutes);
// API密钥管理路由已废弃 - API密钥现在通过各个AI工具配置模态框直接管理
// const apiKeysRoutes = require('./routes/apiKeys');
// app.use('/api/admin/api-keys', apiKeysRoutes);
const cacheRoutes = require('./routes/cache');
app.use('/api/cache', cacheRoutes);

// 支付相关路由
const paymentsRoutes = require('./routes/payments');
app.use('/api/payments', paymentsRoutes);

// 文件上传路由
app.use('/api/files', filesRoutes);

// 404处理 - 必须在所有路由之后，错误处理之前
app.use((req, res, next) => {
  res.status(404).json({
    success: false,
    message: '接口不存在',
    code: 'NOT_FOUND',
    path: req.path
  });
});

// 全局错误处理（使用统一错误处理工具）
const { errorHandler, asyncHandler } = require('./utils/errorHandler');
app.use(errorHandler);

// 固定监听配置：监听所有接口（0.0.0.0），确保可以从 localhost 和外部访问
// 固定端口 10015，不允许自动切换端口（如果端口被占用，应该报错而不是切换）
const HOST = '0.0.0.0'; // 固定监听所有 IPv4 接口，确保可以从 localhost 访问

// 启动服务器（固定端口 10015）
const server = app.listen(PORT, HOST, () => {
  if (typeof logger.log === 'function') {
    logger.log(`✅ 后端服务已启动：http://${HOST}:${PORT}`);
    logger.log(`   本地访问：http://localhost:${PORT}`);
    logger.log(`   网络访问：http://0.0.0.0:${PORT}`);
  } else {
    console.log(`[server] listening on http://${HOST}:${PORT}`);
  }
  
  // 启动定期清理临时文件任务（每15分钟清理一次，保留15分钟内的文件）
  try {
    const cleanupTask = startCleanupTask(0.25, 0.25);
    // 优雅关闭时停止清理任务
    process.on('SIGTERM', () => {
      cleanupTask.stop();
    });
    process.on('SIGINT', () => {
      cleanupTask.stop();
    });
  } catch (cleanupError) {
    logger.warn('⚠️ 启动临时文件清理任务失败:', cleanupError.message);
  }
});

server.on('error', (err) => {
  if (err.code === 'EACCES') {
    logger.error(`❌ 端口 ${PORT} 权限不足，无法启动服务`);
    logger.error(`   请使用管理员权限运行，或修改端口配置`);
    process.exit(1);
  } else if (err.code === 'EADDRINUSE') {
    logger.error(`❌ 端口 ${PORT} 已被占用，无法启动服务`);
    logger.error(`   请检查是否有其他程序正在使用端口 ${PORT}`);
    logger.error(`   或使用命令查看占用端口的进程：netstat -ano | findstr ${PORT}`);
    // 使用退出码 69 (EADDRINUSE) 以便端口检测脚本识别并进行轮换
    process.exit(69);
  } else {
    logger.error('❌ 服务器启动错误:', err.message);
    process.exit(1);
  }
});
