/**
 * 冻结积分管理模块
 */

const UserCredit = require('../../models/UserCredit');
const CreditService = require('../../services/creditService');
const logger = require('../../utils/logger');
const { checkUserPermission } = require('./helpers');

// 获取用户冻结积分详情
const getUserFrozenCredits = async (req, res) => {
  try {
    const { userId } = req.params;
    
    // 检查权限
    const permissionCheck = checkUserPermission(req, userId);
    if (!permissionCheck.allowed) {
      return res.status(permissionCheck.error.statusCode).json({
        success: false,
        message: '无权查看此用户的冻结积分'
      });
    }

    const frozenCredits = await UserCredit.find({
      user_id: userId,
      credit_status: 'frozen',
      points: { $gt: 0 }
    }).sort({ frozen_at: 1 });

    const total = frozenCredits.reduce((sum, c) => sum + c.points, 0);

    res.json({
      success: true,
      data: {
        total,
        credits: frozenCredits,
        count: frozenCredits.length
      }
    });
  } catch (error) {
    logger.error('Get user frozen credits error:', error);
    res.status(500).json({
      success: false,
      message: '获取冻结积分详情失败'
    });
  }
};

// 冻结用户积分（手动）
const freezeUserCredits = async (req, res) => {
  try {
    const { userId } = req.params;

    const result = await CreditService.freezeCredits(userId);

    res.json({
      success: true,
      message: '积分冻结成功',
      data: {
        user_id: userId,
        frozen_count: result.frozen_count,
        total_frozen: result.total_frozen
      }
    });
  } catch (error) {
    logger.error('Freeze user credits error:', error);
    res.status(500).json({
      success: false,
      message: `冻结积分失败: ${error.message}`
    });
  }
};

// 解冻用户积分（手动）
const unfreezeUserCredits = async (req, res) => {
  try {
    const { userId } = req.params;

    const result = await CreditService.unfreezeCredits(userId);

    res.json({
      success: true,
      message: '积分解冻成功',
      data: {
        user_id: userId,
        unfrozen_count: result.unfrozen_count,
        total_unfrozen: result.total_unfrozen
      }
    });
  } catch (error) {
    logger.error('Unfreeze user credits error:', error);
    res.status(500).json({
      success: false,
      message: `解冻积分失败: ${error.message}`
    });
  }
};

// 获取所有冻结积分列表（管理员）
const getAllFrozenCredits = async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const skip = (page - 1) * limit;

    const [frozenCredits, total] = await Promise.all([
      UserCredit.find({
        credit_status: 'frozen',
        points: { $gt: 0 }
      })
        .populate('user_id', 'username phone wechat_nickname wechat_openid')
        .sort({ frozen_at: 1 })
        .skip(skip)
        .limit(parseInt(limit)),
      UserCredit.countDocuments({
        credit_status: 'frozen',
        points: { $gt: 0 }
      })
    ]);

    res.json({
      success: true,
      data: {
        credits: frozenCredits,
        pagination: {
          current_page: parseInt(page),
          total_pages: Math.ceil(total / limit),
          total_items: total,
          items_per_page: parseInt(limit)
        }
      }
    });
  } catch (error) {
    logger.error('Get all frozen credits error:', error);
    res.status(500).json({
      success: false,
      message: '获取冻结积分列表失败'
    });
  }
};

module.exports = {
  getUserFrozenCredits,
  freezeUserCredits,
  unfreezeUserCredits,
  getAllFrozenCredits
};

