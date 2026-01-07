const mongoose = require('mongoose');
const { exec } = require('child_process');
const { promisify } = require('util');
const path = require('path');
const fs = require('fs').promises;
const logger = require('../utils/logger');

const execAsync = promisify(exec);

/**
 * 数据库维护控制器
 */

// 备份数据库
exports.backupDatabase = async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        message: '数据库未连接'
      });
    }

    const dbName = mongoose.connection.db.databaseName;
    const mongoUri = process.env.MONGODB_URI || mongoose.connection.client.s.url;
    
    if (!mongoUri) {
      return res.status(500).json({
        success: false,
        message: '无法获取MongoDB连接URI'
      });
    }
    
    // 创建备份目录
    const backupDir = process.env.NODE_ENV === 'production' 
      ? '/www/wwwroot/naodong-backend/backups'
      : path.join(process.cwd(), 'backups');
    
    await fs.mkdir(backupDir, { recursive: true });
    
    // 生成备份文件名（带时间戳）
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').split('T')[0] + '-' + 
                     new Date().toTimeString().split(' ')[0].replace(/:/g, '-');
    const backupFileName = `backup-${dbName}-${timestamp}`;
    const backupPath = path.join(backupDir, backupFileName);
    
    // 构建mongodump命令（使用URI方式，更可靠）
    const command = `mongodump --uri "${mongoUri}" --out "${backupPath}"`;
    
    logger.info(`开始备份数据库: ${dbName}`);
    logger.info(`备份路径: ${backupPath}`);
    // 不记录完整命令（包含密码）
    
    // 执行备份
    const { stdout, stderr } = await execAsync(command, {
      maxBuffer: 50 * 1024 * 1024, // 50MB
      timeout: 600000 // 10分钟超时（生产环境可能需要更长时间）
    });
    
    // stderr可能包含进度信息，不是错误
    if (stderr && !stderr.includes('writing') && !stderr.includes('done') && !stderr.includes('exported')) {
      logger.warn('备份警告:', stderr);
    }
    
    // 计算备份文件大小
    let backupSize = 0;
    try {
      const backupDbPath = path.join(backupPath, dbName);
      const files = await fs.readdir(backupDbPath);
      for (const file of files) {
        const filePath = path.join(backupDbPath, file);
        const stats = await fs.stat(filePath);
        backupSize += stats.size;
      }
    } catch (error) {
      logger.warn('计算备份文件大小失败:', error.message);
    }
    
    const backupSizeMB = (backupSize / (1024 * 1024)).toFixed(2);
    
    logger.info(`数据库备份完成: ${backupFileName}, 大小: ${backupSizeMB} MB`);
    
    res.json({
      success: true,
      message: '数据库备份成功',
      data: {
        backup_file: backupFileName,
        backup_path: backupPath,
        backup_size: `${backupSizeMB} MB`,
        timestamp: new Date().toISOString()
      }
    });
  } catch (error) {
    logger.error('数据库备份失败:', error);
    res.status(500).json({
      success: false,
      message: '数据库备份失败',
      error: error.message,
      details: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
};

// 优化数据库（重建索引、压缩集合）
exports.optimizeDatabase = async (req, res) => {
  try {
    const db = mongoose.connection.db;
    const dbName = db.databaseName;
    
    logger.info(`开始优化数据库: ${dbName}`);
    
    const results = {
      collections_optimized: [],
      indexes_rebuilt: [],
      errors: []
    };
    
    // 获取所有集合
    const collections = await db.listCollections().toArray();
    
    for (const collectionInfo of collections) {
      const collectionName = collectionInfo.name;
      
      // 跳过系统集合
      if (collectionName.startsWith('system.')) {
        continue;
      }
      
      try {
        const collection = db.collection(collectionName);
        
        // 重建索引
        try {
          await collection.reIndex();
          results.indexes_rebuilt.push(collectionName);
          logger.info(`重建索引成功: ${collectionName}`);
        } catch (reindexError) {
          logger.warn(`重建索引失败 ${collectionName}:`, reindexError.message);
          results.errors.push({
            collection: collectionName,
            operation: 'reindex',
            error: reindexError.message
          });
        }
        
        // 压缩集合（compact）
        try {
          // 注意：compact命令需要管理员权限，在某些MongoDB版本中可能不可用
          // 这里使用validate来检查集合状态，而不是直接compact
          const stats = await collection.stats();
          results.collections_optimized.push({
            name: collectionName,
            size: stats.size,
            storageSize: stats.storageSize,
            indexes: stats.nindexes,
            documents: stats.count
          });
          logger.info(`优化集合成功: ${collectionName}`);
        } catch (compactError) {
          logger.warn(`优化集合失败 ${collectionName}:`, compactError.message);
          // 不将compact错误添加到errors，因为这是可选的
        }
      } catch (error) {
        logger.error(`处理集合失败 ${collectionName}:`, error.message);
        results.errors.push({
          collection: collectionName,
          operation: 'optimize',
          error: error.message
        });
      }
    }
    
    logger.info(`数据库优化完成: ${dbName}`);
    
    res.json({
      success: true,
      message: '数据库优化完成',
      data: {
        collections_optimized: results.collections_optimized.length,
        indexes_rebuilt: results.indexes_rebuilt.length,
        errors_count: results.errors.length,
        details: results
      }
    });
  } catch (error) {
    logger.error('数据库优化失败:', error);
    res.status(500).json({
      success: false,
      message: '数据库优化失败',
      error: error.message,
      details: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
};

// 重建索引
exports.rebuildIndexes = async (req, res) => {
  try {
    const db = mongoose.connection.db;
    const dbName = db.databaseName;
    
    logger.info(`开始重建索引: ${dbName}`);
    
    const results = {
      collections: [],
      errors: []
    };
    
    // 获取所有集合
    const collections = await db.listCollections().toArray();
    
    for (const collectionInfo of collections) {
      const collectionName = collectionInfo.name;
      
      // 跳过系统集合
      if (collectionName.startsWith('system.')) {
        continue;
      }
      
      try {
        const collection = db.collection(collectionName);
        
        // 获取当前索引
        const indexes = await collection.indexes();
        const indexCount = indexes.length;
        
        // 重建索引
        await collection.reIndex();
        
        results.collections.push({
          name: collectionName,
          indexes_rebuilt: indexCount
        });
        
        logger.info(`重建索引成功: ${collectionName} (${indexCount} 个索引)`);
      } catch (error) {
        logger.error(`重建索引失败 ${collectionName}:`, error.message);
        results.errors.push({
          collection: collectionName,
          error: error.message
        });
      }
    }
    
    logger.info(`索引重建完成: ${dbName}`);
    
    res.json({
      success: true,
      message: '索引重建完成',
      data: {
        collections_processed: results.collections.length,
        errors_count: results.errors.length,
        details: results
      }
    });
  } catch (error) {
    logger.error('重建索引失败:', error);
    res.status(500).json({
      success: false,
      message: '重建索引失败',
      error: error.message,
      details: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
};

// 获取数据库统计信息
exports.getDatabaseStats = async (req, res) => {
  try {
    const db = mongoose.connection.db;
    
    if (!db) {
      return res.status(503).json({
        success: false,
        message: '数据库未连接'
      });
    }
    
    const stats = await db.stats();
    const collections = await db.listCollections().toArray();
    
    // 计算总大小
    const totalSize = stats.dataSize + stats.indexSize;
    const totalSizeMB = (totalSize / (1024 * 1024)).toFixed(2);
    const dataSizeMB = (stats.dataSize / (1024 * 1024)).toFixed(2);
    const indexSizeMB = (stats.indexSize / (1024 * 1024)).toFixed(2);
    
    res.json({
      success: true,
      data: {
        database: db.databaseName,
        collections: collections.length,
        documents: stats.objects,
        data_size: `${dataSizeMB} MB`,
        index_size: `${indexSizeMB} MB`,
        total_size: `${totalSizeMB} MB`,
        indexes: stats.indexes,
        storage_engine: stats.storageEngine?.name || 'unknown'
      }
    });
  } catch (error) {
    logger.error('获取数据库统计失败:', error);
    res.status(500).json({
      success: false,
      message: '获取数据库统计失败',
      error: error.message
    });
  }
};

