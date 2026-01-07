const Subscription = require('../models/Subscription');
const SubscriptionPlan = require('../models/SubscriptionPlan');
const User = require('../models/User');
const CreditRecord = require('../models/CreditRecord');
const UserCredit = require('../models/UserCredit');
const mongoose = require('mongoose');
const { normalizeSubscriptionPlan, normalizeSubscription, normalizeArray } = require('../middleware/dataNormalization');
const CreditService = require('../services/creditService');
const WechatNotificationService = require('../services/wechatNotificationService');
const logger = require('../utils/logger');
const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);

// 获取订阅套餐列表（包含销量信息）
const getSubscriptionPlans = async (req, res) => {
  try {
    const { active_only } = req.query;
    
    let query = {};
    if (active_only === 'true') {
      query.active = true;
    }

    // 使用聚合查询获取套餐列表并统计销量（按套餐隔离统计）
    // 销量 = 该套餐的所有订阅记录数（消费统计，包含所有状态）
    const plansWithStats = await SubscriptionPlan.aggregate([
      { $match: query },
      {
        $lookup: {
          from: 'subscriptions',
          localField: '_id',
          foreignField: 'plan_id',
          as: 'subscriptions'
        }
      },
      {
        $addFields: {
          // 销量统计：统计该套餐的所有订阅记录数（按套餐隔离，包含所有状态）
          // 确保数据类型为Number
          sales_count: {
            $cond: {
              if: { $isArray: '$subscriptions' },
              then: { $size: '$subscriptions' },
              else: 0
            }
          }
        }
      },
      { $sort: { sort_order: 1, price: 1 } }
    ]);

    // 将聚合结果转换为Mongoose文档对象以便标准化处理
    // 注意：聚合查询返回的是普通对象，需要确保 sales_count 被正确传递
    const plans = plansWithStats.map(planData => {
      // 确保 sales_count 被保留（聚合查询的结果）
      const plan = new SubscriptionPlan(planData);
      const normalized = normalizeSubscriptionPlan(plan);
      // 确保 sales_count 被正确传递（聚合查询的结果可能不在 plan 对象中）
      if (planData.sales_count !== undefined) {
        normalized.sales_count = Number(planData.sales_count) || 0;
      }
      return normalized;
    });

    // 使用标准化响应格式
    return res.success({ plans }, '获取订阅套餐成功');
  } catch (error) {
    logger.error('Get subscription plans error:', error);
    return res.error('获取订阅套餐失败');
  }
};

// 创建订阅套餐
const createSubscriptionPlan = async (req, res) => {
  try {
    const planData = req.body;
    
    // 积分有效期完全跟随订阅时长（subscription.end_date），不再单独配置
    // 如果前端传递了 credit_expiry_days，直接忽略（不存储到数据库）
    if (planData.benefits && planData.benefits.credit_expiry_days !== undefined) {
      delete planData.benefits.credit_expiry_days;
    }
    
    const plan = new SubscriptionPlan(planData);
    await plan.save();

    // 标准化返回的套餐数据
    const normalizedPlan = normalizeSubscriptionPlan(plan);

    res.status(201).json({
      success: true,
      message: '订阅套餐创建成功',
      data: { plan: normalizedPlan }
    });
  } catch (error) {
    logger.error('Create subscription plan error:', error);
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        message: '数据验证失败',
        errors: Object.values(error.errors || {}).map(err => err?.message || '验证失败').filter(Boolean)
      });
    }
    res.status(500).json({
      success: false,
      message: '创建订阅套餐失败'
    });
  }
};

// 更新订阅套餐（增强错误检查和数据类型一致性）
const updateSubscriptionPlan = async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = req.body;

    // 1. 验证ID格式
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        error: 'INVALID_ID',
        message: '无效的套餐ID格式',
        details: { id }
      });
    }

    // 2. 检查套餐是否存在
    const existingPlan = await SubscriptionPlan.findById(id);
    if (!existingPlan) {
      return res.status(404).json({
        success: false,
        error: 'PLAN_NOT_FOUND',
        message: '订阅套餐不存在',
        details: { id }
      });
    }

    // 3. 确保数据类型一致性（确保关键字段为正确类型）
    const oldMonthlyCredits = existingPlan.benefits?.monthly_credits || 0;
    const newMonthlyCredits = updateData.benefits?.monthly_credits !== undefined 
      ? Number(updateData.benefits.monthly_credits) || 0
      : oldMonthlyCredits;
    
    // 积分有效期默认与订阅时长一致，不再单独配置
    // 积分有效期完全跟随订阅时长（subscription.end_date），不再单独配置
    const newDurationDays = updateData.duration_days !== undefined 
      ? Number(updateData.duration_days) 
      : existingPlan.duration_days;
    
    // 积分有效期完全跟随订阅时长（subscription.end_date），不再单独配置
    // 如果前端传递了 credit_expiry_days，直接忽略（不存储到数据库）
    if (updateData.benefits && updateData.benefits.credit_expiry_days !== undefined) {
      delete updateData.benefits.credit_expiry_days;
    }
    
    // 构建更新数据，使用点符号更新嵌套字段，避免替换整个benefits对象
    const normalizedData = {
      ...updateData
    };
    
    // 移除benefits，我们将单独处理嵌套字段
    delete normalizedData.benefits;
    
    // 确保数值字段为Number类型
    if (updateData.price !== undefined) {
      normalizedData.price = Number(updateData.price);
    }
    if (updateData.duration_days !== undefined) {
      normalizedData.duration_days = Number(updateData.duration_days);
    }
    
    // 使用点符号更新benefits嵌套字段，确保正确保存
    // 积分有效期完全跟随订阅时长（subscription.end_date），不再单独配置
    if (updateData.benefits) {
      if (updateData.benefits.monthly_credits !== undefined) {
        normalizedData['benefits.monthly_credits'] = newMonthlyCredits;
      }
      // 不再更新 credit_expiry_days，积分有效期完全跟随订阅时长
    }
    
    // 确保active为Boolean类型
    if (updateData.active !== undefined) {
      normalizedData.active = Boolean(updateData.active);
    }

    // 4. 如果积分增加了，给订阅了该套餐的活跃用户增加积分
    // 注意：修改套餐时不应该自动给用户增加积分，因为这会导致积分系统混乱
    // 如果确实需要调整，应该由管理员手动操作，而不是自动调整
    // 因此，这里注释掉自动调整积分的逻辑
    let creditsAddedCount = 0;
    if (newMonthlyCredits > oldMonthlyCredits) {
      // 不再自动给用户增加积分，避免积分系统混乱
      // 如果确实需要调整，应该：
      // 1. 使用 CreditService.grantSubscriptionCredits() 为每个用户发放订阅积分
      // 2. 确保积分与订阅记录关联，并设置正确的过期时间
      // 3. 但修改套餐时不应该自动调整，应该由管理员手动操作
      
      // 旧代码已移除，避免直接更新 User.credits_balance 导致积分系统不一致
    }

    // 5. 执行更新
    const plan = await SubscriptionPlan.findByIdAndUpdate(
      id,
      { $set: normalizedData },
      { new: true, runValidators: true }
    );

    if (!plan) {
      return res.status(404).json({
        success: false,
        error: 'UPDATE_FAILED',
        message: '订阅套餐更新失败，套餐可能已被删除',
        details: { id }
      });
    }


    // 构建响应消息
    let message = '订阅套餐更新成功';
    if (creditsAddedCount > 0) {
      message += `，已为 ${creditsAddedCount} 个活跃订阅用户增加了积分`;
    }

    // 标准化返回的套餐数据
    const normalizedPlan = normalizeSubscriptionPlan(plan);

    res.json({
      success: true,
      message,
      data: { 
        plan: normalizedPlan,
        credits_adjusted: creditsAddedCount > 0,
        users_affected: creditsAddedCount
      }
    });
  } catch (error) {
    logger.error('Update subscription plan error:', error);
    
    // 详细的错误信息
    let errorMessage = '更新订阅套餐失败';
    let errorCode = 'UPDATE_ERROR';
    let errorDetails = null;

    if (error.name === 'ValidationError') {
      errorMessage = '数据验证失败';
      errorCode = 'VALIDATION_ERROR';
      errorDetails = Object.values(error.errors || {}).map(err => ({
        field: err.path,
        message: err.message
      }));
    } else if (error.name === 'CastError') {
      errorMessage = '无效的数据格式';
      errorCode = 'INVALID_FORMAT';
      errorDetails = { field: error.path, message: error.message };
    } else {
      errorDetails = {
        error_type: error.name || 'Unknown',
        error_message: error.message
      };
    }

    res.status(500).json({
      success: false,
      error: errorCode,
      message: errorMessage,
      details: errorDetails
    });
  }
};

// 删除订阅套餐（增强错误检查和安全提示）
const deleteSubscriptionPlan = async (req, res) => {
  try {
    const { id } = req.params;

    // 1. 验证ID格式
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        error: 'INVALID_ID',
        message: '无效的套餐ID格式',
        details: { id }
      });
    }

    // 2. 检查套餐是否存在
    const plan = await SubscriptionPlan.findById(id);
    if (!plan) {
      return res.status(404).json({
        success: false,
        error: 'PLAN_NOT_FOUND',
        message: '订阅套餐不存在',
        details: { id }
      });
    }

    // 3. 检查是否有用户正在使用此套餐（活跃订阅）
    const activeSubscriptions = await Subscription.countDocuments({
      plan_id: id,
      status: 'active',
      end_date: { $gt: new Date() } // 确保未过期
    });

    if (activeSubscriptions > 0) {
      return res.status(400).json({
        success: false,
        error: 'HAS_ACTIVE_SUBSCRIPTIONS',
        message: `无法删除套餐，还有 ${activeSubscriptions} 个活跃订阅正在使用此套餐`,
        details: {
          plan_id: id,
          plan_name: plan.name,
          active_subscriptions: activeSubscriptions
        }
      });
    }

    // 4. 检查是否有历史订阅记录（可选：仅警告，不阻止删除）
    const totalSubscriptions = await Subscription.countDocuments({
      plan_id: id
    });
    
    const hasHistory = totalSubscriptions > 0;

    // 5. 执行删除
    const deletedPlan = await SubscriptionPlan.findByIdAndDelete(id);
    if (!deletedPlan) {
      // 如果删除失败（可能被其他操作删除）
      return res.status(404).json({
        success: false,
        error: 'DELETE_FAILED',
        message: '订阅套餐删除失败，套餐可能已被删除',
        details: { id }
      });
    }


    res.json({
      success: true,
      message: '订阅套餐删除成功',
      data: {
        deleted_plan: {
          id: deletedPlan._id,
          name: deletedPlan.name
        },
        has_history: hasHistory,
        total_subscriptions: totalSubscriptions
      }
    });
  } catch (error) {
    logger.error('Delete subscription plan error:', error);
    
    // 详细的错误信息
    let errorMessage = '删除订阅套餐失败';
    let errorCode = 'DELETE_ERROR';
    let errorDetails = null;

    if (error.name === 'CastError') {
      errorMessage = '无效的套餐ID格式';
      errorCode = 'INVALID_ID';
      errorDetails = { id: req.params.id };
    } else if (error.name === 'ValidationError') {
      errorMessage = '数据验证失败';
      errorCode = 'VALIDATION_ERROR';
      errorDetails = Object.values(error.errors || {}).map(err => ({
        field: err.path,
        message: err.message
      }));
    } else if (error.code === 11000) {
      errorMessage = '套餐名称已存在';
      errorCode = 'DUPLICATE_NAME';
    } else {
      errorDetails = {
        error_type: error.name || 'Unknown',
        error_message: error.message
      };
    }

    res.status(500).json({
      success: false,
      error: errorCode,
      message: errorMessage,
      details: errorDetails
    });
  }
};


// 创建订阅
const createSubscription = async (req, res) => {
  try {
    const { plan_id, payment_method, transaction_id, auto_renew = true } = req.body;
    const userId = req.userType === 'admin' ? req.user.id : req.user._id; // 从JWT token中获取用户ID

    // 获取套餐信息
    const plan = await SubscriptionPlan.findById(plan_id);
    if (!plan) {
      return res.status(404).json({
        success: false,
        message: '订阅套餐不存在'
      });
    }

    if (!plan.active) {
      return res.status(400).json({
        success: false,
        message: '订阅套餐已停用'
      });
    }

    // 移除订阅限制，允许累加订阅时长
    // 检查用户是否已有活跃订阅（用于累加剩余时长）
    const existingSubscription = await Subscription.getCurrentSubscription(userId);
    const existingSubscriptions = await Subscription.find({
      user_id: userId,
      status: { $in: ['active', 'trial', 'pending'] }
    }).sort({ end_date: -1 });

    // 直接使用天数，不做类型判断（前端显示完全由管理员控制）
    const durationDays = plan.duration_days;
    
    // 订阅立即生效，从当前时间开始
    const now = new Date();
    const startDate = now;
    const endDate = new Date(now);
    endDate.setDate(endDate.getDate() + durationDays);
    
    // 如果有现有订阅且未过期，累加剩余时长
    if (existingSubscriptions.length > 0) {
      const latestEndDate = new Date(existingSubscriptions[0].end_date);
      if (latestEndDate > now) {
        const remainingDays = Math.ceil((latestEndDate - now) / (1000 * 60 * 60 * 24));
        endDate.setDate(endDate.getDate() + remainingDays);
        logger.log(`订阅立即生效并累加剩余时长: 新订阅${durationDays}天 + 剩余${remainingDays}天 = 总计${durationDays + remainingDays}天`);
      }
    }
    
    // 计算授予积分 - 直接使用 monthly_credits，不再按月数计算
    // 积分有效期完全跟随订阅时长（subscription.end_date）
    const grantedCredits = plan.benefits.monthly_credits || 0;

    // 计算支付金额
    const paymentAmount = plan.actual_price;

    // 检查用户是否有活跃订阅（用于恢复冻结积分）
    // 注意：existingSubscription 已在上面第429行声明，这里直接使用
    const hasActiveSubscription = existingSubscription && existingSubscription.status === 'active';

    // 创建订阅
    const subscription = new Subscription({
      user_id: userId,
      plan_id,
      start_date: startDate,
      end_date: endDate,
      status: 'active',
      // subscription_type 字段已移除，不再使用类型判断
      amount_paid: paymentAmount,
      payment_amount: paymentAmount,
      currency: plan.currency,
      payment_method,
      transaction_id,
      auto_renewal: auto_renew,
      credits_granted: grantedCredits,
      credits_used: 0
    });

    await subscription.save();

    // 如果订阅有效，解冻所有冻结的订阅积分
    // 这样积分记录的状态会与实际订阅状态保持一致
    // 注意：now 变量已在上面第422行声明
    if (subscription.status === 'active' && subscription.end_date > now) {
      try {
        await CreditService.unfreezeCredits(userId);
      } catch (unfreezeError) {
        logger.error('❌ 解冻积分失败（不影响订阅创建）:', unfreezeError.message);
        // 不抛出错误，让订阅创建继续
      }
    }

    // 发放订阅积分
    let userCredit = null;
    if (grantedCredits > 0) {
      userCredit = await CreditService.grantSubscriptionCredits(
        userId,
        grantedCredits,
        subscription._id,
        {
          plan_id: plan._id,
          plan_name: plan.name,
          duration_days: durationDays // 传递天数给积分服务（仅用于降级方案）
          // 不再传递 credit_expiry_days，积分有效期完全跟随订阅时长（subscription.end_date）
        }
      );
    }

    // 获取更新后的用户信息
    const updatedUser = await User.findById(userId);
    if (!updatedUser) {
      throw new Error('用户不存在');
    }


    // 确保返回完整的用户信息
    const userObject = updatedUser.toObject ? updatedUser.toObject() : updatedUser;
    delete userObject.password_hash;
    

    res.status(201).json({
      success: true,
      message: '订阅创建成功',
      data: {
        subscription,
        user: userObject,
        user_credit: userCredit
      }
    });
  } catch (error) {
    logger.error('Create subscription error:', error);
    res.status(500).json({
      success: false,
      message: '创建订阅失败: ' + error.message
    });
  }
};

// 取消订阅
const cancelSubscription = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason = '', immediate = false } = req.body;
    
    const subscription = await Subscription.findById(id);
    if (!subscription) {
      return res.status(404).json({
        success: false,
        message: '订阅不存在'
      });
    }

    // 权限检查
    if (req.userType !== 'admin' && subscription.user_id.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: '无权取消此订阅'
      });
    }

    await subscription.cancel(reason, immediate);

    // 如果立即取消，检查是否还有其他活跃订阅
    if (immediate) {
      const currentSubscription = await Subscription.getCurrentSubscription(subscription.user_id);
      if (!currentSubscription) {
        // 没有其他活跃订阅，冻结订阅积分
        // 注意：冻结的积分不会自动清理，只能由管理员手动清理
        await CreditService.handleSubscriptionExpiry(subscription.user_id);
      }
    }

    res.json({
      success: true,
      message: immediate ? '订阅已立即取消' : '订阅将在到期后取消'
    });
  } catch (error) {
    logger.error('Cancel subscription error:', error);
    res.status(500).json({
      success: false,
      message: '取消订阅失败'
    });
  }
};

// 续费订阅
const renewSubscription = async (req, res) => {
  // 开始事务
  const session = await mongoose.startSession();
  session.startTransaction();
  
  try {
    const { id } = req.params;
    const { payment_method, transaction_id } = req.body;
    
    const subscription = await Subscription.findById(id).populate('plan_id').session(session);
    if (!subscription) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({
        success: false,
        message: '订阅不存在'
      });
    }

    // 权限检查
    if (req.userType !== 'admin' && subscription.user_id.toString() !== req.user._id.toString()) {
      await session.abortTransaction();
      session.endSession();
      return res.status(403).json({
        success: false,
        message: '无权续费此订阅'
      });
    }

    if (!['expired', 'cancelled'].includes(subscription.status)) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({
        success: false,
        message: '只能续费已过期或已取消的订阅'
      });
    }

    await subscription.renew(payment_method, transaction_id);

    // 给用户添加积分
    let creditsToAdd = subscription.plan_id.benefits.monthly_credits;
    const plan = subscription.plan_id;
    
    if (plan.isYearlyPlan()) {
      // 年度会员获得12个月的积分
      creditsToAdd = plan.getYearlyMemberCredits();
    }
    
    let updatedUser = null;
    let creditRecord = null;
    
    if (creditsToAdd > 0) {
      // 使用新的积分系统发放订阅积分（在事务内执行，确保原子性）
      try {
        const userCredit = await CreditService.grantSubscriptionCredits(
          subscription.user_id,
          creditsToAdd,
          subscription._id,
          {
            plan_id: plan._id,
            plan_name: plan.name,
            duration_days: plan.duration_days || 30,
            // 积分有效期完全跟随订阅时长（subscription.end_date），不再单独配置
          },
          { session } // 传递事务会话
        );
        
        // 在事务内获取更新后的用户信息
        updatedUser = await User.findById(subscription.user_id).session(session);
        
        // 在事务内获取最新的 CreditRecord（由 grantSubscriptionCredits 创建）
        creditRecord = await CreditRecord.findOne({
          user_id: subscription.user_id,
          'metadata.subscription_id': subscription._id
        }).sort({ created_at: -1 }).session(session);
      } catch (creditError) {
        // 如果积分发放失败，回滚整个事务
        throw new Error(`订阅续费积分发放失败: ${creditError.message}`);
      }
    } else {
      // 没有积分需要发放，在事务内获取用户信息
      updatedUser = await User.findById(subscription.user_id).session(session);
    }

    // 提交事务（所有操作都在事务内完成）
    await session.commitTransaction();
    await session.endSession();

    res.json({
      success: true,
      message: '订阅续费成功',
      data: {
        subscription,
        user: updatedUser,
        creditRecord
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
        // 忽略回滚错误
        logger.warn('⚠️ [事务回滚] 回滚失败:', abortError.message);
      }
      // 结束会话
      try {
        await session.endSession();
      } catch (endError) {
        // 忽略结束会话错误
        logger.warn('⚠️ [会话结束] 结束会话失败:', endError.message);
      }
    }
    
    logger.error('Renew subscription error:', error);
    res.status(500).json({
      success: false,
      message: `续费订阅失败: ${error.message || '未知错误'}`
    });
  }
};


// 获取即将到期的订阅
const getExpiringSubscriptions = async (req, res) => {
  try {
    const { days = 7, limit = 50 } = req.query;
    
    const subscriptions = await Subscription.getExpiringSubscriptions(parseInt(days), parseInt(limit));

    res.json({
      success: true,
      data: { subscriptions }
    });
  } catch (error) {
    logger.error('Get expiring subscriptions error:', error);
    res.status(500).json({
      success: false,
      message: '获取即将到期订阅失败'
    });
  }
};

// 批量操作订阅
const batchUpdateSubscriptions = async (req, res) => {
  try {
    const { subscription_ids, action } = req.body;
    
    if (!subscription_ids || !Array.isArray(subscription_ids) || subscription_ids.length === 0) {
      return res.status(400).json({
        success: false,
        message: '订阅ID列表不能为空'
      });
    }

    let query = { _id: { $in: subscription_ids } };
    
    // 普通用户只能操作自己的订阅
    if (req.userType !== 'admin') {
      query.user_id = req.user._id;
    }

    let result;
    let message = '';

    switch (action) {
      case 'cancel':
        result = await Subscription.updateMany(
          { ...query, status: 'active' },
          { 
            $set: { 
              status: 'cancelled',
              'cancellation.cancelled_at': new Date(),
              'cancellation.reason': '批量取消'
            }
          }
        );
        message = '订阅已批量取消';
        break;
      case 'pause':
        result = await Subscription.updateMany(
          { ...query, status: 'active' },
          { $set: { status: 'paused' } }
        );
        message = '订阅已批量暂停';
        break;
      case 'resume':
        result = await Subscription.updateMany(
          { ...query, status: 'paused' },
          { $set: { status: 'active' } }
        );
        message = '订阅已批量恢复';
        break;
      default:
        return res.status(400).json({
          success: false,
          message: '无效的操作类型'
        });
    }

    res.json({
      success: true,
      message,
      data: {
        matched_count: result.matchedCount,
        modified_count: result.modifiedCount
      }
    });
  } catch (error) {
    logger.error('Batch update subscriptions error:', error);
    res.status(500).json({
      success: false,
      message: '批量操作失败'
    });
  }
};

// 获取当前用户订阅信息
const getCurrentUserSubscription = async (req, res) => {
  try {
    const userId = req.user._id;
    const subscription = await Subscription.getCurrentSubscription(userId);
    
    // 如果没有订阅，返回 null 而不是空对象
    if (!subscription) {
      return res.json({
        success: true,
        data: { subscription: null }
      });
    }

    // 使用数据标准化中间件处理订阅数据
    const { normalizeSubscription } = require('../middleware/dataNormalization');
    const normalizedSubscription = normalizeSubscription(subscription);
    
    res.json({
      success: true,
      data: { subscription: normalizedSubscription }
    });
  } catch (error) {
    logger.error('Get current user subscription error:', error);
    res.status(500).json({
      success: false,
      message: '获取订阅信息失败',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// 获取订阅管理统计信息
const getSubscriptionStats = async (req, res) => {
  try {
    // 冻结积分数量
    const frozenCredits = await UserCredit.aggregate([
      { $match: { credit_status: 'frozen' } },
      { $group: { _id: null, total: { $sum: '$remaining' } } }
    ]);
    const frozenCreditsCount = frozenCredits[0]?.total || 0;

    // 总积分数量（所有活跃积分）
    const totalCredits = await UserCredit.aggregate([
      { $match: { credit_status: 'active' } },
      { $group: { _id: null, total: { $sum: '$remaining' } } }
    ]);
    const totalCreditsCount = totalCredits[0]?.total || 0;

    // 订阅即将到期用户数量（7天内）
    const sevenDaysLater = new Date();
    sevenDaysLater.setDate(sevenDaysLater.getDate() + 7);
    const expiringSubscriptionsCount = await Subscription.countDocuments({
      status: 'active',
      end_date: { $lte: sevenDaysLater, $gt: new Date() }
    });

    res.json({
      success: true,
      data: {
        frozen_credits: frozenCreditsCount,
        total_credits: totalCreditsCount,
        expiring_subscriptions_count: expiringSubscriptionsCount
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

// 获取订阅即将到期7天的用户列表
const getExpiringSubscriptionsList = async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const sevenDaysLater = new Date();
    sevenDaysLater.setDate(sevenDaysLater.getDate() + 7);

    const query = {
      status: 'active',
      end_date: { $lte: sevenDaysLater, $gt: new Date() }
    };

    const skip = (page - 1) * limit;

    const [subscriptions, total] = await Promise.all([
      Subscription.find(query)
        .populate('user_id', 'username phone wechat_openid')
        .populate('plan_id', 'name price duration_days')
        .sort({ end_date: 1 })
        .skip(skip)
        .limit(parseInt(limit)),
      Subscription.countDocuments(query)
    ]);

    // 计算剩余天数
    const subscriptionsWithDays = subscriptions.map(sub => {
      const daysLeft = Math.ceil((sub.end_date - new Date()) / (1000 * 60 * 60 * 24));
      return {
        ...sub.toObject(),
        days_left: daysLeft
      };
    });

    res.json({
      success: true,
      data: {
        subscriptions: subscriptionsWithDays,
        pagination: {
          current_page: parseInt(page),
          total_pages: Math.ceil(total / limit),
          total_items: total,
          items_per_page: parseInt(limit)
        }
      }
    });
  } catch (error) {
    logger.error('Get expiring subscriptions list error:', error);
    res.status(500).json({
      success: false,
      message: '获取即将到期订阅列表失败'
    });
  }
};

// 获取冻结积分7天即将清理的用户列表
const getFrozenCreditsExpiringList = async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const sevenDaysLater = new Date();
    sevenDaysLater.setDate(sevenDaysLater.getDate() + 7);
    const twentyThreeDaysAgo = new Date();
    twentyThreeDaysAgo.setDate(twentyThreeDaysAgo.getDate() - 23); // 冻结7天后即将清理

    const query = {
      credit_status: 'frozen',
      frozen_at: { $gte: twentyThreeDaysAgo, $lte: sevenDaysLater }
    };

    const skip = (page - 1) * limit;

    const [frozenCredits, total] = await Promise.all([
      UserCredit.find(query)
        .populate('user_id', 'username phone wechat_openid')
        .sort({ frozen_at: 1 })
        .skip(skip)
        .limit(parseInt(limit)),
      UserCredit.countDocuments(query)
    ]);

    // 按用户分组并计算总冻结积分
    const userMap = new Map();
    frozenCredits.forEach(credit => {
      const userId = credit.user_id._id.toString();
      if (!userMap.has(userId)) {
        userMap.set(userId, {
          user: credit.user_id,
          total_frozen: 0,
          credits: []
          // days_until_cleanup 已删除，冻结积分由管理员手动控制
        });
      }
      const userData = userMap.get(userId);
      userData.total_frozen += credit.remaining;
      userData.credits.push(credit);
      // 注意：冻结积分不会自动清理，由管理员手动控制
    });

    const usersList = Array.from(userMap.values());

    res.json({
      success: true,
      data: {
        users: usersList,
        pagination: {
          current_page: parseInt(page),
          total_pages: Math.ceil(total / limit),
          total_items: total,
          items_per_page: parseInt(limit)
        }
      }
    });
  } catch (error) {
    logger.error('Get frozen credits expiring list error:', error);
    res.status(500).json({
      success: false,
      message: '获取冻结积分即将清理列表失败'
    });
  }
};

// 执行清理过期冻结积分任务
const executeCleanupTask = async (req, res) => {
  try {
    const scriptPath = require('path').join(__dirname, '../scripts/cleanExpiredFrozenCredits.js');
    
    // 执行清理脚本
    const { stdout, stderr } = await execAsync(`node ${scriptPath}`);
    
    if (stderr) {
      logger.error('清理任务错误:', stderr);
    }

    res.json({
      success: true,
      message: '清理任务执行成功',
      data: {
        output: stdout,
        error: stderr || null
      }
    });
  } catch (error) {
    logger.error('Execute cleanup task error:', error);
    res.status(500).json({
      success: false,
      message: '执行清理任务失败: ' + error.message
    });
  }
};

// 批量发送通知（订阅即将到期）
const sendExpiryNotifications = async (req, res) => {
  try {
    const { custom_message = '' } = req.body;
    const sevenDaysLater = new Date();
    sevenDaysLater.setDate(sevenDaysLater.getDate() + 7);

    const subscriptions = await Subscription.find({
      status: 'active',
      end_date: { $lte: sevenDaysLater, $gt: new Date() }
    }).populate('user_id', 'wechat_openid username');

    const results = {
      success: 0,
      failed: 0,
      skipped: 0,
      details: []
    };

    for (const subscription of subscriptions) {
      const user = subscription.user_id;
      
      if (!user || !user.wechat_openid) {
        results.skipped++;
        results.details.push({
          user_id: user?._id,
          username: user?.username,
          status: 'skipped',
          reason: '用户未绑定微信'
        });
        continue;
      }

      try {
        await wechatNotificationService.sendSubscriptionExpiryReminder(
          user.wechat_openid,
          {
            end_date: subscription.end_date,
            plan_name: subscription.plan_id?.name || ''
          },
          custom_message
        );
        results.success++;
        results.details.push({
          user_id: user._id,
          username: user.username,
          status: 'success'
        });
      } catch (error) {
        results.failed++;
        results.details.push({
          user_id: user._id,
          username: user.username,
          status: 'failed',
          error: error.message
        });
      }
    }

    res.json({
      success: true,
      message: `通知发送完成：成功 ${results.success}，失败 ${results.failed}，跳过 ${results.skipped}`,
      data: results
    });
  } catch (error) {
    logger.error('Send expiry notifications error:', error);
    res.status(500).json({
      success: false,
      message: '发送通知失败: ' + error.message
    });
  }
};

// 批量发送通知（冻结积分即将清理）
const sendFreezeCleanupNotifications = async (req, res) => {
  try {
    const { custom_message = '' } = req.body;
    const sevenDaysLater = new Date();
    sevenDaysLater.setDate(sevenDaysLater.getDate() + 7);
    const twentyThreeDaysAgo = new Date();
    twentyThreeDaysAgo.setDate(twentyThreeDaysAgo.getDate() - 23);

    const frozenCredits = await UserCredit.find({
      credit_status: 'frozen',
      frozen_at: { $gte: twentyThreeDaysAgo, $lte: sevenDaysLater }
    }).populate('user_id', 'wechat_openid username');

    // 按用户分组
    const userMap = new Map();
    frozenCredits.forEach(credit => {
      const userId = credit.user_id._id.toString();
      if (!userMap.has(userId)) {
        userMap.set(userId, {
          user: credit.user_id,
          total_frozen: 0,
          frozen_at: credit.frozen_at
        });
      }
      const userData = userMap.get(userId);
      userData.total_frozen += credit.remaining;
      if (credit.frozen_at < userData.frozen_at) {
        userData.frozen_at = credit.frozen_at;
      }
    });

    const results = {
      success: 0,
      failed: 0,
      skipped: 0,
      details: []
    };

    for (const [userId, userData] of userMap) {
      const user = userData.user;
      
      if (!user || !user.wechat_openid) {
        results.skipped++;
        results.details.push({
          user_id: user?._id,
          username: user?.username,
          status: 'skipped',
          reason: '用户未绑定微信'
        });
        continue;
      }

      try {
        await wechatNotificationService.sendCreditFreezeReminder(
          user.wechat_openid,
          {
            total_frozen: userData.total_frozen,
            frozen_at: userData.frozen_at
          },
          custom_message
        );
        results.success++;
        results.details.push({
          user_id: user._id,
          username: user.username,
          status: 'success'
        });
      } catch (error) {
        results.failed++;
        results.details.push({
          user_id: user._id,
          username: user.username,
          status: 'failed',
          error: error.message
        });
      }
    }

    res.json({
      success: true,
      message: `通知发送完成：成功 ${results.success}，失败 ${results.failed}，跳过 ${results.skipped}`,
      data: results
    });
  } catch (error) {
    logger.error('Send freeze cleanup notifications error:', error);
    res.status(500).json({
      success: false,
      message: '发送通知失败: ' + error.message
    });
  }
};

module.exports = {
  getSubscriptionPlans,
  createSubscriptionPlan,
  updateSubscriptionPlan,
  deleteSubscriptionPlan,
  getCurrentUserSubscription,
  createSubscription,
  cancelSubscription,
  renewSubscription,
  getExpiringSubscriptions,
  batchUpdateSubscriptions,
  getSubscriptionStats,
  getExpiringSubscriptionsList,
  getFrozenCreditsExpiringList,
  executeCleanupTask,
  sendExpiryNotifications,
  sendFreezeCleanupNotifications
};