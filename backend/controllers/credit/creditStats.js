/**
 * 积分统计模块
 */

const mongoose = require('mongoose');
const CreditRecord = require('../../models/CreditRecord');
const User = require('../../models/User');
const UserCredit = require('../../models/UserCredit');
const logger = require('../../utils/logger');
const { normalizeUserId } = require('./helpers');

// 获取积分统计（全局统计，用于订单流水页面）
const getCreditStats = async (req, res) => {
  try {
    // 如果是管理员且没有指定user_id，返回全局统计
    const isGlobalStats = req.userType === 'admin' && !req.query.user_id;
    
    if (isGlobalStats) {
      // 计算今日的开始和结束时间
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const tomorrow = new Date(today);
      tomorrow.setDate(tomorrow.getDate() + 1);

      // 全局统计：总获得积分、总消耗积分、总积分交易数、今日消耗积分量
      // 注意：排除修改套餐导致的积分变动记录
      const [
        allStats,            // 所有记录的统计
        allTransactionsCount, // 总交易数
        todayStats           // 今日积分统计
      ] = await Promise.all([
        // 统计所有记录的获得和消耗积分（按amount正负值区分）
        // 排除修改套餐导致的积分变动记录
        CreditRecord.aggregate([
          {
            $match: {
              description: { 
                $not: { 
                  $regex: /订阅套餐积分调整|套餐积分调整/ 
                } 
              }
            }
          },
          {
            $group: {
              _id: null,
              totalEarned: {
                $sum: {
                  $cond: [
                    { $gt: ['$amount', 0] },
                    '$amount',
                    0
                  ]
                }
              },
              totalConsumed: {
                // 总消耗积分：只统计消耗类型的记录（type === 'consumption'）
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $lt: ['$amount', 0] },
                        { $eq: ['$type', 'consumption'] }
                      ]
                    },
                    { $abs: '$amount' },
                    0
                  ]
                }
              }
            }
          }
        ]),
        // 总积分交易数（排除修改套餐导致的积分变动记录）
        CreditRecord.countDocuments({
          description: { 
            $not: { 
              $regex: /订阅套餐积分调整|套餐积分调整/ 
            } 
          }
        }),
        // 今日积分统计（所有类型的交易，排除修改套餐导致的积分变动记录）
        CreditRecord.aggregate([
          {
            $match: {
              created_at: {
                $gte: today,
                $lt: tomorrow
              },
              description: { 
                $not: { 
                  $regex: /订阅套餐积分调整|套餐积分调整/ 
                } 
              }
            }
          },
          {
            $group: {
              _id: null,
              totalEarn: {
                $sum: {
                  $cond: [
                    { $gt: ['$amount', 0] },
                    '$amount',
                    0
                  ]
                }
              },
              totalConsume: {
                // 今日消耗积分：只统计消耗类型的记录（type === 'consumption'）
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $lt: ['$amount', 0] },
                        { $eq: ['$type', 'consumption'] }
                      ]
                    },
                    { $abs: '$amount' },
                    0
                  ]
                }
              },
              count: { $sum: 1 }
            }
          }
        ])
      ]);
      
      const totalEarned = allStats[0]?.totalEarned || 0;
      const totalConsumed = allStats[0]?.totalConsumed || 0;
      const totalTransactions = allTransactionsCount || 0;
      const todayEarned = todayStats[0]?.totalEarn || 0;
      const todayConsumed = todayStats[0]?.totalConsume || 0; // 今日消耗积分量
      const todayTransactions = todayStats[0]?.count || 0;
      
      return res.json({
        success: true,
        data: {
          totalEarned,        // 总获得积分
          totalConsumed,      // 总消耗积分（只统计消耗类型）
          totalTransactions,  // 总积分交易数
          todayCredits: todayConsumed,  // 今日消耗积分量（改为只显示消耗积分）
          todayTransactions   // 今日交易数
        }
      });
    }
    
    // 单个用户统计（原有逻辑）
    const rawUserId = req.userType === 'admin' && req.query.user_id
      ? req.query.user_id
      : req.user?._id;

    const userIdValidation = normalizeUserId(rawUserId);
    if (!userIdValidation.valid) {
      return res.status(userIdValidation.error.statusCode).json(userIdValidation.error);
    }

    const stats = await CreditRecord.aggregate([
      {
        $match: { user_id: userIdValidation.objectId }
      },
      {
        $group: {
          _id: '$type',
          total_amount: { $sum: '$amount' },
          count: { $sum: 1 }
        }
      },
      {
        $sort: { total_amount: -1 }
      }
    ]);

    const recentActivity = await CreditRecord.find({ user_id: userIdValidation.objectId })
      .sort({ created_at: -1 })
      .limit(10)
      .populate('user_id', 'username');

    res.json({
      success: true,
      data: {
        stats,
        recent_activity: recentActivity
      }
    });
  } catch (error) {
    logger.error('Get credit stats error:', error);
    res.status(500).json({
      success: false,
      message: '获取积分统计失败'
    });
  }
};

// 获取积分类型统计
const getCreditTypeStats = async (req, res) => {
  try {
    const rawUserId = req.userType === 'admin' && req.query.user_id
      ? req.query.user_id
      : req.user?._id;

    const userIdValidation = normalizeUserId(rawUserId);
    if (!userIdValidation.valid) {
      return res.status(userIdValidation.error.statusCode).json(userIdValidation.error);
    }

    const stats = await CreditRecord.aggregate([
      {
        $match: { user_id: userIdValidation.objectId }
      },
      {
        $group: {
          _id: '$type',
          count: { $sum: 1 },
          total_amount: { $sum: '$amount' }
        }
      },
      {
        $sort: { count: -1 }
      }
    ]);

    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    logger.error('Get credit type stats error:', error);
    res.status(500).json({
      success: false,
      message: '获取积分类型统计失败'
    });
  }
};

// 获取积分排行榜
const getCreditLeaderboard = async (req, res) => {
  try {
    const leaderboard = await User.find({ is_active: true })
      .sort({ credits_balance: -1 })
      .limit(50)
      .select('username credits_balance');

    res.json({
      success: true,
      data: leaderboard
    });
  } catch (error) {
    logger.error('Get credit leaderboard error:', error);
    res.status(500).json({
      success: false,
      message: '获取积分排行榜失败'
    });
  }
};

// 获取奖励积分统计
const getRewardCreditStats = async (req, res) => {
  try {
    const stats = await UserCredit.aggregate([
      {
        $match: {
          credit_source: 'reward'
        }
      },
      {
        $group: {
          _id: '$credit_status',
          total_points: { $sum: '$points' },
          count: { $sum: 1 }
        }
      }
    ]);

    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    logger.error('Get reward credit stats error:', error);
    res.status(500).json({
      success: false,
      message: '获取奖励积分统计失败'
    });
  }
};

// 获取订阅积分统计
const getSubscriptionCreditStats = async (req, res) => {
  try {
    const stats = await UserCredit.aggregate([
      {
        $match: {
          credit_source: 'subscription'
        }
      },
      {
        $group: {
          _id: '$credit_status',
          total_points: { $sum: '$points' },
          count: { $sum: 1 }
        }
      }
    ]);

    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    logger.error('Get subscription credit stats error:', error);
    res.status(500).json({
      success: false,
      message: '获取订阅积分统计失败'
    });
  }
};

module.exports = {
  getCreditStats,
  getCreditTypeStats,
  getCreditLeaderboard,
  getRewardCreditStats,
  getSubscriptionCreditStats
};

