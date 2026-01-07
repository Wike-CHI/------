/**
 * 结果格式化模块
 * 格式化生成结果，准备返回给前端
 */

const logger = require('../../utils/logger');
const { saveBase64ImageWithRetry, isBase64ImageUrl } = require('./imageProcessor');
const { isProduction, isDebugMode } = require('./constants');

/**
 * 格式化图片结果
 * @param {Array<string>} resultImages - 原始图片URL数组
 * @param {Array<Object>} savedImages - 已保存的图片信息数组
 * @param {string} toolKey - 工具标识
 * @returns {Promise<Array<Object>>} 格式化后的图片数组
 */
const formatImageResults = async (resultImages, savedImages, toolKey) => {
  const formattedImages = [];
  
  for (let index = 0; index < resultImages.length; index++) {
    const url = resultImages[index];
    const savedImage = savedImages[index];
    
    // 如果图片已保存到本地，优先使用本地路径
    if (savedImage?.public_url) {
      formattedImages.push({
        url: savedImage.public_url,
        public_url: savedImage.public_url,
        data_url: savedImage.public_url,
        index: index,
        file_path: savedImage.file_path,
        file_name: savedImage.file_name
      });
      continue;
    }
    
    // 如果没有保存到本地，检查URL类型
    if (!url) {
      formattedImages.push({
        url: '',
        public_url: '',
        data_url: '',
        index: index,
        file_path: null,
        file_name: null
      });
      continue;
    }
    
    // 如果是base64数据，必须保存到磁盘
    if (isBase64ImageUrl(url) || url.startsWith('data:image')) {
      logger.warn(`⚠️ [图片处理] 发现未保存的base64图片，尝试保存到磁盘: index=${index}`);
      try {
        const saved = await saveBase64ImageWithRetry(url, toolKey, 2);
        logger.log(`✅ [图片保存] Base64图片已保存到磁盘: ${saved.publicUrl}`);
        
        formattedImages.push({
          url: saved.publicUrl,
          public_url: saved.publicUrl,
          data_url: saved.publicUrl,
          index: index,
          file_path: saved.filePath,
          file_name: saved.fileName
        });
        continue;
      } catch (saveError) {
        const originalError = saveError instanceof Error ? saveError : new Error(String(saveError));
        logger.error(`❌ [图片保存失败] Base64图片保存失败:`, {
          message: originalError.message,
          stack: originalError.stack,
          code: originalError.code,
          name: originalError.name
        });
        const enhancedError = new Error(`Base64图片必须保存到磁盘，但保存失败: ${originalError.message}`);
        enhancedError.originalError = originalError;
        enhancedError.code = originalError.code;
        throw enhancedError;
      }
    }
    
    // 外部URL（http/https）
    if (url.startsWith('http://') || url.startsWith('https://')) {
      formattedImages.push({
        url: url,
        public_url: url,
        data_url: url,
        index: index,
        file_path: null,
        file_name: null
      });
      continue;
    }
    
    // 相对路径
    if (url.startsWith('/')) {
      formattedImages.push({
        url: url,
        public_url: url,
        data_url: url,
        index: index,
        file_path: null,
        file_name: null
      });
      continue;
    }
    
    // 其他情况
    formattedImages.push({
      url: `/${url}`,
      public_url: `/${url}`,
      data_url: `/${url}`,
      index: index,
      file_path: null,
      file_name: url
    });
  }
  
  return formattedImages;
};

module.exports = {
  formatImageResults
};

