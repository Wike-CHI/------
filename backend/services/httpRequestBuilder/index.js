/**
 * HTTP请求构建器服务 - 主入口
 * 保持向后兼容，导出 HttpRequestBuilder 实例
 */

// 导入所有模块
const paramPreprocessor = require('./paramPreprocessor');
const placeholderReplacer = require('./placeholderReplacer');
const objectUtils = require('./objectUtils');
const objectPathUtils = require('./objectPathUtils');
const responseNormalizer = require('./responseNormalizer');
const geminiConverter = require('./geminiConverter');

// 导入主构建器（暂时使用原文件，后续会重构）
// 为了保持向后兼容，我们暂时保留原文件，但将依赖注入到类中
const originalBuilder = require('../httpRequestBuilder');

// 创建一个包装类，将模块方法注入到原有类中
class HttpRequestBuilder {
  constructor() {
    // 将模块方法作为实例方法
    this.preprocessParams = paramPreprocessor.preprocessParams.bind(this);
    this.validateParam = paramPreprocessor.validateParam.bind(this);
    this.convertToType = paramPreprocessor.convertToType.bind(this);
    this.transformParam = paramPreprocessor.transformParam.bind(this);
    
    this.replacePlaceholders = placeholderReplacer.replacePlaceholders.bind(this);
    
    this.deepClone = objectUtils.deepClone.bind(this);
    this.cleanUnusedPlaceholders = objectUtils.cleanUnusedPlaceholders.bind(this);
    
    this.parsePath = objectPathUtils.parsePath.bind(this);
    this.getNestedValue = objectPathUtils.getNestedValue.bind(this);
    this.setNestedValue = objectPathUtils.setNestedValue.bind(this);
    
    this.normalizeResponse = responseNormalizer.normalizeResponse.bind(this);
    
    this.convertContentToGeminiParts = geminiConverter.convertContentToGeminiParts.bind(this);
    this.isGeminiApiFormat = geminiConverter.isGeminiApiFormat.bind(this);
    this.setContentInObject = geminiConverter.setContentInObject.bind(this);
    
    // 保留原 buildRequest 方法（暂时使用原文件的方法）
    // 注意：原文件的 buildRequest 方法中使用 this.xxx，这些方法现在已经从模块注入
    // 但是原文件中还有一些私有方法（如 _replaceSpecialPlaceholders）也需要处理
    // 为了简化，我们先使用原文件，然后在下一步重构
    this.buildRequest = originalBuilder.buildRequest.bind(this);
  }
}

module.exports = new HttpRequestBuilder();

