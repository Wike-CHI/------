/**
 * AI模型控制器 - 向后兼容层
 * 
 * 注意：此文件已重构为模块化结构，所有功能已拆分到 aiModel/ 目录下的各个模块
 * 此文件仅作为向后兼容的入口，重新导出所有函数
 * 
 * 模块结构：
 * - aiModel/helpers.js - 共享辅助函数（API密钥处理、缓存管理、参数清理等）
 * - aiModel/modelCRUD.js - 模型CRUD操作模块
 * - aiModel/modelBinding.js - 模型绑定管理模块
 * - aiModel/modelMetadata.js - 元数据和统计模块
 * - aiModel/index.js - 统一导出入口
 */

// 从新的模块结构重新导出所有函数
module.exports = require('./aiModel');
