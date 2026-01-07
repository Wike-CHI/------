/**
 * 手机号管理模块
 */

const crypto = require('crypto');
const User = require('../../models/User');
const { normalizeUser } = require('../../middleware/dataNormalization');
const logger = require('../../utils/logger');
const { checkUserExists } = require('./helpers');

// 绑定手机号（首次微信登录）
const bindPhone = async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    // 使用 let 声明，确保可以重新赋值
    let phone = req.body.phone;
    let code = req.body.code;

    if (!phone || !code) {
      return res.status(400).json({
        success: false,
        message: '手机号和验证码不能为空'
      });
    }

    // 验证手机号格式：确保是11位数字，去除+86等前缀
    // 去除可能的+86、0086、86等前缀和空格
    let cleanPhone = phone.replace(/^(\+86|0086|86|\s+)/, '').replace(/\s+/g, '');
    
    // 验证是否为11位数字（1开头，第二位3-9）
    if (!/^1[3-9]\d{9}$/.test(cleanPhone)) {
      return res.status(400).json({
        success: false,
        message: '请输入有效的11位手机号码（不含+86等前缀）'
      });
    }
    
    // 使用清理后的手机号（重新赋值，确保使用 let 声明）
    phone = cleanPhone;

    // 验证验证码
    const smsService = require('../../services/smsService');
    const verifyResult = await smsService.verifyCode(phone, code);
    if (!verifyResult.valid) {
      return res.status(400).json({
        success: false,
        message: verifyResult.message || '验证码错误或已过期',
        code: 'INVALID_CODE'
      });
    }

    // 检查手机号是否已被其他用户使用
    const existingUser = await User.findOne({ phone, _id: { $ne: userId } });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: '该手机号已被其他用户绑定'
      });
    }

    // 更新用户手机号
    const userCheck = await checkUserExists(userId);
    if (!userCheck.exists) {
      return res.status(userCheck.error.statusCode).json(userCheck.error);
    }
    const user = userCheck.user;

    // 使用updateProfileWithHistory确保30天更新限制
    const updateCheck = user.canUpdateProfile();
    if (!updateCheck.canUpdate) {
      return res.status(403).json({
        success: false,
        message: updateCheck.message || '手机号绑定失败：30天内已修改过手机号，请稍后再试'
      });
    }
    
    // 更新手机号
    user.updateProfileWithHistory({ phone });
    await user.save();

    // 返回更新后的用户信息
    const updatedUser = await User.findById(userId);
    const normalizedUser = normalizeUser(updatedUser);

    res.json({
      success: true,
      message: '手机号绑定成功',
      data: {
        user: normalizedUser
      }
    });
  } catch (error) {
    logger.error('Bind phone error:', error);
    res.status(500).json({
      success: false,
      message: '绑定手机号失败'
    });
  }
};

// 验证当前手机号（修改手机号第一步）
const verifyCurrentPhone = async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const { code } = req.body;

    if (!code) {
      return res.status(400).json({
        success: false,
        message: '验证码不能为空'
      });
    }

    const userCheck = await checkUserExists(userId);
    if (!userCheck.exists) {
      return res.status(userCheck.error.statusCode).json(userCheck.error);
    }
    const user = userCheck.user;

    if (!user.phone) {
      return res.status(400).json({
        success: false,
        message: '当前未绑定手机号，无法修改'
      });
    }

    // 验证当前手机号的验证码
    const smsService = require('../../services/smsService');
    const verifyResult = await smsService.verifyCode(user.phone, code);
    if (!verifyResult.valid) {
      return res.status(400).json({
        success: false,
        message: verifyResult.message || '验证码错误或已过期',
        code: 'INVALID_CODE'
      });
    }

    // 验证成功，返回成功响应（验证状态可以存储在Redis中，用于后续的updatePhone接口）
    const { getRedisClientSync, isRedisConnected } = require('../../config/redis');
    if (isRedisConnected()) {
      const client = getRedisClientSync();
      // 存储验证令牌，有效期5分钟
      const verifyToken = crypto.randomBytes(16).toString('hex');
      await client.setEx(`phone_verify:${userId}`, 300, verifyToken);
    }

    res.json({
      success: true,
      message: '当前手机号验证成功'
    });
  } catch (error) {
    logger.error('Verify current phone error:', error);
    res.status(500).json({
      success: false,
      message: '验证当前手机号失败'
    });
  }
};

// 更新手机号（修改手机号第二步）
const updatePhone = async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    // 使用 let 声明，确保可以重新赋值
    let newPhone = req.body.newPhone;
    let code = req.body.code;

    if (!newPhone || !code) {
      return res.status(400).json({
        success: false,
        message: '新手机号和验证码不能为空'
      });
    }

    // 验证手机号格式：确保是11位数字，去除+86等前缀
    // 去除可能的+86、0086、86等前缀和空格
    let cleanNewPhone = newPhone.replace(/^(\+86|0086|86|\s+)/, '').replace(/\s+/g, '');
    
    // 验证是否为11位数字（1开头，第二位3-9）
    if (!/^1[3-9]\d{9}$/.test(cleanNewPhone)) {
      return res.status(400).json({
        success: false,
        message: '请输入有效的11位手机号码（不含+86等前缀）'
      });
    }
    
    // 使用清理后的手机号（重新赋值，确保使用 let 声明）
    newPhone = cleanNewPhone;

    const userCheck = await checkUserExists(userId);
    if (!userCheck.exists) {
      return res.status(userCheck.error.statusCode).json(userCheck.error);
    }
    const user = userCheck.user;

    // 如果用户已绑定手机号，检查新手机号是否与当前手机号相同
    if (user.phone && user.phone === newPhone) {
      return res.status(400).json({
        success: false,
        message: '新手机号不能与当前手机号相同'
      });
    }

    // 如果用户没有绑定手机号，可以直接绑定新手机号（跳过当前手机号验证）
    // 如果用户已绑定手机号，需要先验证当前手机号
    if (user.phone) {
      // 检查是否已验证当前手机号（可选，如果Redis可用）
      const { getRedisClientSync, isRedisConnected } = require('../../config/redis');
      if (isRedisConnected()) {
        const client = getRedisClientSync();
        const verifyToken = await client.get(`phone_verify:${userId}`);
        if (!verifyToken) {
          return res.status(403).json({
            success: false,
            message: '请先验证当前手机号'
          });
        }
        // 验证后删除令牌（一次性使用）
        await client.del(`phone_verify:${userId}`);
      }
    }

    // 验证新手机号的验证码
    const smsService = require('../../services/smsService');
    const verifyResult = await smsService.verifyCode(newPhone, code);
    if (!verifyResult.valid) {
      return res.status(400).json({
        success: false,
        message: verifyResult.message || '验证码错误或已过期',
        code: 'INVALID_CODE'
      });
    }

    // 检查新手机号是否已被其他用户使用
    const existingUser = await User.findOne({ phone: newPhone, _id: { $ne: userId } });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: '该手机号已被其他用户绑定'
      });
    }

    // 检查是否可以更新（30天限制）
    const updateCheck = user.canUpdateProfile();
    if (!updateCheck.canUpdate) {
      return res.status(403).json({
        success: false,
        message: updateCheck.message || '30天内已修改过手机号，请稍后再试'
      });
    }
    
    // 更新手机号
    user.updateProfileWithHistory({ phone: newPhone });
    await user.save();

    // 返回更新后的用户信息
    const updatedUser = await User.findById(userId);
    const normalizedUser = normalizeUser(updatedUser);

    res.json({
      success: true,
      message: '手机号修改成功',
      data: {
        user: normalizedUser
      }
    });
  } catch (error) {
    logger.error('Update phone error:', error);
    res.status(500).json({
      success: false,
      message: '修改手机号失败'
    });
  }
};

module.exports = {
  bindPhone,
  verifyCurrentPhone,
  updatePhone
};

