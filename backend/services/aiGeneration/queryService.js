/**
 * 查询统计模块
 * 处理生成历史查询、统计信息等
 */

const mongoose = require('mongoose');
const AIGeneration = require('../../models/AIGeneration');
const CreditRecord = require('../../models/CreditRecord');
const { safeObjectId } = require('../../utils/safeHelpers');
const logger = require('../../utils/logger');

/**
 * 构建工具使用统计查询管道
 * @param {Object} params - 参数
 * @param {string} params.userId - 用户ID
 * @param {boolean} params.includeAdminView - 是否包含管理员视图
 * @param {Date} params.startDate - 开始日期
 * @returns {Array} MongoDB聚合管道
 */
const buildToolUsagePipeline = ({ userId, includeAdminView, startDate }) => {
  const matchStage = {};
  if (userId && !includeAdminView) {
    matchStage.user_id = mongoose.Types.ObjectId(userId);
  }
  if (startDate) {
    matchStage.created_at = { $gte: startDate };
  }

  return [
    { $match: matchStage },
    {
      $group: {
        _id: '$tool_key',
        total: { $sum: 1 },
        credits: { $sum: '$credits_used' },
        avg_time: { $avg: '$processing_time' }
      }
    },
    { $sort: { total: -1 } }
  ];
};

/**
 * 构建状态统计查询管道
 * @param {Object} params - 参数
 * @param {string} params.userId - 用户ID
 * @param {boolean} params.includeAdminView - 是否包含管理员视图
 * @param {number} params.days - 天数
 * @returns {Array} MongoDB聚合管道
 */
const buildStatusPipeline = ({ userId, includeAdminView, days }) => {
  const matchStage = {};
  if (userId && !includeAdminView) {
    matchStage.user_id = mongoose.Types.ObjectId(userId);
  }
  if (days) {
    matchStage.created_at = {
      $gte: new Date(Date.now() - days * 24 * 60 * 60 * 1000)
    };
  }

  return [
    { $match: Object.keys(matchStage).length ? matchStage : {} },
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 }
      }
    }
  ];
};

/**
 * 分页获取生成历史
 * @param {Object} params - 查询参数
 * @returns {Promise<Object>} 分页结果
 */
const getPaginatedHistory = async ({ userId, page = 1, limit = 20, toolId, status, days, includeAdminView = false }) => {
  const filter = {};

  if (userId && !includeAdminView) {
    filter.user_id = userId;
  } else if (includeAdminView && userId) {
    filter.user_id = userId;
  }

  if (toolId) {
    filter.tool_key = toolId;
  }

  if (status) {
    filter.status = status;
  }

  if (days) {
    filter.created_at = {
      $gte: new Date(Date.now() - days * 24 * 60 * 60 * 1000)
    };
  }

  const recordsQuery = AIGeneration.find(filter)
    .sort({ created_at: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .populate('tool_id', 'name credit_cost')
    .populate('user_id', 'username')
    .lean();

  const [records, total] = await Promise.all([
    recordsQuery,
    AIGeneration.countDocuments(filter)
  ]);

  return {
    records,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    }
  };
};

/**
 * 获取单个生成记录
 * @param {Object} params - 参数
 * @param {string} params.recordId - 记录ID
 * @param {string} params.userId - 用户ID
 * @param {boolean} params.remove - 是否删除
 * @returns {Promise<Object>} 生成记录
 */
const getHistoryRecord = async ({ recordId, userId, remove = false }) => {
  const filter = { _id: recordId };
  if (userId) {
    filter.user_id = userId;
  }

  if (remove) {
    return AIGeneration.findOneAndDelete(filter);
  }

  return AIGeneration.findOne(filter)
    .populate('tool_id', 'name credit_cost config')
    .lean();
};

/**
 * 获取生成统计信息
 * @param {Object} params - 参数
 * @param {string} params.userId - 用户ID
 * @param {boolean} params.includeAdminView - 是否包含管理员视图
 * @returns {Promise<Object>} 统计信息
 */
const getGenerationStats = async ({ userId, includeAdminView = false }) => {
  const startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  // 优化：使用safeObjectId统一转换
  const userObjectId = userId && !includeAdminView ? safeObjectId(userId) : null;
  const matchFilter = userObjectId ? { user_id: userObjectId } : {};

  const [toolUsage, statusStats, recentRecords, totalCredits] = await Promise.all([
    AIGeneration.aggregate(buildToolUsagePipeline({ userId, includeAdminView, startDate })),
    AIGeneration.aggregate(buildStatusPipeline({ userId, includeAdminView, days: 30 })),
    AIGeneration.find(matchFilter)
      .sort({ created_at: -1 })
      .limit(10)
      .select('tool_key status credits_used created_at processing_time')
      .lean(),
    AIGeneration.aggregate([
      { $match: { ...matchFilter, created_at: { $gte: startDate } } },
      {
        $group: {
          _id: null,
          totalCredits: { $sum: '$credits_used' },
          totalGenerations: { $sum: 1 }
        }
      }
    ])
  ]);

  return {
    toolUsage,
    statusStats,
    recentRecords,
    summary: {
      totalCredits: totalCredits[0]?.totalCredits || 0,
      totalGenerations: totalCredits[0]?.totalGenerations || 0
    }
  };
};

/**
 * 获取工具使用统计
 * @param {number} days - 统计天数，默认30天
 * @returns {Promise<Array>} 工具使用统计
 */
const getToolUsageStats = async (days = 30) => {
  const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  
  const stats = await AIGeneration.aggregate([
    { 
      $match: { 
        created_at: { $gte: startDate } 
      } 
    },
    {
      $group: {
        _id: '$tool_key',
        total: { $sum: 1 },
        credits: { $sum: '$credits_used' },
        avg_time: { $avg: '$processing_time' }
      }
    },
    { $sort: { total: -1 } }
  ]);
  
  return stats;
};

/**
 * 获取用户积分消费统计
 * @param {string} userId - 用户ID
 * @param {number} days - 统计天数，默认30天
 * @returns {Promise<Array>} 积分消费统计
 */
const getUserCreditStats = async (userId, days = 30) => {
  // 优化：使用safeObjectId统一转换
  const userObjectId = safeObjectId(userId);
  if (!userObjectId) {
    throw new Error('无效的用户ID');
  }
  
  const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  
  const stats = await CreditRecord.aggregate([
    {
      $match: {
        user_id: userObjectId,
        type: 'consumption',
        created_at: { $gte: startDate }
      }
    },
    {
      $group: {
        _id: { $dateToString: { format: "%Y-%m-%d", date: "$created_at" } },
        total: { $sum: '$amount' },
        count: { $sum: 1 }
      }
    },
    { $sort: { _id: 1 } }
  ]);
  
  return stats;
};

/**
 * 获取用户个人统计信息
 * @param {string} userId - 用户ID
 * @returns {Promise<Object>} 个人统计信息
 */
const getUserPersonalStats = async (userId) => {
  try {
    // 优化：使用safeObjectId统一转换，并使用Promise.all并行执行查询
    const userObjectId = safeObjectId(userId);
    
    if (!userObjectId) {
      throw new Error('无效的用户ID');
    }

    // 优化：使用Promise.all并行执行所有查询，提升性能
    const [generationStats, toolUsageStats, recentRecords] = await Promise.all([
      // 获取用户总生成次数和累计消耗积分
      AIGeneration.aggregate([
        {
          $match: {
            user_id: userObjectId
          }
        },
        {
          $group: {
            _id: null,
            totalGenerations: { $sum: 1 },
            totalCreditsUsed: { $sum: '$credits_used' }
          }
        }
      ]),
      
      // 获取用户最常用的工具
      AIGeneration.aggregate([
        {
          $match: {
            user_id: userObjectId
          }
        },
        {
          $group: {
            _id: '$tool_key',
            count: { $sum: 1 }
          }
        },
        {
          $sort: { count: -1 }
        },
        {
          $limit: 1
        }
      ]),
      
      // 获取用户最近的生成记录
      AIGeneration.find({
        user_id: userObjectId
      })
      .sort({ created_at: -1 })
      .limit(5)
      .select('tool_key credits_used created_at')
      .lean()
    ]);

    return {
      totalGenerations: generationStats[0]?.totalGenerations || 0,
      totalCreditsUsed: Math.abs(generationStats[0]?.totalCreditsUsed || 0),
      mostUsedTool: toolUsageStats[0]?._id || null,
      recentRecords: recentRecords
    };
  } catch (error) {
    logger.error('获取用户个人统计信息失败:', error);
    throw error;
  }
};

module.exports = {
  buildToolUsagePipeline,
  buildStatusPipeline,
  getPaginatedHistory,
  getHistoryRecord,
  getGenerationStats,
  getToolUsageStats,
  getUserCreditStats,
  getUserPersonalStats
};

