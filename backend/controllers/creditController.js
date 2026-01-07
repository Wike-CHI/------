/**
 * 积分控制器 - 向后兼容层
 * 
 * 注意：此文件已重构为模块化结构，所有功能已拆分到 credit/ 目录下的各个模块
 * 此文件仅作为向后兼容的入口，重新导出所有函数
 * 
 * 模块结构：
 * - credit/helpers.js - 共享辅助函数（验证、检查、权限等）
 * - credit/creditQuery.js - 积分记录查询模块
 * - credit/creditStats.js - 积分统计模块
 * - credit/creditBalance.js - 积分余额和流水模块
 * - credit/creditAdjust.js - 积分调整模块
 * - credit/creditDetails.js - 积分详情模块
 * - credit/rewardCredit.js - 奖励积分管理模块
 * - credit/subscriptionCredit.js - 订阅积分管理模块
 * - credit/frozenCredit.js - 冻结积分管理模块
 * - credit/index.js - 统一导出入口
 */

// 从新的模块结构重新导出所有函数
module.exports = require('./credit');
