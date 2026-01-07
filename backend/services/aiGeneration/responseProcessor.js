/**
 * 响应处理模块
 * 从API响应中提取图片数据
 */

const logger = require('../../utils/logger');
const { safeStringify } = require('../../utils/safeHelpers');
const { AppError, ERROR_CODES } = require('../../utils/errorHandler');
const httpRequestBuilder = require('../httpRequestBuilder');
const { isProduction, isDebugMode } = require('./constants');

/**
 * 从 rawItem 中提取图片（Gemini原生API格式）
 * @param {Object} rawItem - raw响应项
 * @returns {Array<string>} 图片URL数组
 */
const extractImagesFromGeminiRawItem = (rawItem) => {
  if (!rawItem?.candidates || !Array.isArray(rawItem.candidates)) {
    return [];
  }
  
  const images = [];
  for (const candidate of rawItem.candidates) {
    if (candidate?.content?.parts && Array.isArray(candidate.content.parts)) {
      for (const part of candidate.content.parts) {
        if (part.inlineData?.data) {
          const mimeType = part.inlineData.mimeType || 'image/png';
          images.push(`data:${mimeType};base64,${part.inlineData.data}`);
        } else if (part.inline_data?.data) {
          const mimeType = part.inline_data.mime_type || part.inline_data.mimeType || 'image/png';
          images.push(`data:${mimeType};base64,${part.inline_data.data}`);
        }
      }
    }
  }
  return images;
};

/**
 * 处理提取到的图片值，转换为图片URL数组
 * @param {*} value - 图片值（可能是字符串、数组、对象等）
 * @returns {Array<string>} 图片URL数组
 */
const processImageValue = (value) => {
  if (value === null || value === undefined) {
    return [];
  }
  
  if (Array.isArray(value)) {
    return value
      .filter(img => img !== null && img !== undefined)
      .map(img => {
        if (typeof img === 'string') {
          return img;
        } else if (typeof img === 'object') {
          return img.url || img.image_url || img.image_url?.url || img.data || img.b64_json || img.image || JSON.stringify(img);
        }
        return String(img);
      })
      .filter(url => url && url.trim().length > 0);
  } else if (typeof value === 'string') {
    return [value];
  } else if (typeof value === 'object') {
    const url = value.url || value.image_url || value.image_url?.url || value.data || value.b64_json || value.image;
    return url ? [url] : [];
  }
  return [];
};

/**
 * 尝试从指定路径提取图片
 * @param {Object} obj - 目标对象
 * @param {string} path - 提取路径
 * @param {string} sourceName - 源名称（用于日志）
 * @returns {*} 提取到的值
 */
const tryExtractFromPath = (obj, path, sourceName) => {
  if (!obj || !path) return null;
  
  let value = httpRequestBuilder.getNestedValue(obj, path);
  if (value !== undefined && value !== null) {
    return value;
  }
  
  // 如果路径以 'data.' 开头，且从 data 对象提取，尝试去掉 'data.' 前缀
  if (sourceName === 'data' && path.startsWith('data.')) {
    const pathWithoutData = path.substring(5);
    value = httpRequestBuilder.getNestedValue(obj, pathWithoutData);
    if (value !== undefined && value !== null) {
      return value;
    }
  }
  
  return null;
};

/**
 * 从Gemini choices格式中提取图片
 * @param {Object} message - message对象
 * @returns {Array<string>} 图片URL数组
 */
const extractFromGeminiChoices = (message) => {
  const images = [];
  
  // 从 multi_mod_content 获取
  if (message.multi_mod_content && Array.isArray(message.multi_mod_content)) {
    message.multi_mod_content.forEach((part) => {
      if (part.inline_data?.data) {
        images.push(`data:image/png;base64,${part.inline_data.data}`);
      } else if (part.image_url?.url) {
        images.push(part.image_url.url);
      }
    });
  }
  
  // 从 images 数组获取
  if (images.length === 0 && message.images && Array.isArray(message.images)) {
    message.images.forEach((img) => {
      if (img.image_url?.url) {
        images.push(img.image_url.url);
      }
    });
  }
  
  // 从 content 获取（base64 图片）
  if (images.length === 0 && message.content && typeof message.content === 'string' && message.content.startsWith('data:image')) {
    images.push(message.content);
  }
  
  return images;
};

/**
 * 从API响应中提取图片
 * @param {Object} responseToProcess - 待处理的响应
 * @param {Object} responseMapping - 响应映射配置
 * @returns {Array<string>} 提取到的图片URL数组
 */
const extractImagesFromResponse = (responseToProcess, responseMapping) => {
  let resultImages = [];
  
  if (!isProduction || isDebugMode) {
    logger.log('🔍 [响应处理] 开始提取图片数据，响应结构:');
    logger.log('   responseToProcess.data:', safeStringify(responseToProcess.data, 500));
    logger.log('   responseToProcess.raw:', safeStringify(responseToProcess.raw, 1000));
    logger.log('   responseMapping:', safeStringify(responseMapping, 200));
  }
  
  // 方案0：Gemini 原生 API 格式
  if (resultImages.length === 0 && responseToProcess.raw) {
    if (Array.isArray(responseToProcess.raw)) {
      for (const rawItem of responseToProcess.raw) {
        const images = extractImagesFromGeminiRawItem(rawItem);
        resultImages.push(...images);
      }
    } else if (typeof responseToProcess.raw === 'object') {
      const images = extractImagesFromGeminiRawItem(responseToProcess.raw);
      resultImages.push(...images);
    }
  }
  
  // 方案1：优先使用配置的响应映射路径
  if (responseMapping?.image_path) {
    const extractLocations = [
      { obj: responseToProcess.raw, name: 'raw' },
      { obj: responseToProcess.raw?.data, name: 'raw.data' },
      { obj: responseToProcess.data, name: 'data' }
    ];
    
    let extractedValue = null;
    let extractedFrom = null;
    
    for (const location of extractLocations) {
      if (!location.obj) continue;
      extractedValue = tryExtractFromPath(location.obj, responseMapping.image_path, location.name);
      if (extractedValue !== undefined && extractedValue !== null) {
        extractedFrom = location.name;
        break;
      }
    }
    
    if (extractedValue !== undefined && extractedValue !== null) {
      const extractedImages = processImageValue(extractedValue);
      if (extractedImages.length > 0) {
        resultImages = extractedImages;
        if (!isProduction || isDebugMode) {
          logger.log(`✅ [方案1-配置路径] 从配置路径 ${responseMapping.image_path} (${extractedFrom}) 提取到 ${resultImages.length} 张图片`);
        }
      }
    }
  }
  
  // 方案1b：尝试通用路径
  if (resultImages.length === 0) {
    const commonPaths = ['images[0].url', 'images[0].image_url', 'images[0].image_url.url'];
    const commonLocations = [
      { obj: responseToProcess.raw, name: 'raw' },
      { obj: responseToProcess.raw?.data, name: 'raw.data' },
      { obj: responseToProcess.data, name: 'data' },
      { obj: responseToProcess.raw?.output, name: 'raw.output' },
      { obj: responseToProcess.raw?.result, name: 'raw.result' }
    ];
    
    for (const location of commonLocations) {
      if (!location.obj) continue;
      for (const path of commonPaths) {
        const value = httpRequestBuilder.getNestedValue(location.obj, path);
        if (value !== undefined && value !== null) {
          resultImages = processImageValue(value);
          if (resultImages.length > 0) {
            if (!isProduction || isDebugMode) {
              logger.log(`✅ [方案1b-通用路径] 从 ${path} (${location.name}) 提取到 ${resultImages.length} 张图片`);
            }
            break;
          }
        }
      }
      if (resultImages.length > 0) break;
    }
  }
  
  // 方案1c：直接访问 data.images
  if (resultImages.length === 0 && responseToProcess.data?.images) {
    resultImages = processImageValue(responseToProcess.data.images);
    if (resultImages.length > 0 && (!isProduction || isDebugMode)) {
      logger.log(`✅ [方案1c-直接访问] 从 responseToProcess.data.images 提取到 ${resultImages.length} 张图片`);
    }
  }
  
  // 方案2：从 raw.choices 中提取
  if (resultImages.length === 0 && responseToProcess.raw?.choices?.[0]?.message) {
    const message = responseToProcess.raw.choices[0].message;
    resultImages = extractFromGeminiChoices(message);
  }
  
  // 方案2b：从 raw.raw（双重包装）中提取
  if (resultImages.length === 0 && responseToProcess.raw?.raw?.choices?.[0]?.message) {
    const message = responseToProcess.raw.raw.choices[0].message;
    resultImages = extractFromGeminiChoices(message);
  }
  
  // 方案3：从 raw.data.choices 中提取
  if (resultImages.length === 0 && responseToProcess.raw?.data?.choices?.[0]?.message) {
    const message = responseToProcess.raw.data.choices[0].message;
    resultImages = extractFromGeminiChoices(message);
  }
  
  // 方案4：从 raw.data.images 提取
  if (resultImages.length === 0 && responseToProcess.raw?.data?.images) {
    resultImages = Array.isArray(responseToProcess.raw.data.images) 
      ? responseToProcess.raw.data.images 
      : [responseToProcess.raw.data.images];
  }
  
  // 方案4b：处理OpenAI兼容格式 - raw.data 是数组
  if (resultImages.length === 0 && responseToProcess.raw?.data && Array.isArray(responseToProcess.raw.data)) {
    responseToProcess.raw.data.forEach((item) => {
      if (item?.url) {
        resultImages.push(item.url);
      } else if (item?.b64_json) {
        resultImages.push(`data:image/png;base64,${item.b64_json}`);
      } else if (item?.image) {
        resultImages.push(`data:image/png;base64,${item.image}`);
      }
    });
  }
  
  // 方案5：DashScope 异步任务完成后的响应格式
  if (resultImages.length === 0 && responseToProcess.raw?.output?.results) {
    const results = responseToProcess.raw.output.results;
    if (Array.isArray(results)) {
      results.forEach((result) => {
        if (result.url) {
          resultImages.push(result.url);
        } else if (result.data) {
          const mimeType = result.mime_type || 'image/png';
          resultImages.push(`data:${mimeType};base64,${result.data}`);
        }
      });
    }
  }
  
  // 验证是否提取到图片
  if (resultImages.length === 0) {
    logger.error('❌ [图片提取失败] 未找到图片数据，完整响应结构:');
    logger.error('   responseToProcess.data:', safeStringify(responseToProcess.data, 1000));
    logger.error('   responseToProcess.raw:', safeStringify(responseToProcess.raw, 2000));
    if (responseToProcess.raw?.choices?.[0]?.message) {
      const msg = responseToProcess.raw.choices[0].message;
      logger.error('   choices[0].message 完整结构:', safeStringify(msg, 3000));
    }
    logger.error('   responseMapping:', safeStringify(responseMapping, 500));
    
    throw new AppError(
      'API响应中未找到图片数据，生成失败，未扣除积分。请检查响应映射配置或API返回格式',
      400,
      ERROR_CODES.EXTERNAL_API_ERROR,
      {
        creditsCharged: false,
        responseData: {
          data: safeStringify(responseToProcess.data, 500),
          raw: safeStringify(responseToProcess.raw, 1000),
          responseMapping: safeStringify(responseMapping, 200)
        }
      }
    );
  }
  
  return resultImages;
};

module.exports = {
  extractImagesFromResponse
};

