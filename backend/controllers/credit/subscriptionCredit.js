/**
 * 订阅积分管理模块
 */

const mongoose = require('mongoose');
const UserCredit = require('../../models/UserCredit');
const User = require('../../models/User');
const CreditRecord = require('../../models/CreditRecord');
const Subscription = require('../../models/Subscription');
const SubscriptionPlan = require('../../models/SubscriptionPlan');
const CreditService = require('../../services/creditService');
const logger = require('../../utils/logger');
const { validateCreditAmount, checkUserPermission } = require('./helpers');

// 获取用户订阅积分详情
const getUserSubscriptionCredits = async (req, res) => {
  try {
    const { userId } = req.params;
    
    // 检查权限
    const permissionCheck = checkUserPermission(req, userId);
    if (!permissionCheck.allowed) {
      return res.status(permissionCheck.error.statusCode).json({
        success: false,
        message: '无权查看此用户的订阅积分'
      });
    }

    const subscriptionCredits = await UserCredit.find({
      user_id: userId,
      credit_source: 'subscription',
      credit_status: 'active',
      points: { $gt: 0 }
    }).sort({ created_at: 1 }); // 只按创建时间排序，没有过期时间

    const total = subscriptionCredits.reduce((sum, c) => sum + c.points, 0);

    res.json({
      success: true,
      data: {
        total,
        credits: subscriptionCredits,
        count: subscriptionCredits.length
      }
    });
  } catch (error) {
    logger.error('Get user subscription credits error:', error);
    res.status(500).json({
      success: false,
      message: '获取订阅积分详情失败'
    });
  }
};

// 发放订阅积分
const grantSubscriptionCredits = async (req, res) => {
  try {
    const { userId } = req.params;
    const { amount, description } = req.body;

    // 验证积分数量
    const amountValidation = validateCreditAmount(amount);
    if (!amountValidation.valid) {
      return res.status(amountValidation.error.statusCode).json(amountValidation.error);
    }

    const subscription = await Subscription.findOne({
      user_id: userId
    }).sort({ created_at: -1 });

    if (!subscription) {
      return res.status(400).json({
        success: false,
        message: '用户没有订阅记录，无法发放订阅积分'
      });
    }

    const plan = await SubscriptionPlan.findById(subscription.plan_id);

    await CreditService.grantSubscriptionCredits(
      userId,
      amount,
      subscription._id,
      {
        plan_id: plan?._id || null,
        plan_name: plan?.name || '',
        duration_days: plan?.duration_days || (subscription.end_date ? Math.ceil((subscription.end_date - subscription.start_date) / (1000 * 60 * 60 * 24)) : 30),
        // 积分有效期完全跟随订阅时长（subscription.end_date），不再单独配置
      }
    );

    res.json({
      success: true,
      message: '订阅积分发放成功',
      data: {
        user_id: userId,
        amount,
        subscription_id: subscription._id
      }
    });
  } catch (error) {
    logger.error('Grant subscription credits error:', error);
    res.status(500).json({
      success: false,
      message: `发放订阅积分失败: ${error.message}`
    });
  }
};

// 扣除订阅积分
const deductSubscriptionCredits = async (req, res) => {
  try {
    const { userId } = req.params;
    const { amount, description } = req.body;

    // 验证积分数量
    const amountValidation = validateCreditAmount(amount);
    if (!amountValidation.valid) {
      return res.status(amountValidation.error.statusCode).json(amountValidation.error);
    }

    // 检查用户是否存在
    const { checkUserExists } = require('./helpers');
    const userCheck = await checkUserExists(userId);
    if (!userCheck.exists) {
      return res.status(userCheck.error.statusCode).json(userCheck.error);
    }
    const user = userCheck.user;

    // 使用事务确保多表操作的原子性
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      // 查找所有订阅积分（包括active和frozen状态），因为管理员扣除时应该能够扣除所有订阅积分
      const subscriptionCredits = await UserCredit.find({
        user_id: userId,
        credit_source: 'subscription',
        credit_status: { $in: ['active', 'frozen'] }, // 包括active和frozen状态的订阅积分
        points: { $gt: 0 }
      }).sort({ created_at: 1 }).session(session); // 只按创建时间排序，没有过期时间

      const totalSubscriptionCredits = subscriptionCredits.reduce((sum, credit) => sum + credit.points, 0);

      if (totalSubscriptionCredits < amount) {
        await session.abortTransaction();
        session.endSession();
        return res.status(400).json({
          success: false,
          message: `订阅积分不足，当前订阅积分（包括冻结）: ${totalSubscriptionCredits}，需要扣除: ${amount}`
        });
      }

      const balanceBefore = user.credits_balance;
      let remainingAmount = amount;
      const deductedCredits = [];

      // 扣除积分记录
      for (const credit of subscriptionCredits) {
        if (remainingAmount <= 0) break;

        const deductAmount = Math.min(credit.points, remainingAmount);
        credit.points -= deductAmount;
        remainingAmount -= deductAmount;

        // 如果积分被完全扣除，保持当前状态（active 或 frozen），points 为 0
        // 如果冻结积分被部分扣除，保持 frozen 状态（剩余部分仍然是冻结的）
        await credit.save({ session });
        deductedCredits.push({
          credit_id: credit._id,
          amount: deductAmount,
          original_status: credit.credit_status, // 记录原始状态
          // expires_at 已移除：积分没有过期时间
        });
      }

      // 更新用户总积分余额
      await User.findByIdAndUpdate(
        userId,
        { $inc: { credits_balance: -amount } },
        { session }
      );

      // 创建积分记录
      const updatedUser = await User.findById(userId).session(session);
      const balanceAfter = updatedUser.credits_balance;

      await CreditRecord.create([{
        user_id: userId,
        type: 'penalty',
        amount: -amount,
        balance_before: balanceBefore,
        balance_after: balanceAfter,
        description: description || '管理员手动扣除订阅积分',
        metadata: {
          admin_id: req.user._id,
          admin_username: req.user.username,
          operation_type: 'admin_deduct_subscription',
          deducted_credits: deductedCredits
        }
      }], { session });

      // 提交事务
      await session.commitTransaction();
      session.endSession();

      res.json({
        success: true,
        message: '订阅积分扣除成功',
        data: {
          user_id: userId,
          amount: -amount,
          balance_before: balanceBefore,
          balance_after: balanceAfter,
          deducted_credits: deductedCredits.length
        }
      });
    } catch (error) {
      // 回滚事务
      await session.abortTransaction();
      session.endSession();
      throw error;
    }
  } catch (error) {
    logger.error('Deduct subscription credits error:', error);
    res.status(500).json({
      success: false,
      message: `扣除订阅积分失败: ${error.message}`
    });
  }
};

module.exports = {
  getUserSubscriptionCredits,
  grantSubscriptionCredits,
  deductSubscriptionCredits
};

