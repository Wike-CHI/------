/**
 * 用户资料管理模块
 */

const User = require('../../models/User');
const path = require('path');
const fs = require('fs').promises;
const logger = require('../../utils/logger');
const { checkUserPermission, checkUserExists } = require('./helpers');

// 上传用户头像
const uploadAvatar = async (req, res) => {
  try {
    const { id } = req.params;
    
    // 检查权限：用户只能上传自己的头像，管理员可以上传任何用户的头像
    const permissionCheck = checkUserPermission(req, id);
    if (!permissionCheck.allowed) {
      return res.status(permissionCheck.error.statusCode).json({
        success: false,
        message: '无权修改此用户头像'
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: '请选择要上传的头像文件'
      });
    }

    const userCheck = await checkUserExists(id);
    if (!userCheck.exists) {
      return res.status(userCheck.error.statusCode).json(userCheck.error);
    }
    const user = userCheck.user;

    // 生成文件名
    const fileExtension = path.extname(req.file.originalname);
    const fileName = `avatar_${id}_${Date.now()}${fileExtension}`;
    const uploadDir = path.join(__dirname, '../../uploads/avatars');
    const filePath = path.join(uploadDir, fileName);

    // 确保上传目录存在
    try {
      await fs.access(uploadDir);
    } catch (error) {
      await fs.mkdir(uploadDir, { recursive: true });
    }

    // 保存文件
    await fs.writeFile(filePath, req.file.buffer);

    // 生成访问URL
    const avatarUrl = `/uploads/avatars/${fileName}`;

    // 删除旧头像文件（如果存在）
    if (user.avatar && user.avatar.startsWith('/uploads/avatars/')) {
      const oldFilePath = path.join(__dirname, '../../', user.avatar);
      try {
        await fs.unlink(oldFilePath);
      } catch (error) {
        logger.warn('删除旧头像文件失败:', error.message);
      }
    }

    // 更新用户头像URL
    user.avatar = avatarUrl;
    await user.save();

    res.json({
      success: true,
      message: '头像上传成功',
      data: {
        avatar_url: avatarUrl, // 保持响应字段名为 avatar_url (前端兼容)
        avatar: avatarUrl,      // 同时提供标准字段名
        user: user.toJSON()
      }
    });
  } catch (error) {
    logger.error('Upload avatar error:', error);
    res.status(500).json({
      success: false,
      message: '头像上传失败'
    });
  }
};

// 检查用户是否可以修改资料
const checkProfileUpdatePermission = async (req, res) => {
  try {
    const { id } = req.params;
    
    // 检查权限：用户只能检查自己的信息，管理员可以检查任何用户
    let targetUserId = id;

    if (req.userType !== 'admin') {
      const requesterId = req.user._id?.toString?.() || String(req.user._id);
      if (requesterId !== id) {
        return res.status(403).json({
          success: false,
          message: '无权查看此用户信息'
        });
      }

      if (!require('mongoose').Types.ObjectId.isValid(id)) {
        return res.status(400).json({
          success: false,
          message: '用户ID格式无效'
        });
      }

      targetUserId = requesterId;
    } else if (!require('mongoose').Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: '用户ID格式无效'
      });
    }

    const userCheck = await checkUserExists(targetUserId);
    if (!userCheck.exists) {
      return res.status(userCheck.error.statusCode).json(userCheck.error);
    }
    const user = userCheck.user;

    const canUpdateResult = user.canUpdateProfile();

    res.json({
      success: true,
      data: {
        canUpdate: canUpdateResult.canUpdate,
        message: canUpdateResult.message,
        remainingDays: canUpdateResult.remainingDays || 0,
        lastUpdated: user.profile_last_updated,
        nextUpdateAvailable: user.profile_last_updated ?
          new Date(user.profile_last_updated.getTime() + 30 * 24 * 60 * 60 * 1000) : null,
        updateHistory: user.profile_update_history.slice(-5) // 最近5次修改记录
      }
    });
  } catch (error) {
    logger.error('Check profile update permission error:', error);
    res.status(500).json({
      success: false,
      message: '检查修改权限失败'
    });
  }
};

module.exports = {
  uploadAvatar,
  checkProfileUpdatePermission
};

