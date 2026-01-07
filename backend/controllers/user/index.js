/**
 * 用户控制器统一导出入口
 * 从各个功能模块统一导出所有函数，保持向后兼容
 */

// 用户CRUD模块
const { getUsers, getUserById, updateUser, deleteUser, batchUpdateUsers } = require('./userCRUD');

// 用户查询和统计模块
const { 
  getUserCreditRecords, 
  getUserGenerations, 
  getUserStats, 
  getUserSubscription,
  getUserOrders,
  getUserWorks
} = require('./userQuery');

// 积分管理模块
const { adjustUserCredits } = require('./userCredit');

// 用户资料管理模块
const { uploadAvatar, checkProfileUpdatePermission } = require('./userProfile');

// 手机号管理模块
const { bindPhone, verifyCurrentPhone, updatePhone } = require('./userPhone');

// 统一导出（保持与原文件相同的导出结构）
module.exports = {
  // CRUD操作
  getUsers,
  getUserById,
  updateUser,
  deleteUser,
  batchUpdateUsers,
  
  // 查询和统计
  getUserCreditRecords,
  getUserGenerations,
  getUserStats,
  getUserSubscription,
  getUserOrders,
  getUserWorks,
  
  // 积分管理
  adjustUserCredits,
  
  // 资料管理
  uploadAvatar,
  checkProfileUpdatePermission,
  
  // 手机号管理
  bindPhone,
  verifyCurrentPhone,
  updatePhone
};

