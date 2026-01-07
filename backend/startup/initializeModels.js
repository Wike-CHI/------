const logger = require('../utils/logger');
const User = require('../models/User');
const SubscriptionPlan = require('../models/SubscriptionPlan');
const Subscription = require('../models/Subscription');
const CreditRecord = require('../models/CreditRecord');
const AITool = require('../models/AiTool');
const AIGeneration = require('../models/AIGeneration');
const AdminUser = require('../models/AdminUser');

// 在 startup/initializeModels.js 中
const ToolModelBinding = require('../models/ToolModelBinding');

const models = [
  User,
  SubscriptionPlan,
  Subscription,
  CreditRecord,
  AITool,
  AIGeneration,
  AdminUser,
  ToolModelBinding  // 添加这一行
];

async function dropStaleIndexes() {
  const indexDrops = [
    { model: User, indexName: 'username_1' },
    { model: User, indexName: 'phone_1' },
    { model: AdminUser, indexName: 'username_1' },
    { model: AITool, indexName: 'name_1' }
  ];

  for (const { model, indexName } of indexDrops) {
    try {
      await model.collection.dropIndex(indexName);
      logger.log(`[startup] 已移除旧索引 ${model.collection.collectionName}.${indexName}`);
    } catch (error) {
      if (
        error?.codeName === 'IndexNotFound' ||
        error?.code === 27 ||
        error?.codeName === 'NamespaceNotFound' ||
        error?.code === 26
      ) {
        continue;
      }

      logger.warn(`[startup] 删除索引 ${model.collection.collectionName}.${indexName} 失败`, error);
    }
  }
}

async function ensureModelIndexes(model) {
  try {
    // 先尝试同步创建索引，如果失败则使用异步方式
    await model.syncIndexes({ background: false });
  } catch (error) {
    logger.error(`模型 ${model.modelName} 初始化错误:`, error.message);
    
    // 如果是索引相关错误，尝试删除冲突索引然后重新创建
    if (
      error?.code === 85 || 
      error?.codeName === 'IndexOptionsConflict' || 
      error?.code === 86 || 
      error?.codeName === 'IndexBuildAborted' || 
      error?.code === 276 ||
      error?.message?.includes('dropIndexes') ||
      error?.message?.includes('Index build failed')
    ) {
      try {
        // 获取现有索引
        const existingIndexes = await model.collection.indexes();
        
        // 只删除与当前模型定义冲突的索引（保留_id索引）
        for (const index of existingIndexes) {
          if (index.name !== '_id_') {
            try {
              await model.collection.dropIndex(index.name);
            } catch (dropError) {
              // 忽略不存在的索引错误
              if (dropError.code !== 27 && dropError.codeName !== 'IndexNotFound') {
                logger.warn(`删除索引 ${index.name} 失败:`, dropError.message);
              }
            }
          }
        }
        
        // 等待一下确保索引删除完成
        const INDEX_DELETE_WAIT_TIME = 500; // 索引删除等待时间（毫秒）
        await new Promise(resolve => setTimeout(resolve, INDEX_DELETE_WAIT_TIME));
        
        // 使用 background 模式创建索引，避免阻塞
        await model.syncIndexes({ background: true });
      } catch (reinitError) {
        logger.error(`重新初始化 ${model.modelName} 索引失败:`, reinitError.message);
        // 尝试使用更宽松的方式创建索引
        try {
          await model.createIndexes({ background: true });
        } catch (finalError) {
          logger.warn(`⚠️ ${model.modelName} 索引创建失败，但将继续运行:`, finalError.message);
        }
      }
    } else {
      // 对于其他类型的错误，尝试直接创建索引
      try {
        await model.createIndexes({ background: true });
      } catch (createError) {
        logger.warn(`⚠️ 模型 ${model.modelName} 初始化警告:`, createError.message);
      }
    }
  }
}

async function initializeModels() {
  try {
    await dropStaleIndexes();

    for (const model of models) {
      await ensureModelIndexes(model);
    }

    logger.log('✅ Mongoose 模型初始化完成');
  } catch (error) {
    logger.error('❌ 初始化模型失败:', error);
    // 即使模型初始化失败，也继续启动服务
    logger.warn('⚠️ 模型初始化失败，但服务将继续启动');
  }
}

module.exports = { initializeModels, dropStaleIndexes, ensureModelIndexes };