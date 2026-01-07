/**
 * 用户控制器共享辅助函数
 */

const logger = require('../../utils/logger');

/**
 * 验证积分数量
 * @param {Number} amount - 积分数量
 * @returns {Object} { valid: boolean, error?: Object }
 */
function validateCreditAmount(amount) {
  if (!amount || amount <= 0) {
    return {
      valid: false,
      error: {
        success: false,
        message: '积分数量必须大于0',
        statusCode: 400
      }
    };
  }
  return { valid: true };
}

/**
 * 检查用户是否存在
 * @param {String} userId - 用户ID
 * @returns {Promise<Object>} { exists: boolean, user?: Object, error?: Object }
 */
async function checkUserExists(userId) {
  const User = require('../../models/User');
  const user = await User.findById(userId);
  if (!user) {
    return {
      exists: false,
      error: {
        success: false,
        message: '用户不存在',
        statusCode: 404
      }
    };
  }
  return { exists: true, user };
}

/**
 * 检查权限（用户只能访问自己的数据，管理员可以访问所有数据）
 * @param {Object} req - Express请求对象
 * @param {String} targetUserId - 目标用户ID
 * @returns {Object} { allowed: boolean, error?: Object }
 */
function checkUserPermission(req, targetUserId) {
  if (req.userType !== 'admin' && req.user._id.toString() !== targetUserId) {
    return {
      allowed: false,
      error: {
        success: false,
        message: '无权访问此用户数据',
        statusCode: 403
      }
    };
  }
  return { allowed: true };
}

module.exports = {
  validateCreditAmount,
  checkUserExists,
  checkUserPermission
};

