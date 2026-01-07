/**
 * 奖励积分管理模块
 */

const mongoose = require('mongoose');
const UserCredit = require('../../models/UserCredit');
const User = require('../../models/User');
const CreditRecord = require('../../models/CreditRecord');
const CreditService = require('../../services/creditService');
const logger = require('../../utils/logger');
const { validateCreditAmount, checkUserExists, checkUserPermission } = require('./helpers');

// 获取用户奖励积分详情
const getUserRewardCredits = async (req, res) => {
  try {
    const { userId } = req.params;
    
    // 检查权限
    const permissionCheck = checkUserPermission(req, userId);
    if (!permissionCheck.allowed) {
      return res.status(permissionCheck.error.statusCode).json({
        success: false,
        message: '无权查看此用户的奖励积分'
      });
    }

    const rewardCredits = await UserCredit.find({
      user_id: userId,
      credit_source: 'reward',
      credit_status: 'active',
      points: { $gt: 0 }
    }).sort({ created_at: 1 });

    const total = rewardCredits.reduce((sum, c) => sum + c.points, 0);

    res.json({
      success: true,
      data: {
        total,
        credits: rewardCredits,
        count: rewardCredits.length
      }
    });
  } catch (error) {
    logger.error('Get user reward credits error:', error);
    res.status(500).json({
      success: false,
      message: '获取奖励积分详情失败'
    });
  }
};

// 发放奖励积分
const grantRewardCredits = async (req, res) => {
  try {
    const { userId } = req.params;
    const { amount, description } = req.body;

    // 验证积分数量
    const amountValidation = validateCreditAmount(amount);
    if (!amountValidation.valid) {
      return res.status(amountValidation.error.statusCode).json(amountValidation.error);
    }

    await CreditService.grantRewardCredits(userId, amount, {
      description: description || '管理员手动发放奖励积分',
      metadata: {
        admin_id: req.user._id,
        admin_username: req.user.username,
        operation_type: 'admin_grant'
      }
    });

    res.json({
      success: true,
      message: '奖励积分发放成功',
      data: {
        user_id: userId,
        amount
      }
    });
  } catch (error) {
    logger.error('Grant reward credits error:', error);
    res.status(500).json({
      success: false,
      message: `发放奖励积分失败: ${error.message}`
    });
  }
};

// 扣除奖励积分
const deductRewardCredits = async (req, res) => {
  try {
    const { userId } = req.params;
    const { amount, description } = req.body;

    // 验证积分数量
    const amountValidation = validateCreditAmount(amount);
    if (!amountValidation.valid) {
      return res.status(amountValidation.error.statusCode).json(amountValidation.error);
    }

    // 检查用户是否存在
    const userCheck = await checkUserExists(userId);
    if (!userCheck.exists) {
      return res.status(userCheck.error.statusCode).json(userCheck.error);
    }
    const user = userCheck.user;

    // 使用事务确保多表操作的原子性
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      const rewardCredits = await UserCredit.find({
        user_id: userId,
        credit_source: 'reward',
        credit_status: 'active',
        points: { $gt: 0 }
      }).sort({ created_at: 1 }).session(session);

      const totalRewardCredits = rewardCredits.reduce((sum, credit) => sum + credit.points, 0);

      if (totalRewardCredits < amount) {
        await session.abortTransaction();
        session.endSession();
        return res.status(400).json({
          success: false,
          message: `奖励积分不足，当前奖励积分: ${totalRewardCredits}，需要扣除: ${amount}`
        });
      }

      const balanceBefore = user.credits_balance;
      let remainingAmount = amount;
      const deductedCredits = [];

      // 扣除积分记录
      for (const credit of rewardCredits) {
        if (remainingAmount <= 0) break;

        const deductAmount = Math.min(credit.points, remainingAmount);
        credit.points -= deductAmount;
        remainingAmount -= deductAmount;

        // 积分被完全扣除后，保持 active 状态，points 为 0
        await credit.save({ session });
        deductedCredits.push({
          credit_id: credit._id,
          amount: deductAmount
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
        description: description || '管理员手动扣除奖励积分',
        metadata: {
          admin_id: req.user._id,
          admin_username: req.user.username,
          operation_type: 'admin_deduct',
          deducted_credits: deductedCredits
        }
      }], { session });

      // 提交事务
      await session.commitTransaction();
      session.endSession();

      res.json({
        success: true,
        message: '奖励积分扣除成功',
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
    logger.error('Deduct reward credits error:', error);
    res.status(500).json({
      success: false,
      message: `扣除奖励积分失败: ${error.message}`
    });
  }
};

module.exports = {
  getUserRewardCredits,
  grantRewardCredits,
  deductRewardCredits
};

