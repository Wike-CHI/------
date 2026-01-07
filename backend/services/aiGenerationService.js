/**
 * AI生成服务 - 向后兼容层
 * 
 * 注意：此文件已重构为模块化结构，所有功能已拆分到 aiGeneration/ 目录下的各个模块
 * 此文件仅作为向后兼容的入口，重新导出所有函数
 * 
 * 模块结构：
 * - aiGeneration/constants.js - 常量配置
 * - aiGeneration/imageProcessor.js - 图片处理模块
 * - aiGeneration/toolConfigService.js - 工具配置模块
 * - aiGeneration/creditCalculator.js - 积分计算模块
 * - aiGeneration/dashscopeService.js - DashScope异步任务模块
 * - aiGeneration/paramConverter.js - 参数转换模块
 * - aiGeneration/queryService.js - 查询统计模块
 * - aiGeneration/generationCore.js - 核心生成模块
 * - aiGeneration/index.js - 统一导出入口
 */

// 从新的模块结构重新导出所有函数
module.exports = require('./aiGeneration');
