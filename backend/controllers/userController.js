/**
 * 用户控制器 - 向后兼容层
 * 
 * 注意：此文件已重构为模块化结构，所有功能已拆分到 user/ 目录下的各个模块
 * 此文件仅作为向后兼容的入口，重新导出所有函数
 * 
 * 模块结构：
 * - user/helpers.js - 共享辅助函数（验证、检查、权限等）
 * - user/userCRUD.js - 用户CRUD操作模块
 * - user/userQuery.js - 用户查询和统计模块
 * - user/userCredit.js - 积分管理模块
 * - user/userProfile.js - 用户资料管理模块
 * - user/userPhone.js - 手机号管理模块
 * - user/index.js - 统一导出入口
 */

// 从新的模块结构重新导出所有函数
module.exports = require('./user');
