/**
 * AI生成服务统一导出入口
 * 从各个功能模块统一导出所有函数，保持向后兼容
 */

// 核心生成模块
const { generateAIImage, generateWithTool, buildUserAssetDocuments } = require('./generationCore');

// 查询统计模块
const { 
  getPaginatedHistory, 
  getGenerationStats, 
  getHistoryRecord, 
  getToolUsageStats, 
  getUserCreditStats, 
  getUserPersonalStats 
} = require('./queryService');

// 统一导出（保持与原文件相同的导出结构）
module.exports = {
  // 核心生成函数
  generateWithTool,
  
  // 查询和统计函数
  getPaginatedHistory,
  getGenerationStats,
  getHistoryRecord,
  getToolUsageStats,
  getUserCreditStats,
  getUserPersonalStats,
  
  // 内部函数（供其他模块使用）
  generateAIImage,
  buildUserAssetDocuments
};

