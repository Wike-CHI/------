const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const { authenticateToken, requireAdmin } = require('../../middleware/auth');
const User = require('../../models/User');
const AIGeneration = require('../../models/AIGeneration');
const Subscription = require('../../models/Subscription');

// 获取仪表板统计数据
router.get('/stats', authenticateToken, requireAdmin, async (req, res) => {
  try {
    // 检查数据库连接状态
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        message: '数据库未连接',
        error: 'DATABASE_NOT_CONNECTED'
      });
    }

    // 并行获取所有统计数据
    const [
      totalUsers,
      activeUsers,
      totalCredits,
      todayGeneration
    ] = await Promise.allSettled([
      // 用户总数
      User.countDocuments().exec(),
      
      // 活跃用户数（最近30天有活动的用户）
      (async () => {
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
        return User.countDocuments({
          last_login: { $gte: thirtyDaysAgo }
        }).exec();
      })(),
      
      // 总积分（所有用户的积分总和）
      (async () => {
        const result = await User.aggregate([
          {
            $group: {
              _id: null,
              total: { $sum: '$credit_balance' }
            }
          }
        ]);
        return result.length > 0 ? result[0].total : 0;
      })(),
      
      // 今日生成数量
      (async () => {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        return AIGeneration.countDocuments({
          created_at: { $gte: today },
          status: 'completed'
        }).exec();
      })()
    ]);

    // 处理统计数据
    const stats = {
      totalUsers: totalUsers.status === 'fulfilled' ? totalUsers.value : 0,
      activeUsers: activeUsers.status === 'fulfilled' ? activeUsers.value : 0,
      totalCredits: totalCredits.status === 'fulfilled' ? totalCredits.value : 0,
      todayGeneration: todayGeneration.status === 'fulfilled' ? todayGeneration.value : 0
    };

    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    console.error('获取仪表板统计失败:', error);
    res.status(500).json({
      success: false,
      message: '获取仪表板统计失败',
      error: error.message
    });
  }
});

// 获取图表数据
router.get('/charts', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { days = 7 } = req.query;
    const daysNum = parseInt(days);
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - daysNum);
    startDate.setHours(0, 0, 0, 0);

    // 按日期聚合生成数据
    const chartData = await AIGeneration.aggregate([
      {
        $match: {
          created_at: { $gte: startDate },
          status: 'completed'
        }
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: '$created_at'
            }
          },
          count: { $sum: 1 },
          totalCredits: { $sum: { $abs: '$credits_used' } }
        }
      },
      {
        $sort: { _id: 1 }
      },
      {
        $project: {
          date: '$_id',
          count: 1,
          totalCredits: 1,
          _id: 0
        }
      }
    ]);

    res.json({
      success: true,
      data: chartData
    });
  } catch (error) {
    console.error('获取图表数据失败:', error);
    res.status(500).json({
      success: false,
      message: '获取图表数据失败',
      error: error.message
    });
  }
});

// 获取最近活动
router.get('/activities', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { limit = 10 } = req.query;
    const limitNum = parseInt(limit);

    // 获取最近的生成记录
    const recentGenerations = await AIGeneration.find({
      status: 'completed'
    })
      .populate('user_id', 'username wechat_nickname')
      .sort({ created_at: -1 })
      .limit(limitNum)
      .lean();

    // 格式化活动数据
    const activities = recentGenerations.map(gen => {
      const user = gen.user_id;
      const userName = user?.wechat_nickname || user?.username || '未知用户';
      const toolName = gen.tool_key || '未知工具';
      
      return {
        id: gen._id.toString(),
        user: userName,
        action: `使用了${toolName}工具`,
        time: formatTimeAgo(gen.created_at),
        avatarSeed: (user?._id?.toString() || 'default').substring(0, 8)
      };
    });

    res.json({
      success: true,
      data: activities
    });
  } catch (error) {
    console.error('获取最近活动失败:', error);
    res.status(500).json({
      success: false,
      message: '获取最近活动失败',
      error: error.message
    });
  }
});

// 格式化时间为"X分钟前"格式
function formatTimeAgo(date) {
  if (!date) return '未知时间';
  
  const now = new Date();
  const time = new Date(date);
  const diffInSeconds = Math.floor((now - time) / 1000);
  
  if (diffInSeconds < 60) {
    return '刚刚';
  } else if (diffInSeconds < 3600) {
    const minutes = Math.floor(diffInSeconds / 60);
    return `${minutes}分钟前`;
  } else if (diffInSeconds < 86400) {
    const hours = Math.floor(diffInSeconds / 3600);
    return `${hours}小时前`;
  } else {
    const days = Math.floor(diffInSeconds / 86400);
    return `${days}天前`;
  }
}

module.exports = router;

