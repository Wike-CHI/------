/**
 * 在线状态控制器
 * 提供心跳接口和管理员查询接口
 */

const OnlineManager = require('../utils/onlineManager');
const logger = require('../utils/logger');
const User = require('../models/User');

/**
 * 心跳接口（可选，用于保持在线状态）
 * POST /api/auth/heartbeat
 */
const heartbeat = async (req, res) => {
  try {
    if (!req.user || !req.user._id) {
      return res.status(401).json({
        success: false,
        message: '未登录'
      });
    }

    const userId = req.user._id.toString();
    const result = await OnlineManager.setUserOnline(userId);

    if (result) {
      res.json({
        success: true,
        message: '心跳成功'
      });
    } else {
      res.status(500).json({
        success: false,
        message: '心跳失败'
      });
    }
  } catch (error) {
    logger.error('[OnlineController] 心跳失败:', error);
    res.status(500).json({
      success: false,
      message: '心跳失败，请稍后重试'
    });
  }
};

/**
 * 管理员查询在线用户统计
 * GET /api/admin/online-users/stats
 */
const getOnlineStats = async (req, res) => {
  try {
    // 🔒 修复：检查 Redis 连接状态
    const { isRedisConnected } = require('../config/redis');
    const redisAvailable = isRedisConnected();
    
    if (!redisAvailable) {
      logger.warn('[OnlineController] Redis 不可用，在线统计功能受限');
    }

    // 获取当前在线人数
    const onlineCount = await OnlineManager.getOnlineCount();

    // 获取昨日、7日、30日访问人数（需要从数据库查询）
    const now = new Date();
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    yesterday.setHours(0, 0, 0, 0);

    const last7Days = new Date(now);
    last7Days.setDate(last7Days.getDate() - 7);
    last7Days.setHours(0, 0, 0, 0);

    const last30Days = new Date(now);
    last30Days.setDate(last30Days.getDate() - 30);
    last30Days.setHours(0, 0, 0, 0);

    // 查询昨日访问人数（有最后登录记录的用户）
    const yesterdayVisitors = await User.countDocuments({
      last_login_at: {
        $gte: yesterday,
        $lt: new Date(yesterday.getTime() + 24 * 60 * 60 * 1000)
      }
    });

    // 查询7日访问人数
    const last7DaysVisitors = await User.countDocuments({
      last_login_at: {
        $gte: last7Days
      }
    });

    // 查询30日访问人数
    const last30DaysVisitors = await User.countDocuments({
      last_login_at: {
        $gte: last30Days
      }
    });

    res.json({
      success: true,
      data: {
        online_count: onlineCount,
        yesterday_visitors: yesterdayVisitors,
        last_7_days_visitors: last7DaysVisitors,
        last_30_days_visitors: last30DaysVisitors,
        redis_available: redisAvailable // 🔒 新增：返回 Redis 连接状态
      }
    });
  } catch (error) {
    logger.error('[OnlineController] 获取在线统计失败:', error);
    res.status(500).json({
      success: false,
      message: '获取在线统计失败，请稍后重试'
    });
  }
};

/**
 * 管理员查询在线用户列表
 * GET /api/admin/online-users
 */
const getOnlineUsers = async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    
    const result = await OnlineManager.getOnlineUsers({
      page: parseInt(page, 10),
      limit: parseInt(limit, 10)
    });

    // 获取用户详细信息
    const userIds = result.users.map(u => u.userId);
    const users = await User.find({ _id: { $in: userIds } })
      .select('_id username phone avatar wechat_nickname last_login_at')
      .lean();

    // 合并用户信息和在线状态
    const usersWithOnlineStatus = result.users.map(onlineUser => {
      const userInfo = users.find(u => u._id.toString() === onlineUser.userId);
      return {
        ...onlineUser,
        user: userInfo ? {
          id: userInfo._id.toString(),
          username: userInfo.username || userInfo.wechat_nickname || '未知用户',
          phone: userInfo.phone,
          avatar: userInfo.avatar,
          last_login_at: userInfo.last_login_at
        } : null
      };
    });

    res.json({
      success: true,
      data: {
        users: usersWithOnlineStatus,
        pagination: {
          total: result.total,
          page: result.page,
          limit: result.limit,
          total_pages: Math.ceil(result.total / result.limit)
        }
      }
    });
  } catch (error) {
    logger.error('[OnlineController] 获取在线用户列表失败:', error);
    res.status(500).json({
      success: false,
      message: '获取在线用户列表失败，请稍后重试'
    });
  }
};

module.exports = {
  heartbeat,
  getOnlineStats,
  getOnlineUsers
};

