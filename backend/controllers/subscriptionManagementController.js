const Subscription = require('../models/Subscription');
const SubscriptionPlan = require('../models/SubscriptionPlan');
const UserCredit = require('../models/UserCredit');
const User = require('../models/User');
const CreditRecord = require('../models/CreditRecord');
const CreditService = require('../services/creditService');
const ScheduledTaskService = require('../services/scheduledTaskService');
const WechatNotificationService = require('../services/wechatNotificationService');
const mongoose = require('mongoose');
const logger = require('../utils/logger');

/**
 * 获取订阅管理统计信息
 */
const getSubscriptionStats = async (req, res) => {
  try {
    const now = new Date();
    now.setHours(0, 0, 0, 0); // 设置为今天的开始时间

    // 1. 冻结积分数量（使用新字段 points）
    // 包括：credit_status 为 'frozen' 的积分
    // 以及：订阅过期后，credit_status 为 'active' 但 credit_source 为 'subscription' 的积分
    const [frozenStatusCredits, expiredSubscriptions] = await Promise.all([
      // 统计 credit_status 为 'frozen' 的积分
      UserCredit.aggregate([
        {
          $match: {
            credit_status: 'frozen',
            points: { $gt: 0 }
          }
        },
        {
          $group: {
            _id: null,
            total_frozen: { $sum: '$points' }
          }
        }
      ]),
      // 获取所有已过期的订阅
      Subscription.find({
        status: 'expired',
        end_date: { $lt: now }
      }).select('user_id')
    ]);

    const frozenFromStatus = frozenStatusCredits[0]?.total_frozen || 0;
    
    // 统计订阅过期后，active状态的订阅积分（这些也应该算作冻结积分）
    const expiredUserIds = expiredSubscriptions.map(sub => sub.user_id).filter(Boolean);
    let frozenFromExpiredSubscriptions = 0;
    
    if (expiredUserIds.length > 0) {
      const expiredSubscriptionCredits = await UserCredit.aggregate([
        {
          $match: {
            user_id: { $in: expiredUserIds },
            credit_status: 'active',
            credit_source: 'subscription',
            points: { $gt: 0 }
          }
        },
        {
          $group: {
            _id: null,
            total_frozen: { $sum: '$points' }
          }
        }
      ]);
      frozenFromExpiredSubscriptions = expiredSubscriptionCredits[0]?.total_frozen || 0;
    }
    
    const totalFrozenCredits = frozenFromStatus + frozenFromExpiredSubscriptions;

    // 2. 总销售积分数量（通过订阅销售发放的积分，使用新字段 points）
    // 只统计 credit_source 为 'subscription' 的积分
    const totalSalesCreditsResult = await UserCredit.aggregate([
      {
        $match: {
          credit_source: 'subscription',
          points: { $gt: 0 }
        }
      },
      {
        $group: {
          _id: null,
          total_points: { $sum: '$points' }
        }
      }
    ]);
    const totalSalesCredits = totalSalesCreditsResult[0]?.total_points || 0;

    // 3. 订阅到期的用户数量（按用户去重，每个用户只统计一次）
    // 使用聚合查询，按用户分组，统计去重后的用户数
    const expiredUsersResult = await Subscription.aggregate([
      {
        $match: {
          status: 'expired',
          end_date: { $lt: now },
          user_id: { $ne: null }
        }
      },
      {
        $group: {
          _id: '$user_id' // 按用户ID分组
        }
      },
      {
        $count: 'total' // 统计用户数
      }
    ]);
    const expiredCount = expiredUsersResult[0]?.total || 0;

    res.json({
      success: true,
      data: {
        frozen_credits: totalFrozenCredits,
        total_sales_credits: totalSalesCredits, // 改为总销售积分数量
        expired_count: expiredCount
      }
    });
  } catch (error) {
    logger.error('Get subscription stats error:', error);
    res.status(500).json({
      success: false,
      message: '获取统计信息失败'
    });
  }
};

/**
 * 获取订阅到期的用户列表
 * 逻辑：显示所有已到期的订阅（end_date < 今天）
 */
const getExpiringUsers = async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const skip = (page - 1) * limit;

    // 计算日期：今天
    const now = new Date();
    now.setHours(0, 0, 0, 0); // 设置为今天的开始时间

    // 使用聚合查询，按用户分组，每个用户只取最新的订阅记录
    const pipeline = [
      {
        $match: {
          status: 'expired',
          end_date: { $lt: now },
          user_id: { $ne: null } // 过滤掉user_id为null的订阅
        }
      },
      {
        $sort: { user_id: 1, end_date: -1 } // 先按用户ID排序，再按结束日期降序（最新的在前）
      },
      {
        $group: {
          _id: '$user_id',
          latest_subscription: { $first: '$$ROOT' } // 取每个用户的第一条（最新的）订阅记录
        }
      },
      {
        $replaceRoot: { newRoot: '$latest_subscription' } // 将latest_subscription提升为根文档
      },
      {
        $sort: { end_date: 1 } // 按结束日期升序排序（最早过期的在前）
      }
    ];

    // 先获取总数（去重后的用户数）
    const totalCountPipeline = [
      ...pipeline.slice(0, -1), // 去掉最后的排序
      { $count: 'total' }
    ];
    
    const totalResult = await Subscription.aggregate(totalCountPipeline);
    const total = totalResult[0]?.total || 0;

    // 获取分页数据
    const paginationPipeline = [
      ...pipeline,
      { $skip: skip },
      { $limit: parseInt(limit) }
    ];

    const subscriptions = await Subscription.aggregate(paginationPipeline);

    // 如果没有订阅记录，直接返回空结果
    if (!subscriptions || subscriptions.length === 0) {
      return res.json({
        success: true,
        data: {
          users: [],
          pagination: {
            current_page: parseInt(page),
            total_pages: 0,
            total_items: 0,
            items_per_page: parseInt(limit)
          }
        }
      });
    }

    // 填充用户和套餐信息
    // 确保 user_id 和 plan_id 正确转换为 ObjectId
    const userIds = [];
    const planIds = [];
    
    subscriptions.forEach(sub => {
      if (sub.user_id) {
        try {
          const userId = sub.user_id instanceof mongoose.Types.ObjectId 
            ? sub.user_id 
            : new mongoose.Types.ObjectId(sub.user_id);
          if (!userIds.find(id => id.toString() === userId.toString())) {
            userIds.push(userId);
          }
        } catch (e) {
          logger.warn('无效的 user_id:', sub.user_id);
        }
      }
      
      if (sub.plan_id) {
        try {
          const planId = sub.plan_id instanceof mongoose.Types.ObjectId 
            ? sub.plan_id 
            : new mongoose.Types.ObjectId(sub.plan_id);
          if (!planIds.find(id => id.toString() === planId.toString())) {
            planIds.push(planId);
          }
        } catch (e) {
          logger.warn('无效的 plan_id:', sub.plan_id);
        }
      }
    });

    const [usersData, plansData] = await Promise.all([
      userIds.length > 0 ? User.find({ _id: { $in: userIds } }).select('username phone wechat_openid wechat_nickname').lean() : [],
      planIds.length > 0 ? SubscriptionPlan.find({ _id: { $in: planIds } }).select('name price').lean() : []
    ]);

    // 创建映射
    const userMap = new Map();
    usersData.forEach(user => {
      userMap.set(user._id.toString(), user);
    });

    const planMap = new Map();
    plansData.forEach(plan => {
      planMap.set(plan._id.toString(), plan);
    });

    // 获取所有用户的冻结积分信息
    const frozenCreditsMap = new Map();
    if (userIds.length > 0) {
      const frozenCredits = await UserCredit.find({
        user_id: { $in: userIds },
        credit_source: 'subscription',
        credit_status: { $in: ['active', 'frozen'] },
        points: { $gt: 0 }
      });
      
      frozenCredits.forEach(credit => {
        const userId = credit.user_id?.toString();
        if (userId) {
          if (!frozenCreditsMap.has(userId)) {
            frozenCreditsMap.set(userId, 0);
          }
          frozenCreditsMap.set(userId, frozenCreditsMap.get(userId) + credit.points);
        }
      });
    }

    // 格式化数据
    const users = subscriptions.map(sub => {
      // 确保 user_id 和 plan_id 正确转换为字符串用于查找
      const userIdStr = sub.user_id 
        ? (sub.user_id instanceof mongoose.Types.ObjectId ? sub.user_id.toString() : String(sub.user_id))
        : null;
      const planIdStr = sub.plan_id 
        ? (sub.plan_id instanceof mongoose.Types.ObjectId ? sub.plan_id.toString() : String(sub.plan_id))
        : null;
      
      const user = userIdStr ? userMap.get(userIdStr) : null;
      const plan = planIdStr ? planMap.get(planIdStr) : null;
      
      // 计算已过期天数（向下取整）
      const endDate = new Date(sub.end_date);
      endDate.setHours(23, 59, 59, 999); // 设置为结束日期的结束时间
      const daysExpired = Math.floor((now - endDate) / (1000 * 60 * 60 * 24));
      const totalFrozen = userIdStr ? (frozenCreditsMap.get(userIdStr) || 0) : 0;
      
      return {
        subscription_id: sub._id,
        user_id: sub.user_id instanceof mongoose.Types.ObjectId ? sub.user_id : (userIdStr ? new mongoose.Types.ObjectId(userIdStr) : null),
        username: user?.username || '未知用户',
        phone: user?.phone || '',
        wechat_openid: user?.wechat_openid || null,
        plan_name: plan?.name || '',
        end_date: sub.end_date,
        days_expired: daysExpired, // 已过期天数
        total_frozen: totalFrozen // 冻结积分数量
      };
    });

    res.json({
      success: true,
      data: {
        users,
        pagination: {
          current_page: parseInt(page),
          total_pages: Math.ceil(total / limit),
          total_items: total,
          items_per_page: parseInt(limit)
        }
      }
    });
  } catch (error) {
    logger.error('Get expired users error:', error);
    res.status(500).json({
      success: false,
      message: '获取订阅到期用户列表失败'
    });
  }
};

/**
 * 获取积分冻结的用户列表
 * 逻辑：显示所有有冻结积分的用户
 */
const getUsersWithExpiringFrozenCredits = async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const skip = (page - 1) * limit;

    // 计算日期范围：用于判断订阅是否过期
    const now = new Date();
    now.setHours(0, 0, 0, 0); // 设置为今天的开始时间

    logger.debug('🔍 [积分冻结查询] 查询参数:', {
      now: now.toISOString()
    });

    // 查找所有冻结积分（frozen_at 不为 null，且 points > 0）
    // 同时查找订阅已过期但积分状态仍为 active 的订阅积分（应该被冻结但还没冻结）
    const allFrozenCredits = await UserCredit.find({
      $or: [
        {
          credit_status: 'frozen',
          points: { $gt: 0 },
          frozen_at: { $ne: null, $exists: true }
        },
        {
          // 查找订阅已过期但积分状态仍为 active 的订阅积分
          credit_status: 'active',
          credit_source: 'subscription',
          points: { $gt: 0 }
        }
      ]
    })
      .populate('user_id', 'username phone wechat_openid')
      .sort({ frozen_at: 1 });

    logger.debug('📊 [积分冻结] 查询到的冻结积分总数:', allFrozenCredits.length);

    // 按用户分组统计（过滤掉user_id为null的积分）
    const userMap = new Map();
    let processedCount = 0;
    let filteredCount = 0;

    // 获取所有用户的订阅信息，用于判断订阅是否过期
    const userIds = [...new Set(allFrozenCredits
      .filter(credit => credit.user_id)
      .map(credit => {
        const userId = credit.user_id?._id || credit.user_id;
        return userId ? (userId.toString ? userId.toString() : userId) : null;
      })
      .filter(Boolean))];
    
    // 将 userIds 转换为 ObjectId
    const userIdsObjectIds = userIds.map(id => {
      try {
        return mongoose.Types.ObjectId.isValid(id) ? new mongoose.Types.ObjectId(id) : id;
      } catch (error) {
        return id;
      }
    });
    
    const subscriptions = await Subscription.find({
      user_id: { $in: userIdsObjectIds },
      status: { $in: ['active', 'expired', 'pending'] }
    }).select('user_id end_date status');
    
    const userSubscriptionsMap = new Map();
    const userHasActiveSubscription = new Map(); // 记录用户是否有有效订阅
    
    subscriptions.forEach(sub => {
      const userId = sub.user_id.toString();
      if (!userSubscriptionsMap.has(userId)) {
        userSubscriptionsMap.set(userId, []);
      }
      userSubscriptionsMap.get(userId).push(sub);
      
      // 检查是否有有效订阅（状态为active且未过期）
      if (sub.status === 'active' && sub.end_date > now) {
        userHasActiveSubscription.set(userId, true);
      }
    });

    allFrozenCredits
      .filter(credit => credit.user_id) // 过滤掉user_id为null的积分
      .forEach(credit => {
        processedCount++;
        const userId = credit.user_id?._id?.toString() || credit.user_id?.toString();
        if (!userId) return; // 跳过无效的用户ID
        
        let frozenDate = null;
        let cleanupDate = null;
        
        // 如果积分已经是冻结状态，使用 frozen_at
        if (credit.credit_status === 'frozen' && credit.frozen_at) {
          frozenDate = new Date(credit.frozen_at);
          frozenDate.setHours(0, 0, 0, 0);
          cleanupDate = new Date(frozenDate);
          cleanupDate.setDate(cleanupDate.getDate() + 30);
          cleanupDate.setHours(23, 59, 59, 999);
        } else if (credit.credit_status === 'active' && credit.credit_source === 'subscription') {
          // 如果积分是 active 状态，检查用户是否有有效订阅
          // 如果有有效订阅，跳过（积分应该可用，不应该显示为冻结）
          if (userHasActiveSubscription.get(userId)) {
            filteredCount++;
            return;
          }
          
          // 如果没有有效订阅，检查订阅是否过期
          const userSubs = userSubscriptionsMap.get(userId) || [];
          const expiredSub = userSubs.find(sub => 
            sub.status === 'expired' && 
            sub.end_date < now &&
            sub.end_date >= new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000) // 60天内过期的订阅
          );
          
          if (expiredSub) {
            // 订阅已过期，使用订阅结束日期作为冻结日期
            frozenDate = new Date(expiredSub.end_date);
            frozenDate.setHours(0, 0, 0, 0);
            cleanupDate = new Date(frozenDate);
            cleanupDate.setDate(cleanupDate.getDate() + 30);
            cleanupDate.setHours(23, 59, 59, 999);
          } else {
            // 订阅未过期或没有订阅记录，跳过
            filteredCount++;
            return;
          }
        } else {
          // 其他情况，跳过
          filteredCount++;
          return;
        }
        
        if (!frozenDate || !cleanupDate) {
          filteredCount++;
          return;
        }
        
        // 计算冻结天数（冻结日期到现在的天数）
        const frozenDays = Math.floor((now - frozenDate) / (1000 * 60 * 60 * 24));
        
        // 计算清理日期（冻结日期 + 30天）
        const daysLeft = 30 - frozenDays; // 剩余保留天数
        
        // 再次检查：如果用户有有效订阅，不应该显示为冻结积分
        // 这可能是订阅时间刚被修改，但积分状态还没同步的情况
        if (userHasActiveSubscription.get(userId)) {
          filteredCount++;
          return;
        }
        
        // 显示所有冻结积分，不再限制"7天内清理"
        // 清理操作由管理员手动决定
        
        if (!userMap.has(userId)) {
          userMap.set(userId, {
            user_id: credit.user_id?._id || credit.user_id,
            username: credit.user_id?.username || '未知用户',
            phone: credit.user_id?.phone || '',
            wechat_openid: credit.user_id?.wechat_openid || '',
            total_frozen: 0,
            frozen_at: frozenDate,
            cleanup_date: cleanupDate,
            days_left: daysLeft, // 剩余保留天数（负数表示已超过30天）
            frozen_days: frozenDays // 已冻结天数
          });
        }
        const user = userMap.get(userId);
        if (user) {
          user.total_frozen += credit.points || 0;
        }
      });

    logger.debug('📊 [积分冻结] 处理统计:', {
      totalFrozenCredits: allFrozenCredits.length,
      processedCount,
      filteredCount,
      validUsers: userMap.size
    });

    const users = Array.from(userMap.values())
      .sort((a, b) => {
        // 优先显示已超过30天的（days_left < 0），然后按剩余天数排序
        if (a.days_left < 0 && b.days_left >= 0) return -1;
        if (a.days_left >= 0 && b.days_left < 0) return 1;
        return a.days_left - b.days_left;
      })
      .slice(skip, skip + parseInt(limit)); // 分页
    
    // 统计有效的用户数量（有user_id的积分记录对应的唯一用户数）
    const total = userMap.size;

    logger.debug('✅ [积分冻结] 返回数据:', {
      usersCount: users.length,
      totalUsers: total,
      page,
      limit
    });

    res.json({
      success: true,
      data: {
        users,
        pagination: {
          current_page: parseInt(page),
          total_pages: Math.ceil(total / limit),
          total_items: total,
          items_per_page: parseInt(limit)
        }
      }
    });
  } catch (error) {
    logger.error('❌ [积分冻结] 获取失败:', error);
    res.status(500).json({
      success: false,
      message: '获取积分冻结用户列表失败'
    });
  }
};

/**
 * 批量发送通知（订阅到期提醒）
 */
const sendExpiryNotifications = async (req, res) => {
  try {
    const { user_ids, custom_message } = req.body;

    if (!user_ids || !Array.isArray(user_ids) || user_ids.length === 0) {
      return res.status(400).json({
        success: false,
        message: '用户ID列表不能为空'
      });
    }

    const results = [];
    const errors = [];

    for (const userId of user_ids) {
      try {
        const user = await User.findById(userId);
        if (!user || !user.wechat_openid) {
          errors.push({ user_id: userId, error: '用户不存在或未绑定微信' });
          continue;
        }

        const subscription = await Subscription.getCurrentSubscription(userId);
        if (!subscription) {
          errors.push({ user_id: userId, error: '用户没有活跃订阅' });
          continue;
        }

        const result = await WechatNotificationService.sendSubscriptionExpiryReminder(
          user.wechat_openid,
          subscription,
          custom_message || ''
        );

        results.push({
          user_id: userId,
          username: user.username,
          success: result.success,
          message: result.message || '发送成功'
        });
      } catch (error) {
        errors.push({
          user_id: userId,
          error: error.message
        });
      }
    }

    res.json({
      success: true,
      data: {
        sent: results.length,
        failed: errors.length,
        results,
        errors
      }
    });
  } catch (error) {
    logger.error('Send expiry notifications error:', error);
    res.status(500).json({
      success: false,
      message: '发送通知失败'
    });
  }
};

/**
 * 批量发送通知（积分冻结提醒）
 */
const sendCreditFreezeNotifications = async (req, res) => {
  try {
    const { user_ids, custom_message } = req.body;

    if (!user_ids || !Array.isArray(user_ids) || user_ids.length === 0) {
      return res.status(400).json({
        success: false,
        message: '用户ID列表不能为空'
      });
    }

    const results = [];
    const errors = [];

    for (const userId of user_ids) {
      try {
        const user = await User.findById(userId);
        if (!user || !user.wechat_openid) {
          errors.push({ user_id: userId, error: '用户不存在或未绑定微信' });
          continue;
        }

        const frozenCredits = await UserCredit.find({
          user_id: userId,
          credit_status: 'frozen',
          points: { $gt: 0 }
        });

        if (frozenCredits.length === 0) {
          errors.push({ user_id: userId, error: '用户没有冻结积分' });
          continue;
        }

        const totalFrozen = frozenCredits.reduce((sum, credit) => sum + (credit.points || 0), 0);
        const oldestFrozen = frozenCredits.sort((a, b) => a.frozen_at - b.frozen_at)[0];

        const result = await WechatNotificationService.sendCreditFreezeReminder(
          user.wechat_openid,
          {
            total_frozen: totalFrozen,
            frozen_at: oldestFrozen.frozen_at
          },
          custom_message || ''
        );

        results.push({
          user_id: userId,
          username: user.username,
          success: result.success,
          message: result.message || '发送成功'
        });
      } catch (error) {
        errors.push({
          user_id: userId,
          error: error.message
        });
      }
    }

    res.json({
      success: true,
      data: {
        sent: results.length,
        failed: errors.length,
        results,
        errors
      }
    });
  } catch (error) {
    logger.error('Send credit freeze notifications error:', error);
    res.status(500).json({
      success: false,
      message: '发送通知失败'
    });
  }
};

/**
 * 清理单个用户的冻结积分和订阅记录
 * 同时清理用户的订阅记录和订阅积分
 */
const cleanUserFrozenCredits = async (req, res) => {
  try {
    const { userId } = req.params;

    if (!userId) {
      return res.status(400).json({
        success: false,
        message: '用户ID不能为空'
      });
    }

    // 获取用户信息
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: '用户不存在'
      });
    }

    // 查找该用户的所有冻结积分（包括active和frozen状态的订阅积分）
    const frozenCredits = await UserCredit.find({
      user_id: userId,
      credit_source: 'subscription',
      credit_status: { $in: ['active', 'frozen'] },
      points: { $gt: 0 }
    });

    // 查找该用户的所有过期订阅记录
    const expiredSubscriptions = await Subscription.find({
      user_id: userId,
      status: 'expired'
    });

    const totalExpired = frozenCredits.reduce((sum, credit) => sum + credit.points, 0);
    const subscriptionCount = expiredSubscriptions.length;

    // 如果没有需要清理的内容，直接返回
    if (frozenCredits.length === 0 && expiredSubscriptions.length === 0) {
      return res.json({
        success: true,
        data: {
          cleaned_count: 0,
          total_expired: 0,
          subscription_count: 0,
          message: '该用户没有需要清理的冻结积分和订阅记录'
        }
      });
    }

    const balanceBefore = user.credits_balance || 0;
    const balanceAfter = Math.max(0, balanceBefore - totalExpired);

    // 更新用户积分余额
    if (totalExpired > 0) {
      await User.findByIdAndUpdate(userId, {
        $inc: { credits_balance: -totalExpired }
      });
    }

    // 将冻结积分标记为过期并清零
    if (frozenCredits.length > 0) {
      const creditIds = frozenCredits.map(c => c._id);
      await UserCredit.updateMany(
        {
          _id: { $in: creditIds },
          credit_source: 'subscription',
          points: { $gt: 0 }
        },
        {
          $set: {
            points: 0, // 积分被完全扣除，保持当前状态
            points: 0
          }
        }
      );
    }

    // 删除过期订阅记录
    if (expiredSubscriptions.length > 0) {
      const subscriptionIds = expiredSubscriptions.map(s => s._id);
      await Subscription.deleteMany({
        _id: { $in: subscriptionIds }
      });
    }

    // 创建积分记录（如果有积分被清理）
    if (totalExpired > 0) {
      await CreditRecord.create({
        user_id: userId,
        type: 'penalty',
        amount: -totalExpired,
        balance_before: balanceBefore,
        balance_after: balanceAfter,
        description: `管理员手动清理冻结积分 ${totalExpired} 积分${subscriptionCount > 0 ? `，删除 ${subscriptionCount} 条订阅记录` : ''}`,
        metadata: {
          credit_ids: frozenCredits.map(c => c._id),
          subscription_ids: expiredSubscriptions.map(s => s._id),
          cleaned_at: new Date(),
          cleaned_by: 'admin',
          manual_cleanup: true
        }
      });
    }

    logger.info(`✅ [清理用户] 用户 ${userId} 清理了 ${frozenCredits.length} 条积分记录（共 ${totalExpired} 积分），删除了 ${subscriptionCount} 条订阅记录`);

    res.json({
      success: true,
      data: {
        cleaned_count: frozenCredits.length,
        total_expired: totalExpired,
        subscription_count: subscriptionCount,
        balance_before: balanceBefore,
        balance_after: balanceAfter
      }
    });
  } catch (error) {
    logger.error('❌ [清理用户] 失败:', error);
    res.status(500).json({
      success: false,
      message: '清理用户失败: ' + error.message
    });
  }
};

/**
 * 定时任务管理
 */
const manageScheduledTask = async (req, res) => {
  try {
    const { action, schedule, taskType } = req.body;

    // 检查订阅过期任务
    if (taskType === 'checkSubscriptionExpiry') {
      switch (action) {
        case 'start':
          const startCheckResult = ScheduledTaskService.startCheckSubscriptionExpiryTask(schedule);
          return res.json({
            success: true,
            data: startCheckResult
          });

        case 'stop':
          const stopCheckResult = ScheduledTaskService.stopCheckSubscriptionExpiryTask();
          return res.json({
            success: true,
            data: stopCheckResult
          });

        case 'execute':
          const executeCheckResult = await ScheduledTaskService.executeCheckSubscriptionExpiryTask();
          return res.json({
            success: true,
            data: executeCheckResult
          });

        default:
          return res.status(400).json({
            success: false,
            message: '不支持的操作'
          });
      }
    }

    // 清理过期积分任务已删除，请使用 jobs/creditCleanupJob.js 中的 runCleanupManually() 手动执行
    return res.status(400).json({
      success: false,
      message: '清理过期积分任务已删除。请使用 jobs/creditCleanupJob.js 中的 runCleanupManually() 函数手动执行清理任务。'
    });
  } catch (error) {
    logger.error('Manage scheduled task error:', error);
    res.status(500).json({
      success: false,
      message: '操作失败: ' + error.message
    });
  }
};

module.exports = {
  getSubscriptionStats,
  getExpiringUsers,
  getUsersWithExpiringFrozenCredits,
  sendExpiryNotifications,
  sendCreditFreezeNotifications,
  manageScheduledTask,
  cleanUserFrozenCredits
};

