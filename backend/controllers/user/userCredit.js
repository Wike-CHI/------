/**
 * 用户积分管理模块
 */

const mongoose = require('mongoose');
const User = require('../../models/User');
const CreditRecord = require('../../models/CreditRecord');
const logger = require('../../utils/logger');
const { validateCreditAmount, checkUserExists } = require('./helpers');

// 调整用户积分（管理员）
const adjustUserCredits = async (req, res) => {
  try {
    const { id } = req.params;
    const { amount, type, description } = req.body;
    
    const userCheck = await checkUserExists(id);
    if (!userCheck.exists) {
      return res.status(userCheck.error.statusCode).json(userCheck.error);
    }
    const user = userCheck.user;

    const CreditService = require('../../services/creditService');
    let updatedUser = null;
    const balanceBefore = user.credits_balance || 0;
    
    if (type === 'set') {
      // 直接设置总积分：清空所有积分记录，设置为新的总积分
      const targetBalance = Math.max(0, amount);
      const difference = targetBalance - balanceBefore;
      
      if (difference === 0) {
        return res.json({
          success: true,
          message: '积分未变化',
          data: {
            user_id: id,
            balance_before: balanceBefore,
            balance_after: balanceBefore
          }
        });
      }
      
      // 使用事务确保操作的原子性
      const session = await mongoose.startSession();
      session.startTransaction();
      
      try {
        // 1. 清空所有积分记录
        const UserCredit = require('../../models/UserCredit');
        await UserCredit.updateMany(
          { user_id: id, points: { $gt: 0 } },
          { $set: { points: 0 } },
          { session }
        );
        
        // 2. 直接设置用户总积分
        await User.findByIdAndUpdate(
          id,
          { $set: { credits_balance: targetBalance } },
          { session }
        );
        
        // 3. 如果目标积分大于0，创建新的奖励积分记录
        if (targetBalance > 0) {
          const difference = targetBalance - balanceBefore;
          if (difference > 0) {
            // 使用 grantRewardCredits 创建奖励积分记录（不在事务中，因为可能涉及复杂逻辑）
            // 但我们已经设置了总积分，所以需要重新查询以确保一致性
            await session.commitTransaction();
            session.endSession();
            
            // 在事务外调用 grantRewardCredits（因为它内部可能不支持事务）
            try {
              await CreditService.grantRewardCredits(id, difference, {
                description: description || `管理员直接设置总积分`,
                metadata: {
                  admin_operation: {
                    admin_id: req.user._id,
                    admin_username: req.user.username,
                    operation_type: 'set',
                    reason: description,
                    balance_before: balanceBefore,
                    balance_after: targetBalance
                  }
                }
              });
            } catch (grantError) {
              // 如果创建积分记录失败，用户积分已经设置，记录警告
              logger.warn(`⚠️ [adjustUserCredits] 设置积分后创建积分记录失败:`, grantError.message);
            }
          } else {
            // difference <= 0，不需要创建奖励积分记录
            await session.commitTransaction();
            session.endSession();
          }
        } else {
          // targetBalance === 0，直接提交事务
          await session.commitTransaction();
          session.endSession();
        }
        
        // 4. 重新查询用户，获取最终积分余额
        updatedUser = await User.findById(id);
        const finalBalance = updatedUser?.credits_balance || 0;
        
        // 5. 创建积分记录（记录实际的变化）
        const actualDifference = finalBalance - balanceBefore;
        if (actualDifference !== 0) {
          await CreditRecord.create([{
            user_id: id,
            type: actualDifference > 0 ? 'bonus' : 'penalty',
            amount: actualDifference,
            balance_before: balanceBefore,
            balance_after: finalBalance,
            description: description || `管理员直接设置总积分为 ${targetBalance}`,
            metadata: {
              admin_operation: {
                admin_id: req.user._id,
                admin_username: req.user.username,
                operation_type: 'set',
                reason: description,
                target_balance: targetBalance,
                actual_balance: finalBalance
              }
            }
          }]);
        }
        
      } catch (error) {
        // 回滚事务
        await session.abortTransaction();
        session.endSession();
        throw error;
      }
      
    } else if (type === 'add') {
      // 增加积分：发放奖励积分（永久有效）
      await CreditService.grantRewardCredits(id, amount, {
        description: description || `管理员增加积分`,
        metadata: {
          admin_operation: {
            admin_id: req.user._id,
            admin_username: req.user.username,
            operation_type: 'add',
            reason: description
          }
        }
      });
      updatedUser = await User.findById(id);
    } else if (type === 'deduct') {
      // 扣除积分：使用新的积分系统扣除
      const availableCredits = await CreditService.getAvailableCredits(id);
      if (availableCredits < amount) {
        return res.status(400).json({
          success: false,
          message: '积分余额不足'
        });
      }
      await CreditService.consumeCredits(id, amount, {
        description: description || `管理员扣除积分`,
        metadata: {
          admin_operation: {
            admin_id: req.user._id,
            admin_username: req.user.username,
            operation_type: 'deduct',
            reason: description
          }
        }
      });
      updatedUser = await User.findById(id);
    } else {
      return res.status(400).json({
        success: false,
        message: '无效的操作类型，支持的类型：set（直接设置）、add（增加）、deduct（扣除）'
      });
    }

    res.json({
      success: true,
      message: type === 'set' 
        ? `积分已直接设置为 ${updatedUser.credits_balance}`
        : `积分${type === 'add' ? '增加' : '扣除'}成功`,
      data: {
        user_id: id,
        amount: type === 'set' ? updatedUser.credits_balance : (type === 'add' ? amount : -amount),
        balance_before: balanceBefore,
        balance_after: updatedUser.credits_balance
      }
    });
  } catch (error) {
    logger.error('Adjust user credits error:', error);
    res.status(500).json({
      success: false,
      message: '调整积分失败: ' + error.message
    });
  }
};

module.exports = {
  adjustUserCredits
};

