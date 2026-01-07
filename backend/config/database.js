const mongoose = require('mongoose');
const logger = require('../utils/logger');
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });

const connectDB = async () => {
  try {
    // 使用真实的MongoDB数据库（优先使用环境变量，支持云服务器连接）
    const connectionString = process.env.MONGODB_URI || 'mongodb://localhost:27017/naodongai';
    
    // 判断是否为云服务器（通过连接字符串中是否包含 @ 符号来判断）
    const isCloudServer = connectionString.includes('@');
    if (isCloudServer) {
      logger.log('🌐 连接到云服务器 MongoDB');
    } else {
      logger.log('💻 连接到本地 MongoDB');
    }

    // 🔒 优化连接池配置（高并发）
    // 对于云服务器，增加超时时间以适应网络延迟
    // 提升连接池大小以支持更高并发
    const options = {
      maxPoolSize: parseInt(process.env.MONGODB_MAX_POOL_SIZE || '50'), // 最大连接数（从10提升到50）
      minPoolSize: parseInt(process.env.MONGODB_MIN_POOL_SIZE || '10'), // 最小连接数（从2提升到10）
      serverSelectionTimeoutMS: isCloudServer ? 10000 : 5000, // 云服务器增加超时时间
      socketTimeoutMS: isCloudServer ? 60000 : 45000, // 云服务器增加Socket超时
      connectTimeoutMS: isCloudServer ? 20000 : 10000, // 云服务器增加连接超时
      bufferCommands: false, // 禁用缓冲命令（新版本Mongoose使用此选项）
      retryWrites: true, // 启用重试写入
      retryReads: true, // 启用重试读取
    };

    const conn = await mongoose.connect(connectionString, options);

    logger.log(`✅ MongoDB 连接成功: ${conn.connection.host}`);
    
    // 监听连接事件
    mongoose.connection.on('error', (err) => {
      console.error('❌ MongoDB 连接错误:', err);
    });

    mongoose.connection.on('disconnected', () => {
      logger.log('⚠️ MongoDB 连接断开');
    });

    // 优雅关闭
    process.on('SIGINT', async () => {
      await mongoose.connection.close();
      logger.log('📴 MongoDB 连接已关闭');
      process.exit(0);
    });

  } catch (error) {
    logger.error('❌ MongoDB 连接失败:', error.message);
    throw new Error('无法连接到MongoDB数据库，请确保MongoDB服务正在运行');
  }
};

module.exports = connectDB;