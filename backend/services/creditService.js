const UserCredit = require('../models/UserCredit');
const Subscription = require('../models/Subscription');
const CreditRecord = require('../models/CreditRecord');
const User = require('../models/User');
const wechatNotificationService = require('./wechatNotificationService');

/**
 * 积分服务类
 * 处理订阅积分的发放、冻结、恢复、消费等逻辑
 */
class CreditService {
  /**
   * 发放订阅积分
   * @param {ObjectId} userId - 用户ID
   * @param {Number} amount - 积分数量
   * @param {ObjectId} subscriptionId - 订阅ID
   * @param {Object} planInfo - 套餐信息 { plan_id, plan_name, duration_days }
   * @returns {Promise<Object>} 创建的积分记录
   */
  static async grantSubscriptionCredits(userId, amount, subscriptionId, planInfo = {}, options = {}) {
    try {
      if (amount <= 0) {
        throw new Error('积分数量必须大于0');
      }

      const session = options.session || null;
      const sessionOptions = session ? { session } : {};

      // 先获取用户当前积分余额（用于记录）
      const userBefore = await User.findById(userId).session(session || null);
      if (!userBefore) {
        throw new Error('用户不存在');
      }
      const balanceBefore = userBefore.credits_balance || 0;

      // 新逻辑：没有积分过期时间，只有积分冻结
      // 积分冻结/解冻完全由订阅是否有效决定
      let creditStatus = 'active';
      let frozenAt = null;
      
      // 检查订阅是否有效（如果订阅已过期，积分应该被冻结）
      if (subscriptionId) {
        const subscription = await Subscription.findById(subscriptionId).session(session || null);
        if (subscription) {
          const now = new Date();
          // 检查订阅是否已过期
          if (subscription.end_date < now || subscription.status !== 'active') {
            // 订阅已过期，积分应该被冻结
            creditStatus = 'frozen';
            frozenAt = new Date();
          }
        }
      }

      // 创建积分记录
      // 没有过期时间，只有冻结状态
      const userCredit = new UserCredit({
        user_id: userId,
        points: amount,
        credit_source: 'subscription',
        credit_status: creditStatus,
        subscription_id: subscriptionId,
        // expires_at 已移除：积分没有过期时间
        frozen_at: frozenAt, // 如果订阅已过期，记录冻结时间
        frozen_until: null, // 不再使用冻结保留期
        effective_days: null, // 不再使用
        metadata: {
          plan_id: planInfo.plan_id || null,
          plan_name: planInfo.plan_name || '',
          duration_days: planInfo.duration_days || null
        }
      });

      await userCredit.save(sessionOptions);

      // 更新用户总积分余额
      const updateResult = await User.findByIdAndUpdate(userId, {
        $inc: { credits_balance: amount }
      }, { ...sessionOptions, new: true });
      
      if (!updateResult) {
        throw new Error('更新用户积分余额失败');
      }
      
      const balanceAfter = updateResult.credits_balance;

      // 创建积分记录
      await CreditRecord.create([{
        user_id: userId,
        type: creditStatus === 'frozen' ? 'penalty' : 'subscription', // 如果立即冻结，使用penalty类型
        amount: amount,
        balance_before: balanceBefore,
        balance_after: balanceAfter,
        description: creditStatus === 'frozen'
          ? `订阅赠送积分（立即冻结）: ${planInfo.plan_name || ''}` 
          : `订阅赠送积分: ${planInfo.plan_name || ''}`,
        metadata: {
          subscription_id: subscriptionId,
          credit_id: userCredit._id,
          plan_id: planInfo.plan_id || null,
          plan_name: planInfo.plan_name || '',
          frozen_immediately: creditStatus === 'frozen'
          // expires_at 已移除：积分没有过期时间
        }
      }], sessionOptions);

      return userCredit;
    } catch (error) {
      const logger = require('../utils/logger');
      logger.error('❌ [CreditService] 发放订阅积分失败:', {
        userId,
        amount,
        subscriptionId,
        error: error.message,
        stack: error.stack
      });
      throw error;
    }
  }

  /**
   * 发放永久奖励积分
   * @param {ObjectId} userId - 用户ID
   * @param {Number} amount - 积分数量
   * @param {Object} options - 选项 { description, metadata }
   * @returns {Promise<Object>} 创建的积分记录
   */
  static async grantRewardCredits(userId, amount, options = {}) {
    try {
      if (amount <= 0) {
        throw new Error('积分数量必须大于0');
      }

      // 先获取用户当前积分余额（用于记录）
      const userBefore = await User.findById(userId);
      if (!userBefore) {
        throw new Error('用户不存在');
      }
      const balanceBefore = userBefore.credits_balance || 0;

      // 创建永久有效的奖励积分记录
      const userCredit = new UserCredit({
        user_id: userId,
        points: amount,
        credit_source: 'reward',
        credit_status: 'active',
        // expires_at 已移除：积分没有过期时间
        effective_days: null,
        metadata: options.metadata || {}
      });

      await userCredit.save();

      // 更新用户总积分余额
      const updateResult = await User.findByIdAndUpdate(userId, {
        $inc: { credits_balance: amount }
      }, { new: true });
      
      if (!updateResult) {
        throw new Error('更新用户积分余额失败');
      }
      
      const balanceAfter = updateResult.credits_balance;

      // 创建积分记录
      await CreditRecord.create({
        user_id: userId,
        type: 'bonus',
        amount: amount,
        balance_before: balanceBefore,
        balance_after: balanceAfter,
        description: options.description || '奖励积分',
        metadata: {
          credit_id: userCredit._id,
          ...options.metadata
        }
      });

      return userCredit;
    } catch (error) {
      console.error('❌ [CreditService] 发放奖励积分失败:', {
        userId,
        amount,
        error: error.message,
        stack: error.stack
      });
      throw error;
    }
  }

  /**
   * 消费积分（先进先出策略）
   * 优先使用订阅积分，再使用奖励积分
   * @param {ObjectId} userId - 用户ID
   * @param {Number} amount - 需要消费的积分数量
   * @param {Object} options - 选项
   * @returns {Promise<Object>} 消费结果
   */
  static async useCredits(userId, amount, options = {}) {
    return this.consumeCredits(userId, amount, options);
  }

  /**
   * 消费积分（先进先出策略）
   * @param {ObjectId} userId - 用户ID
   * @param {Number} amount - 需要消费的积分数量
   * @param {Object} options - 选项
   * @param {Object} [options.session] - MongoDB事务会话（可选）
   * @returns {Promise<Object>} 消费结果
   */
  static async consumeCredits(userId, amount, options = {}) {
    if (amount <= 0) {
      throw new Error('消费积分数量必须大于0');
    }

    const session = options.session || null;
    const sessionOptions = session ? { session } : {};

    // 检查用户是否有活跃订阅（必须同时满足：status为active 且 end_date大于当前时间）
    const currentSubscription = await Subscription.getCurrentSubscription(userId);
    const now = new Date();
    const hasActiveSubscription = currentSubscription && 
      currentSubscription.status === 'active' && 
      currentSubscription.end_date > now;

    // 获取用户信息，检查用户表中的积分余额
    let user = await User.findById(userId);
    if (!user) {
      throw new Error('用户不存在');
    }

    // 先检查用户表中的积分余额（快速检查）
    if (user.credits_balance < amount) {
      throw new Error(`积分不足，需要 ${amount}，当前余额 ${user.credits_balance}`);
    }

    // 获取所有可用积分（只包括active状态的积分，不包括frozen状态的积分）
    // 优先使用订阅积分（快过期的先使用），再使用奖励积分
    const availableCredits = await UserCredit.find({
      user_id: userId,
      credit_status: 'active',
      points: { $gt: 0 },
      credit_source: { $in: ['subscription', 'reward'] }
    }).session(session || null);

    // 根据新逻辑：只有订阅有效期，没有积分有效期
    // 如果用户没有活跃订阅，所有订阅积分都应该被冻结，不能使用
    let creditsToUse = availableCredits;
    if (!hasActiveSubscription) {
      creditsToUse = availableCredits.filter(credit => {
        // 奖励积分永久有效，不过期，可以使用
        if (credit.credit_source === 'reward') {
          return true;
        }
        // 订阅积分：如果没有活跃订阅，所有订阅积分都应该被冻结，不能使用
        if (credit.credit_source === 'subscription') {
          // 订阅过期时，所有订阅积分不能使用（应该被冻结）
          return false;
        }
        return false;
      });
    }

    // 计算总可用积分（只计算可以使用的积分）
    const totalAvailable = creditsToUse.reduce((sum, credit) => sum + credit.points, 0);


    // 检查是否有足够的可用积分
    if (totalAvailable < amount) {
      // 检查是否有冻结积分
      const frozenCredits = await UserCredit.find({
        user_id: userId,
        credit_status: 'frozen',
        points: { $gt: 0 }
      }).session(session || null);
      const totalFrozen = frozenCredits.reduce((sum, credit) => sum + credit.points, 0);
      
      if (totalFrozen > 0) {
        throw new Error(`积分被冻结，无法使用。可用积分：${totalAvailable}，冻结积分：${totalFrozen}`);
      }
      
      // 如果用户表余额足够，但UserCredit表不足，说明有直接充值的积分（不在UserCredit表中）
      if (user.credits_balance >= amount) {
        // 继续执行，直接更新用户表余额
      } else {
        throw new Error(`积分不足，需要 ${amount}，可用 ${totalAvailable}`);
      }
    }

    // 按先进先出策略消费积分
    // 优先使用订阅积分（快过期的先使用），再使用奖励积分
    let remainingAmount = amount;
    const consumedCredits = [];

    // 将积分按类型和创建时间排序：先订阅积分，后奖励积分
    // 新逻辑：没有过期时间，按创建时间排序（先进先出）
    const sortedCredits = creditsToUse.sort((a, b) => {
      // 先按类型排序：subscription 在前，reward 在后
      if (a.credit_source !== b.credit_source) {
        if (a.credit_source === 'subscription') return -1;
        if (b.credit_source === 'subscription') return 1;
      }
      // 同类型内，按创建时间升序（先进先出）
      return a.created_at - b.created_at;
    });

    // 先消费UserCredit表中的积分
    for (const credit of sortedCredits) {
      if (remainingAmount <= 0) break;

      const consumeAmount = Math.min(credit.points, remainingAmount);
      credit.points -= consumeAmount;
      remainingAmount -= consumeAmount;

      await credit.save(sessionOptions);
      consumedCredits.push({
        credit_id: credit._id,
        amount: consumeAmount,
        credit_source: credit.credit_source
      });
    }

    // 如果UserCredit表中积分不足，但用户表余额充足，允许直接消费用户表积分
    if (remainingAmount > 0) {
      if (user.credits_balance >= amount) {
        // 继续执行，直接更新用户表余额（下面的代码会处理）
        // 不需要创建UserCredit记录，因为这是直接充值的积分
      } else {
        throw new Error(`积分不足，还差 ${remainingAmount}`);
      }
    }

    // 更新用户总积分余额（使用 { new: true } 直接获取更新后的文档，避免额外查询）
    user = await User.findByIdAndUpdate(userId, {
      $inc: { credits_balance: -amount }
    }, { ...sessionOptions, new: true });
    await CreditRecord.create([{
      user_id: userId,
      type: 'consumption',
      amount: -amount,
      balance_before: user.credits_balance + amount,
      balance_after: user.credits_balance,
      description: options.description || '消费积分',
      metadata: {
        ...options.metadata,
        consumed_credits: consumedCredits
      }
    }], sessionOptions);

    return {
      consumed: amount,
      credits_used: consumedCredits
    };
  }

  /**
   * 处理订阅到期（冻结用户积分）
   * @param {ObjectId} userId - 用户ID
   * @returns {Promise<Object>} 冻结结果
   */
  static async handleSubscriptionExpiry(userId) {
    return this.freezeCredits(userId);
  }

  /**
   * 冻结积分（订阅过期时调用）
   * 只冻结订阅类型的积分，奖励积分永久有效
   * 注意：冻结的积分不会自动清理，只能由管理员手动清理
   * @param {ObjectId} userId - 用户ID
   * @returns {Promise<Object>} 冻结结果
   */
  static async freezeCredits(userId) {
    const now = new Date();
    
    // 只冻结订阅类型的积分
    // 注意：冻结的积分不会自动清理，只能由管理员通过 cleanupExpiredFrozenCredits 手动清理
    // 此方法只更新积分状态，不会创建新的积分记录
    const result = await UserCredit.updateMany(
      {
      user_id: userId,
      credit_status: 'active',
      points: { $gt: 0 },
      credit_source: 'subscription'
      },
      {
        $set: {
          credit_status: 'frozen',
          frozen_at: now,
          frozen_until: null // 不再使用冻结保留期
        }
      }
    );
    
    // 记录冻结操作
    const frozenCredits = await UserCredit.find({
      user_id: userId,
      credit_status: 'frozen',
      frozen_at: { $gte: new Date(now.getTime() - 1000) }
    });

    const totalFrozen = frozenCredits.reduce((sum, credit) => sum + credit.points, 0);

    if (totalFrozen > 0) {
      // 获取用户当前积分余额（冻结不改变余额，只是状态变化）
      const user = await User.findById(userId);
      const currentBalance = user?.credits_balance || 0;
      
      await CreditRecord.create({
        user_id: userId,
        type: 'penalty', // 使用penalty类型，但amount为0表示不是扣除
        amount: 0, // 冻结积分不扣除，amount为0表示状态变化而非扣除
        balance_before: currentBalance,
        balance_after: currentBalance, // 余额不变，因为只是冻结状态
        description: `订阅过期，冻结 ${totalFrozen} 订阅积分（重新订阅可恢复）`,
        metadata: {
          frozen_credits: frozenCredits.map(c => ({
            credit_id: c._id,
            amount: c.points
          })),
          is_freeze: true // 标记这是冻结操作，不是扣除
          // 冻结积分不会自动清理，只能由管理员手动清理
        }
      });

      // 发送积分冻结通知
      try {
        await this.sendCreditFrozenNotification(userId, totalFrozen);
      } catch (notifyError) {
        console.error('❌ [CreditService] 发送积分冻结通知失败:', notifyError.message);
        // 通知失败不影响冻结操作
      }
    }

    return {
      frozen_count: result.modifiedCount,
      total_frozen: totalFrozen
      // 冻结积分不会自动清理，只能由管理员手动清理
    };
  }

  /**
   * 冻结用户所有积分（订阅过期时调用）- 兼容旧方法
   * @param {ObjectId} userId - 用户ID
   * @returns {Promise<Object>} 冻结结果
   */
  static async freezeUserCredits(userId) {
    return this.freezeCredits(userId);
  }

  /**
   * 处理重新订阅（解冻用户积分）
   * @param {ObjectId} userId - 用户ID
   * @returns {Promise<Object>} 解冻结果
   */
  static async handleSubscriptionRenewal(userId) {
    return this.unfreezeCredits(userId);
  }

  /**
   * 解冻积分（重新订阅时调用）
   * 只解冻订阅类型的积分
   * @param {ObjectId} userId - 用户ID
   * @returns {Promise<Object>} 解冻结果
   */
  static async unfreezeCredits(userId) {
    const frozenCredits = await UserCredit.find({
      user_id: userId,
      credit_status: 'frozen',
      credit_source: 'subscription'
    });

    const totalFrozen = frozenCredits.reduce((sum, credit) => sum + credit.points, 0);

    // 解冻订阅积分
    const result = await UserCredit.updateMany(
      {
        user_id: userId,
        credit_status: 'frozen',
        credit_source: 'subscription'
      },
      {
        $set: {
          credit_status: 'active',
          frozen_at: null,
          frozen_until: null
        }
      }
    );

    if (totalFrozen > 0) {
      // 获取用户当前积分余额（解冻不改变余额，只是状态变化）
      const user = await User.findById(userId);
      const currentBalance = user?.credits_balance || 0;
      
      await CreditRecord.create({
        user_id: userId,
        type: 'bonus', // 使用bonus类型，但amount为0表示不是增加
        amount: 0, // 解冻积分不增加余额，amount为0表示状态变化而非增加
        balance_before: currentBalance,
        balance_after: currentBalance, // 余额不变，因为只是解冻状态
        description: `重新订阅，恢复 ${totalFrozen} 冻结积分`,
        metadata: {
          unfrozen_credits: frozenCredits.map(c => ({
            credit_id: c._id,
            amount: c.points
          })),
          is_unfreeze: true // 标记这是解冻操作，不是增加
        }
      });

      // 发送积分恢复通知
      try {
        await this.sendCreditRestoredNotification(userId, totalFrozen);
      } catch (notifyError) {
        console.error('❌ [CreditService] 发送积分恢复通知失败:', notifyError.message);
        // 通知失败不影响解冻操作
      }
    }

    return {
      unfrozen_count: result.modifiedCount,
      total_unfrozen: totalFrozen
    };
  }

  /**
   * 恢复用户所有冻结积分（重新订阅时调用）- 兼容旧方法
   * @param {ObjectId} userId - 用户ID
   * @returns {Promise<Object>} 恢复结果
   */
  static async unfreezeUserCredits(userId) {
    return this.unfreezeCredits(userId);
  }

  /**
   * 获取可用积分（排除冻结和过期积分）
   * @param {ObjectId} userId - 用户ID
   * @returns {Promise<Number>} 可用积分总数
   */
  static async getAvailableCredits(userId) {
    // 检查用户是否有活跃订阅（必须同时满足：status为active 且 end_date大于当前时间）
    const currentSubscription = await Subscription.getCurrentSubscription(userId);
    const now = new Date();
    const hasActiveSubscription = currentSubscription && 
      currentSubscription.status === 'active' && 
      currentSubscription.end_date > now;

    // 获取所有活跃积分（排除冻结和过期）
    const allCredits = await UserCredit.find({
      user_id: userId,
      credit_status: 'active',
      points: { $gt: 0 },
      credit_source: { $in: ['subscription', 'reward'] }
    });

    // 根据新逻辑：只有订阅有效期，没有积分有效期
    // 如果用户有活跃订阅，所有订阅积分都可用
    if (hasActiveSubscription) {
      return allCredits.reduce((sum, credit) => sum + credit.points, 0);
    }

    // 如果没有活跃订阅，只计算奖励积分（订阅积分全部被冻结）
    const availableCredits = allCredits.filter(credit => {
      // 奖励积分永久有效
      if (credit.credit_source === 'reward') {
        return true;
      }
      // 订阅积分：如果没有活跃订阅，所有订阅积分都被冻结，不能使用
      if (credit.credit_source === 'subscription') {
        return false;
      }
      return false;
    });

    return availableCredits.reduce((sum, credit) => sum + credit.points, 0);
  }

  /**
   * 获取用户积分详情
   * @param {ObjectId} userId - 用户ID
   * @returns {Promise<Object>} 积分详情
   */
  static async getUserCreditDetails(userId) {
    const [activeCredits, frozenCredits] = await Promise.all([
      UserCredit.find({ 
        user_id: userId, 
        credit_status: 'active'
      }).sort({ created_at: 1 }),
      UserCredit.find({ 
        user_id: userId, 
        credit_status: 'frozen'
      }).sort({ created_at: 1 })
    ]);

    const currentSubscription = await Subscription.getCurrentSubscription(userId);
    const now = new Date();
    
    // 检查用户是否有有效订阅（必须同时满足：status为active 且 end_date大于当前时间）
    let hasActiveSubscription = false;
    if (currentSubscription) {
      // getCurrentSubscription 已经检查了 status='active' 和 end_date > now
      // 但为了确保准确性，再次验证
      const endDate = new Date(currentSubscription.end_date);
      hasActiveSubscription = currentSubscription.status === 'active' && endDate > now;
    } else {
      // 如果 getCurrentSubscription 返回 null，检查是否有过期但状态仍为active的订阅（老用户数据问题）
      const anySubscription = await Subscription.findOne({
        user_id: userId
      }).sort({ created_at: -1 });
      
      if (anySubscription) {
        const endDate = new Date(anySubscription.end_date);
        // 即使订阅状态是active，如果已过期，hasActiveSubscription 应该为 false
        if (anySubscription.status === 'active' && endDate <= now) {
          console.warn('⚠️ [CreditService] 发现过期但状态仍为active的订阅（老用户数据问题）:', {
            userId,
            subscriptionId: anySubscription._id,
            status: anySubscription.status,
            end_date: anySubscription.end_date
          });
        }
        // 无论订阅状态如何，只要 getCurrentSubscription 返回 null，hasActiveSubscription 就是 false
        hasActiveSubscription = false;
      } else {
        // 用户完全没有订阅记录（老用户可能没有订阅记录但有订阅积分）
        hasActiveSubscription = false;
      }
    }

    let availableCredits = activeCredits;
    if (!hasActiveSubscription) {
      // 如果没有活跃订阅，订阅过期时，active状态的订阅积分应该被冻结，不能使用
      // 只保留奖励积分（永久有效）
      availableCredits = activeCredits.filter(credit => {
        // 奖励积分永久有效，不过期，可以使用
        if (credit.credit_source === 'reward') {
          return true;
        }
        // 订阅积分：如果没有活跃订阅，active状态的订阅积分应该被冻结，不能使用
        if (credit.credit_source === 'subscription') {
          return false; // 订阅过期时，订阅积分不能使用
        }
        return false;
      });
    }

    // 计算冻结积分：如果没有有效订阅，所有订阅积分（无论状态是active还是frozen）都应该视为冻结
    let totalFrozenCredits = 0;
    if (!hasActiveSubscription) {
      // 订阅无效时，所有订阅积分都视为冻结（包括active状态的订阅积分）
      const activeSubscriptionCredits = activeCredits
        .filter(c => c.credit_source === 'subscription')
        .reduce((sum, c) => sum + c.points, 0);
      const frozenSubscriptionCredits = frozenCredits
        .filter(c => c.credit_source === 'subscription')
        .reduce((sum, c) => sum + c.points, 0);
      totalFrozenCredits = activeSubscriptionCredits + frozenSubscriptionCredits;
    } else {
      // 订阅有效时，只统计实际frozen状态的积分（正常情况下应该是0）
      totalFrozenCredits = frozenCredits.reduce((sum, c) => sum + c.points, 0);
    }

    return {
      available: availableCredits.reduce((sum, c) => sum + c.points, 0),
      frozen: totalFrozenCredits,
      details: {
        active: activeCredits,
        frozen: frozenCredits
      },
      has_active_subscription: hasActiveSubscription
    };
  }

  /**
   * 清理过期冻结积分（管理员手动调用）
   * 清理冻结时间超过指定天数的积分记录
   * 注意：此函数只能由管理员手动调用，不会自动执行
   * @param {Number} graceDays - 清理冻结时间超过此天数的积分（默认30天，仅作为筛选条件）
   * @returns {Promise<Object>} 清理结果
   */
  static async cleanupExpiredFrozenCredits(graceDays = 30) {
    const now = new Date();
    const graceDaysAgo = new Date(now);
    graceDaysAgo.setDate(graceDaysAgo.getDate() - graceDays);
    
    // 1. 查找冻结时间超过保留期的订阅积分（已冻结的）
    const expiredFrozenCredits = await UserCredit.find({
      credit_status: 'frozen',
      frozen_at: { $lt: graceDaysAgo },
      credit_source: 'subscription',
      points: { $gt: 0 } // 只清理积分大于0的记录
    });

    // 2. 查找订阅已过期超过30天但积分状态仍为 active 的订阅积分（应该被冻结但还没冻结）
    // 注意：这种情况应该先冻结积分，而不是直接清理
    // 只有在冻结30天后才应该清理
    const expiredSubscriptions = await Subscription.find({
      status: 'expired',
      end_date: { $lt: graceDaysAgo }
    }).select('user_id end_date');

    const expiredUserIds = [...new Set(expiredSubscriptions.map(sub => sub.user_id.toString()))];
    
    const expiredActiveCredits = expiredUserIds.length > 0 ? await UserCredit.find({
      user_id: { $in: expiredUserIds },
      credit_status: 'active',
      credit_source: 'subscription',
      points: { $gt: 0 }
    }) : [];

    // 为过期但未冻结的积分设置冻结日期（使用订阅结束日期）
    const expiredSubMap = new Map();
    expiredSubscriptions.forEach(sub => {
      const userId = sub.user_id.toString();
      if (!expiredSubMap.has(userId)) {
        expiredSubMap.set(userId, sub.end_date);
      }
    });

    // 对于订阅过期超过30天但积分仍为active的情况，应该先冻结而不是直接清理
    // 只有在冻结30天后才应该清理
    if (expiredActiveCredits.length > 0) {
      // 先冻结这些积分，使用订阅结束日期作为冻结日期
      for (const credit of expiredActiveCredits) {
        const userId = credit.user_id.toString();
        const subEndDate = expiredSubMap.get(userId);
        if (subEndDate) {
          // 使用订阅结束日期作为冻结日期
          const frozenAt = new Date(subEndDate);
          frozenAt.setHours(0, 0, 0, 0);
          
          // 先冻结积分（无论冻结时间是否超过30天）
          await UserCredit.updateOne(
            { _id: credit._id },
            {
              $set: {
                credit_status: 'frozen',
                frozen_at: frozenAt
              }
            }
          );
          
          // 计算冻结日期到现在的天数
          const frozenDays = Math.floor((now - frozenAt) / (1000 * 60 * 60 * 24));
        }
      }
      
      // 重新查询所有冻结时间超过30天的积分（包括刚刚冻结的）
      const allFrozenCredits = await UserCredit.find({
        credit_status: 'frozen',
        frozen_at: { $lt: graceDaysAgo },
        credit_source: 'subscription',
        points: { $gt: 0 }
      });
      
      // 只清理冻结时间超过30天的积分
      var allExpiredCredits = allFrozenCredits;
    } else {
      // 如果没有需要冻结的active积分，直接使用已冻结的积分
      var allExpiredCredits = expiredFrozenCredits;
    }


    const totalExpired = allExpiredCredits.reduce((sum, credit) => sum + credit.points, 0);

    if (allExpiredCredits.length === 0) {
      return {
        cleaned_count: 0,
        total_expired: 0,
        affected_users: 0
      };
    }

    // 按用户分组，计算每个用户需要扣除的积分
    const userCreditsMap = new Map();
    allExpiredCredits.forEach(credit => {
      const userId = credit.user_id.toString();
      if (!userCreditsMap.has(userId)) {
        userCreditsMap.set(userId, {
          userId: credit.user_id,
          totalPoints: 0,
          credits: []
        });
      }
      const userData = userCreditsMap.get(userId);
      userData.totalPoints += credit.points;
      userData.credits.push(credit);
    });

    // 更新每个用户的总积分余额
    // 注意：只扣除实际过期的积分，不重新计算总积分，避免覆盖管理员手动设置的积分
    for (const [userId, userData] of userCreditsMap) {
      try {
        // 获取用户当前积分余额
        const user = await User.findById(userData.userId);
        if (!user) {
          console.warn(`⚠️ [CreditService] 用户不存在: ${userId}`);
          continue;
        }

        const balanceBefore = user.credits_balance || 0;
        const balanceAfter = Math.max(0, balanceBefore - userData.totalPoints);

        // 只扣除过期的积分，不重新计算总积分
        // 这样可以避免覆盖管理员通过 adjustUserCredits(type='set') 手动设置的积分
        await User.findByIdAndUpdate(userData.userId, {
          $inc: { credits_balance: -userData.totalPoints }
        }, { new: true });

        // 验证更新后的余额（仅用于日志）
        const updatedUser = await User.findById(userData.userId);
        if (updatedUser && Math.abs(updatedUser.credits_balance - balanceAfter) > 0.01) {
          console.warn(`⚠️ [CreditService] 用户 ${userId} 积分更新后余额不一致: 期望 ${balanceAfter}, 实际 ${updatedUser.credits_balance}`);
        }

      } catch (error) {
        console.error(`❌ [CreditService] 更新用户 ${userId} 积分失败:`, error.message);
        // 继续处理其他用户
      }
    }

    // 将冻结超过保留期的积分标记为过期并清零
    const creditIdsToClean = allExpiredCredits.map(c => c._id);
    const result = await UserCredit.updateMany(
      {
        _id: { $in: creditIdsToClean },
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

    // 记录清理操作并发送通知
    // 注意：用户积分余额已在上面更新，这里只需要记录清理操作
    const userIds = new Set();
    if (allExpiredCredits.length > 0) {
      // 按用户分组创建积分记录，避免重复查询用户
      const userRecordMap = new Map();
      
      for (const credit of allExpiredCredits) {
        const userId = credit.user_id.toString();
        userIds.add(userId);
        
        if (!userRecordMap.has(userId)) {
          // 注意：用户积分余额已在上面更新，这里需要重新查询获取最新余额
          const user = await User.findById(credit.user_id);
          userRecordMap.set(userId, {
            user_id: credit.user_id,
            balance_after: user?.credits_balance || 0,
            totalPoints: 0,
            credits: []
          });
        }
        
        const recordData = userRecordMap.get(userId);
        recordData.totalPoints += credit.points;
        recordData.credits.push(credit);
      }
      
      // 为每个用户创建一条汇总的积分记录
      for (const [userId, recordData] of userRecordMap) {
        const balanceBefore = recordData.balance_after + recordData.totalPoints; // 清理前的余额
        const balanceAfter = recordData.balance_after; // 清理后的余额
        
        // 获取最早的冻结时间或订阅结束时间
        const earliestDate = recordData.credits
          .map(c => c.frozen_at || expiredSubMap.get(userId))
          .filter(Boolean)
          .sort((a, b) => new Date(a) - new Date(b))[0];
        
        await CreditRecord.create({
          user_id: recordData.user_id,
          type: 'penalty',
          amount: -recordData.totalPoints, // 负数表示扣除
          balance_before: balanceBefore,
          balance_after: balanceAfter,
          description: `冻结积分超过${graceDays}天，已自动清理 ${recordData.totalPoints} 积分`,
          metadata: {
            credit_ids: recordData.credits.map(c => c._id),
            frozen_at: earliestDate, // 使用最早的冻结时间或订阅结束时间
            cleaned_at: new Date(),
            grace_days: graceDays,
            cleaned_credits_count: recordData.credits.length
          }
        });
      }

      // 发送积分过期清理通知
      for (const userId of userIds) {
        try {
          const userCredits = allExpiredCredits.filter(c => c.user_id.toString() === userId);
          const userTotalExpired = userCredits.reduce((sum, c) => sum + c.points, 0);
          await this.sendCreditExpiredNotification(userId, userTotalExpired);
        } catch (notifyError) {
          console.error('❌ [CreditService] 发送积分过期通知失败:', notifyError.message);
        }
      }
    }

    return {
      cleaned_count: result.modifiedCount,
      total_expired: totalExpired,
      affected_users: userIds.size
    };
  }

  /**
   * 清理过期冻结积分（兼容旧方法名）
   * @returns {Promise<Object>} 清理结果
   */
  static async cleanExpiredFrozenCredits() {
    return this.cleanupExpiredFrozenCredits();
  }

  /**
   * 发送积分冻结通知
   * @param {ObjectId} userId - 用户ID
   * @param {Number} totalFrozen - 冻结积分总数
   */
  static async sendCreditFrozenNotification(userId, totalFrozen) {
    try {
      const user = await User.findById(userId);
      if (!user || !user.wechat_openid) {
        return;
      }
      await wechatNotificationService.sendCreditFrozenNotification(
        user.wechat_openid,
        { totalFrozen }
      );
    } catch (error) {
      console.error('❌ [CreditService] 发送积分冻结通知失败:', error.message);
    }
  }

  /**
   * 发送积分恢复通知
   * @param {ObjectId} userId - 用户ID
   * @param {Number} totalFrozen - 恢复积分总数
   */
  static async sendCreditRestoredNotification(userId, totalFrozen) {
    try {
      const user = await User.findById(userId);
      if (!user || !user.wechat_openid) {
        return;
      }
      await wechatNotificationService.sendCreditRestoredNotification(
        user.wechat_openid,
        { totalFrozen }
      );
    } catch (error) {
      console.error('❌ [CreditService] 发送积分恢复通知失败:', error.message);
    }
  }

  /**
   * 发送积分过期清理通知
   * @param {ObjectId} userId - 用户ID
   * @param {Number} userTotalExpired - 过期积分总数
   */
  static async sendCreditExpiredNotification(userId, userTotalExpired) {
    try {
      const user = await User.findById(userId);
      if (!user || !user.wechat_openid) {
        return;
      }
      await wechatNotificationService.sendCreditExpiredNotification(
        user.wechat_openid,
        { totalExpired: userTotalExpired }
      );
    } catch (error) {
      console.error('❌ [CreditService] 发送积分过期通知失败:', error.message);
    }
  }
}

module.exports = CreditService;

