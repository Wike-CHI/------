/**
 * 用户CRUD操作模块
 */

const User = require('../../models/User');
const CreditRecord = require('../../models/CreditRecord');
const Subscription = require('../../models/Subscription');
const SubscriptionPlan = require('../../models/SubscriptionPlan');
const AIGeneration = require('../../models/AIGeneration');
const mongoose = require('mongoose');
const { safeMap, safeObjectId, safePromiseAll } = require('../../utils/safeHelpers');
const { normalizeUser } = require('../../middleware/dataNormalization');
const logger = require('../../utils/logger');
const { checkUserPermission, checkUserExists } = require('./helpers');

// 获取用户列表（管理员）
const getUsers = async (req, res) => {
  try {
    const { page = 1, limit = 20, search = '', sort = '-created_at', status = '' } = req.query;
    
    const query = {};
    
    // 搜索条件（支持用户名、手机号、微信ID）
    if (search) {
      query.$or = [
        { username: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
        { wechat_nickname: { $regex: search, $options: 'i' } }
      ];
    }
    
    // 移除状态筛选：不再显示已封禁状态
    // 所有用户都显示，不进行状态筛选

    const skip = (page - 1) * limit;
    
    const [users, total] = await Promise.all([
      User.find(query)
        // 排除敏感字段，但确保包含微信相关字段（wechat_openid 用于判断是否绑定微信）
        .select('-password_hash -role')
        .sort(sort)
        .skip(skip)
        .limit(parseInt(limit)),
      User.countDocuments(query)
    ]);

    // 获取每个用户的订阅信息和生成次数统计（安全检查）
    const userIds = safeMap(users || [], user => safeObjectId(user?._id)).filter(Boolean);
    
    // 获取每个用户的订阅信息（不限制状态，获取最新的订阅记录）
    const subscriptions = await Subscription.find({
      user_id: { $in: userIds }
    }).populate('plan_id', 'name').sort({ created_at: -1 });
    
    // 创建用户ID到订阅的映射（每个用户只取最新的订阅记录，无论状态）
    const subscriptionMap = {};
    subscriptions.forEach(sub => {
      const userId = sub.user_id.toString();
      if (!subscriptionMap[userId]) {
        subscriptionMap[userId] = sub;
      }
    });
    
    // 获取每个用户的积分统计（按类型和状态分类）
    const UserCredit = require('../../models/UserCredit');
    const creditStats = await UserCredit.aggregate([
      {
        $match: {
          user_id: { $in: userIds.map(id => new mongoose.Types.ObjectId(id)) }
        }
      },
      {
        $group: {
          _id: {
            user_id: '$user_id',
            credit_source: '$credit_source',
            credit_status: '$credit_status'
          },
          total_points: { $sum: '$points' }
        }
      }
    ]);
    
    // 创建用户ID到积分统计的映射
    const creditStatsMap = {};
    const now = new Date();
    
    creditStats.forEach(stat => {
      const userId = stat._id.user_id.toString();
      if (!creditStatsMap[userId]) {
        creditStatsMap[userId] = {
          subscription_credits: 0,  // 订阅积分（active状态，且订阅有效）
          reward_credits: 0,        // 奖励积分（active状态）
          frozen_credits: 0         // 冻结积分（frozen状态，包括订阅和奖励）
        };
      }
      
      const source = stat._id.credit_source;
      const status = stat._id.credit_status;
      const points = stat.total_points;
      
      // 检查用户是否有有效订阅
      const subscription = subscriptionMap[userId];
      const hasActiveSubscription = subscription && 
        subscription.status === 'active' && 
        subscription.end_date > now;
      
      if (status === 'active') {
        if (source === 'subscription') {
          // 如果订阅已过期，即使积分状态是active，也应该视为冻结积分
          if (hasActiveSubscription) {
            creditStatsMap[userId].subscription_credits += points;
          } else {
            // 订阅已过期，active状态的订阅积分应该显示为冻结积分
            creditStatsMap[userId].frozen_credits += points;
          }
        } else if (source === 'reward') {
          creditStatsMap[userId].reward_credits += points;
        }
      } else if (status === 'frozen') {
        // 如果积分状态是frozen，需要检查用户是否有有效订阅
        if (source === 'subscription') {
          // 如果用户有有效订阅，即使积分记录状态是frozen，也应该显示为订阅积分（已解冻）
          if (hasActiveSubscription) {
            creditStatsMap[userId].subscription_credits += points;
          } else {
            // 用户没有有效订阅，显示为冻结积分
            creditStatsMap[userId].frozen_credits += points;
          }
        } else if (source === 'reward') {
          // 奖励积分不应该被冻结，但如果状态是frozen，仍然显示为冻结积分
          creditStatsMap[userId].frozen_credits += points;
        }
      }
    });
    
    // 获取用户总积分余额（从User表，这是所有积分的总和）
    const userCreditsMap = {};
    users.forEach(user => {
      const userId = user._id?.toString();
      if (userId) {
        userCreditsMap[userId] = user.credits_balance || 0;
      }
    });
    const generationStats = await AIGeneration.aggregate([
      {
        $match: {
          user_id: { $in: userIds }
        }
      },
      {
        $group: {
          _id: '$user_id',
          totalGenerations: { $sum: 1 }
        }
      }
    ]);

    // 创建生成次数的映射（安全检查）
    const generationCountMap = {};
    (generationStats || []).forEach(stat => {
      if (stat?._id) {
        generationCountMap[stat._id.toString()] = stat.totalGenerations || 0;
      }
    });

    // 将生成次数、订阅信息和积分统计添加到用户对象中（安全检查）
    const usersWithStats = safeMap(users || [], user => {
      if (!user) return null;
      
      // 先标准化用户数据，确保所有字段（包括微信字段）都被正确包含
      const normalizedUser = normalizeUser(user);
      const userId = user._id?.toString();
      
      // 添加生成次数统计
      normalizedUser.totalGenerations = generationCountMap[userId] || 0;
      
      // 添加订阅信息（如果有订阅记录，无论状态都显示）
      const subscription = subscriptionMap[userId];
      if (subscription) {
        normalizedUser.subscription = {
          start_date: subscription.start_date,
          end_date: subscription.end_date,
          status: subscription.status,
          plan_name: subscription.plan_id?.name || ''
        };
      }
      
      // 添加积分统计（三类积分）
      // 注意：在统计时已经根据订阅状态正确处理了订阅积分的显示
      // 如果订阅已过期，active状态的订阅积分已经显示为冻结积分
      const credits = creditStatsMap[userId] || {
        subscription_credits: 0,
        reward_credits: 0,
        frozen_credits: 0
      };
      
      // 总积分应该使用User表中的credits_balance（这是所有积分的真实总和）
      // 包括active、frozen、expired等所有状态的积分
      const totalCredits = userCreditsMap[userId] || 0;
      
      normalizedUser.credits = {
        subscription: credits.subscription_credits,
        reward: credits.reward_credits,
        frozen: credits.frozen_credits,
        total: totalCredits  // 使用User表中的总积分余额
      };
      
      // 如果没有订阅记录，不设置 subscription 字段，前端会显示"无订阅"
      return normalizedUser;
    });

    res.json({
      success: true,
      data: {
        users: usersWithStats,
        pagination: {
          current_page: parseInt(page),
          total_pages: Math.ceil(total / limit),
          total_items: total,
          items_per_page: parseInt(limit)
        }
      }
    });
  } catch (error) {
    logger.error('Get users error:', error);
    res.status(500).json({
      success: false,
      message: '获取用户列表失败'
    });
  }
};

// 获取单个用户详情
const getUserById = async (req, res) => {
  try {
    const { id } = req.params;
    
    const user = await User.findById(id)
      .select('-password_hash -role');
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: '用户不存在'
      });
    }

    // 获取用户的订阅信息（获取最新的订阅记录，不限制状态）
    const latestSubscription = await Subscription.findOne({
      user_id: user._id
    })
      .populate('plan_id', 'name')
      .sort({ created_at: -1 })
      .catch(() => null);
    
    // 获取用户统计信息（使用safePromiseAll防止单个失败影响整体）
    const [creditStats, generationStats] = await safePromiseAll([
      CreditRecord.getUserCreditStats(user._id).catch(() => ({ current_balance: 0, stats: [] })),
      AIGeneration.aggregate([
        { $match: { user_id: user._id } },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            total_credits: { $sum: '$credits_used' }
          }
        }
      ]).catch(() => [])
    ]);

    // 获取用户积分详情（区分订阅积分、奖励积分、冻结积分）
    const CreditService = require('../../services/creditService');
    const UserCredit = require('../../models/UserCredit');
    const now = new Date();
    
    // 检查用户是否有有效订阅
    const hasActiveSubscription = latestSubscription && 
      latestSubscription.status === 'active' && 
      latestSubscription.end_date > now;
    
    // 获取所有积分统计
    const creditStatsDetails = await UserCredit.aggregate([
      {
        $match: {
          user_id: user._id
        }
      },
      {
        $group: {
          _id: {
            credit_source: '$credit_source',
            credit_status: '$credit_status'
          },
          total_points: { $sum: '$points' }
        }
      }
    ]);
    
    // 计算订阅积分、奖励积分、冻结积分
    let subscription_credits = 0;
    let reward_credits = 0;
    let frozen_credits = 0;
    
    creditStatsDetails.forEach(stat => {
      const source = stat._id.credit_source;
      const status = stat._id.credit_status;
      const points = stat.total_points;
      
      if (status === 'active') {
        if (source === 'subscription') {
          // 如果订阅有效，active状态的订阅积分计入订阅积分；否则计入冻结积分
          if (hasActiveSubscription) {
            subscription_credits += points;
          } else {
            frozen_credits += points; // 订阅过期，active状态的订阅积分视为冻结
          }
        } else if (source === 'reward') {
          reward_credits += points;
        }
      } else if (status === 'frozen') {
        if (source === 'subscription') {
          // 如果订阅有效，frozen状态的订阅积分计入订阅积分（已解冻）；否则计入冻结积分
          if (hasActiveSubscription) {
            subscription_credits += points;
          } else {
            frozen_credits += points; // 冻结的订阅积分
          }
        } else if (source === 'reward') {
          frozen_credits += points; // 奖励积分不应该被冻结，但如果状态是frozen，仍然计入冻结积分
        }
      }
    });

    // 格式化订阅信息
    let subscriptionData = null;
    if (latestSubscription) {
      subscriptionData = {
        start_date: latestSubscription.start_date,
        end_date: latestSubscription.end_date,
        status: latestSubscription.status,
        plan_name: latestSubscription.plan_id?.name || ''
      };
    }

    res.json({
      success: true,
      data: {
        user,
        subscription: subscriptionData,
        credits: {
          subscription_credits,
          reward_credits,
          frozen_credits,
          total: user.credits_balance || 0
        },
        stats: {
          credits: creditStats,
          generations: generationStats
        }
      }
    });
  } catch (error) {
    logger.error('Get user by ID error:', error);
    res.status(500).json({
      success: false,
      message: '获取用户信息失败'
    });
  }
};

// 更新用户信息
const updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    let updates = req.body;
    
    // 检查权限：用户只能更新自己的信息，管理员可以更新任何用户
    const permissionCheck = checkUserPermission(req, id);
    if (!permissionCheck.allowed) {
      return res.status(permissionCheck.error.statusCode).json({
        success: false,
        message: '无权修改此用户信息'
      });
    }

    const userCheck = await checkUserExists(id);
    if (!userCheck.exists) {
      return res.status(userCheck.error.statusCode).json(userCheck.error);
    }
    const user = userCheck.user;

    // 限制普通用户可以更新的字段
    const allowedUpdates = ['username', 'phone', 'avatar', 'wechat_nickname', 'business_type'];
    const adminOnlyUpdates = ['credits_balance']; // 🔒 已删除：role 字段已废弃
    const restrictedFields = ['phone', 'wechat_nickname', 'business_type']; // 30天限制字段
    
    // 处理前端传来的字段名映射
    const fieldMapping = {
      'credits': 'credits_balance'
      // 🔒 已删除：'membership': 'role' - 会员系统已废弃
    };
    
    // 映射前端字段名到后端字段名
    const mappedUpdates = {};
    Object.keys(updates).forEach(key => {
      const backendKey = fieldMapping[key] || key;
      mappedUpdates[backendKey] = updates[key];
    });
    updates = mappedUpdates;
    
    if (req.userType !== 'admin') {
      // 【安全修复】如果更新微信 openid 或 unionid，需要先验证手机号（防止未授权换绑）
      const isUpdatingWechat = (updates.wechat_openid && updates.wechat_openid !== user.wechat_openid) ||
                               (updates.wechat_unionid && updates.wechat_unionid !== user.wechat_unionid);
      
      if (isUpdatingWechat) {
        const { getRedisClientSync, isRedisConnected } = require('../../config/redis');
        if (isRedisConnected()) {
          const client = getRedisClientSync();
          const verifyToken = await client.get(`phone_verify:${id}`);
          if (!verifyToken) {
            return res.status(403).json({
              success: false,
              message: '换绑微信需要先验证手机号，请先完成手机号验证'
            });
          }
          // 验证后删除令牌（一次性使用）
          await client.del(`phone_verify:${id}`);
        } else {
          // Redis 不可用时，要求用户必须有手机号且已验证
          if (!user.phone) {
            return res.status(403).json({
              success: false,
              message: '换绑微信需要先绑定并验证手机号'
            });
          }
        }
      }
      
      // 移除普通用户不能修改的字段
      // 但保留 wechat_openid 和 wechat_unionid（用于微信换绑，但需要安全检查）
      const specialFields = ['wechat_openid', 'wechat_unionid'];
      Object.keys(updates).forEach(key => {
        if (!allowedUpdates.includes(key) && !specialFields.includes(key)) {
          delete updates[key];
        }
      });

      // 用户可以单独更新任何字段
      const updateKeys = Object.keys(updates);
      if (updateKeys.length === 1) {
        const [onlyField] = updateKeys;
        if (!allowedUpdates.includes(onlyField) && !specialFields.includes(onlyField)) {
          delete updates[onlyField];
        }
      }

      // 检查30天修改限制（仅对普通用户）
      const hasRestrictedUpdates = Object.keys(updates).some(key => 
        restrictedFields.includes(key) && updates[key] !== user[key]
      );

      if (hasRestrictedUpdates) {
        const canUpdateResult = user.canUpdateProfile();
        if (!canUpdateResult.canUpdate) {
          return res.status(400).json({
            success: false,
            message: canUpdateResult.message,
            data: {
              remainingDays: canUpdateResult.remainingDays,
              lastUpdated: user.profile_last_updated
            }
          });
        }
      }
    } else {
      // 管理员可以更新所有字段，但需要处理字段映射
      // 注意：subscription_start_date 和 subscription_end_date 需要保留，用于后续处理
      const adminAllowedUpdates = [...allowedUpdates, ...adminOnlyUpdates, 'subscription_start_date', 'subscription_end_date'];
      Object.keys(updates).forEach(key => {
        if (!adminAllowedUpdates.includes(key)) {
          delete updates[key];
        }
      });
    }

    // 检查用户名是否已存在
    if (updates.username && updates.username !== user.username) {
      const existingUser = await User.findOne({ 
        username: updates.username,
        _id: { $ne: id }
      });
      
      if (existingUser) {
        return res.status(400).json({
          success: false,
          message: '用户名已被使用'
        });
      }
    }

    // 检查手机号是否已存在
    if (updates.phone && updates.phone !== user.phone) {
      const existingUser = await User.findOne({ 
        phone: updates.phone,
        _id: { $ne: id }
      });
      
      if (existingUser) {
        return res.status(400).json({
          success: false,
          message: '手机号已被使用'
        });
      }
    }

    // 【安全修复】检查微信 openid 是否已被其他用户使用（防止账号被替换）
    if (updates.wechat_openid && updates.wechat_openid !== user.wechat_openid) {
      const existingUser = await User.findOne({ 
        wechat_openid: updates.wechat_openid,
        _id: { $ne: id }
      });
      
      if (existingUser) {
        return res.status(400).json({
          success: false,
          message: '该微信账号已被其他用户绑定，无法换绑'
        });
      }
    }

    // 【安全修复】检查微信 unionid 是否已被其他用户使用（防止账号被替换）
    if (updates.wechat_unionid && updates.wechat_unionid !== user.wechat_unionid) {
      const existingUser = await User.findOne({ 
        wechat_unionid: updates.wechat_unionid,
        _id: { $ne: id }
      });
      
      if (existingUser) {
        return res.status(400).json({
          success: false,
          message: '该微信账号已被其他用户绑定，无法换绑'
        });
      }
    }

    // 处理订阅时间更新（管理员专用）
    // 注意：subscription_start_date 和 subscription_end_date 是字符串格式（YYYY-MM-DD HH:mm:ss）
    if (req.userType === 'admin' && (updates.subscription_start_date || updates.subscription_end_date)) {
      
      try {
        // 查找用户的订阅记录（不限制状态，查找最新的）
        let currentSubscription = await Subscription.findOne({
          user_id: id
        }).sort({ created_at: -1 });
        
        
        // 如果用户没有订阅记录，创建一个新的订阅记录
        if (!currentSubscription) {
          // 需要至少提供结束时间才能创建订阅
          if (!updates.subscription_end_date) {
            return res.status(400).json({
              success: false,
              message: '用户没有订阅记录，请同时提供订阅开始时间和结束时间'
            });
          }
          
          // 获取一个默认套餐（或使用第一个可用套餐）
          const defaultPlan = await SubscriptionPlan.findOne({ active: true }).sort({ created_at: 1 });
          if (!defaultPlan) {
            return res.status(400).json({
              success: false,
              message: '系统中没有可用的订阅套餐，无法创建订阅记录'
            });
          }
          
          // 创建新的订阅记录
          const startDate = updates.subscription_start_date 
            ? new Date(updates.subscription_start_date) 
            : new Date();
          const endDate = new Date(updates.subscription_end_date);
          
          currentSubscription = new Subscription({
            user_id: id,
            plan_id: defaultPlan._id,
            start_date: startDate,
            end_date: endDate,
            status: endDate > new Date() ? 'active' : 'expired',
            amount_paid: 0,
            payment_method: 'admin',
            transaction_id: `admin-${Date.now()}`,
            auto_renewal: false
          });
        } else {
          // 更新现有订阅记录
          const oldStartDate = currentSubscription.start_date;
          const oldEndDate = currentSubscription.end_date;
          
          if (updates.subscription_start_date) {
            const newStartDate = new Date(updates.subscription_start_date);
            currentSubscription.start_date = newStartDate;
          }
          if (updates.subscription_end_date) {
            const newEndDate = new Date(updates.subscription_end_date);
            currentSubscription.end_date = newEndDate;
          }
          
          // 根据结束时间更新状态
          const now = new Date();
          if (currentSubscription.end_date < now) {
            currentSubscription.status = 'expired';
          } else if (currentSubscription.start_date > now) {
            currentSubscription.status = 'pending';
          } else {
            currentSubscription.status = 'active';
          }
          
        }
        
        await currentSubscription.save();
        
        // 更新订阅时间后，需要同步处理订阅积分
        // 根据新逻辑：只有订阅有效期，没有积分有效期，没有过期时间
        // 如果订阅有效，所有订阅积分自动可用；如果订阅过期，所有订阅积分自动冻结
        try {
          const CreditService = require('../../services/creditService');
          const now = new Date();
          
          // 判断订阅是否有效
          const isSubscriptionActive = currentSubscription.status === 'active' && 
                                       currentSubscription.end_date > now;
          
          if (isSubscriptionActive) {
            // 订阅有效：解冻所有冻结的订阅积分
            await CreditService.unfreezeCredits(id);
          } else {
            // 订阅过期：冻结所有活跃的订阅积分
            await CreditService.freezeCredits(id);
          }
        } catch (creditUpdateError) {
          logger.error('⚠️ 更新订阅积分状态失败（不影响订阅时间更新）:', creditUpdateError);
          // 不抛出错误，因为订阅时间已经更新成功
        }
      } catch (error) {
        logger.error('❌ 更新订阅时间失败:', error);
        return res.status(500).json({
          success: false,
          message: `更新订阅时间失败: ${error.message}`
        });
      }
      
      // 从 updates 中移除订阅相关字段，避免更新到用户表
      delete updates.subscription_start_date;
      delete updates.subscription_end_date;
    }

    // 使用自定义方法更新用户信息并记录历史
    const updatedFields = user.updateProfileWithHistory(updates);
    await user.save();

    // 重新查询用户信息，排除敏感字段
    const updatedUser = await User.findById(id)
      .select('-password_hash');

    res.json({
      success: true,
      message: '用户信息更新成功',
      data: { 
        user: updatedUser,
        updatedFields,
        nextUpdateAvailable: updatedFields.length > 0 ? 
          new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) : null
      }
    });
  } catch (error) {
    logger.error('Update user error:', error);
    res.status(500).json({
      success: false,
      message: error.message || '更新用户信息失败'
    });
  }
};

// 删除用户（硬删除：直接从数据库删除用户及其所有相关数据）
const deleteUser = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  
  try {
    const { id } = req.params;
    const path = require('path');
    const fs = require('fs').promises;
    
    const userCheck = await checkUserExists(id);
    if (!userCheck.exists) {
      await session.abortTransaction();
      await session.endSession();
      return res.status(userCheck.error.statusCode).json(userCheck.error);
    }
    const user = userCheck.user;

    const userId = user._id.toString();
    
    logger.log(`开始删除用户 ${userId} 及其所有相关数据...`);

    // 🔒 统一：纯JWT方案，不需要 forceLogout
    // 账号删除时，用户的 token 会在下次使用时被验证为无效（用户不存在）
    // 如果需要立即失效，可以将用户的 token 加入黑名单（但需要知道具体的 token）

    // 使用事务确保多表删除的原子性
    // 2. 删除用户的所有积分记录（CreditRecord）
    const creditRecordsDeleted = await CreditRecord.deleteMany({ user_id: id }).session(session);

    // 3. 删除用户的所有积分详情记录（UserCredit）
    const UserCredit = require('../../models/UserCredit');
    const userCreditsDeleted = await UserCredit.deleteMany({ user_id: id }).session(session);

    // 4. 删除用户的所有订阅记录
    const subscriptionsDeleted = await Subscription.deleteMany({ user_id: id }).session(session);

    // 5. 保留AI生成记录，仅断开用户关联（保留统计数据）
    // 遵循"如无必要 勿增实体"原则：不删除生成记录，只将user_id设为null
    const generationsUpdated = await AIGeneration.updateMany(
      { user_id: id },
      { $set: { user_id: null } }
    ).session(session);

    // 6. 最后删除用户本身
    await User.findByIdAndDelete(id).session(session);

    // 提交事务
    await session.commitTransaction();
    await session.endSession();

    // 7. 删除用户上传的头像文件（如果存在）- 文件操作不在事务内
    if (user.avatar) {
      try {
        const avatarPath = path.join(__dirname, '../../uploads/avatars', path.basename(user.avatar));
        await fs.unlink(avatarPath).catch(() => {
          // 文件不存在或已删除，忽略错误
        });
        logger.log(`✓ 已删除用户头像文件`);
      } catch (error) {
        // 文件删除失败不影响数据库删除操作
        logger.warn(`⚠️ 删除用户头像文件失败:`, error.message);
      }
    }

    res.json({
      success: true,
      message: '用户及其所有相关数据已从数据库删除（AI生成统计数据已保留）',
      data: {
        creditRecordsDeleted: creditRecordsDeleted.deletedCount,
        userCreditsDeleted: userCreditsDeleted.deletedCount,
        subscriptionsDeleted: subscriptionsDeleted.deletedCount,
        generationsAnonymized: generationsUpdated.modifiedCount // 改为匿名化数量
      }
    });
  } catch (error) {
    // 回滚事务（如果事务还在进行中）
    if (session) {
      try {
        if (session.inTransaction && session.inTransaction()) {
          await session.abortTransaction();
        }
      } catch (abortError) {
        logger.warn('⚠️ [事务回滚] 回滚失败:', abortError.message);
      }
      // 结束会话
      try {
        await session.endSession();
      } catch (endError) {
        logger.warn('⚠️ [会话结束] 结束会话失败:', endError.message);
      }
    }
    
    logger.error('Delete user error:', error);
    res.status(500).json({
      success: false,
      message: '删除用户失败: ' + error.message
    });
  }
};

// 批量操作用户
const batchUpdateUsers = async (req, res) => {
  try {
    const { user_ids, action, data } = req.body;
    
    if (!user_ids || !Array.isArray(user_ids) || user_ids.length === 0) {
      return res.status(400).json({
        success: false,
        message: '用户ID列表不能为空'
      });
    }

    // 🔒 已删除：update_role 功能已废弃，统一基于订阅状态判断
    // 不再支持批量更新角色
    return res.status(400).json({
      success: false,
      message: '无效的操作类型（角色管理已废弃，统一基于订阅状态）'
    });
  } catch (error) {
    logger.error('Batch update users error:', error);
    res.status(500).json({
      success: false,
      message: '批量操作失败'
    });
  }
};

module.exports = {
  getUsers,
  getUserById,
  updateUser,
  deleteUser,
  batchUpdateUsers
};

