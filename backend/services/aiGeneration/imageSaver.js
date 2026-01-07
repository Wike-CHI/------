/**
 * 图片保存模块
 * 处理从API响应中提取的图片的保存逻辑
 */

const https = require('https');
const http = require('http');
const urlModule = require('url');
const logger = require('../../utils/logger');
const { 
  saveImageToDisk, 
  saveBase64ImageWithRetry, 
  isBase64ImageUrl, 
  validateImageFileHeader 
} = require('./imageProcessor');
const { isProduction, isDebugMode } = require('./constants');

/**
 * 保存单张图片到磁盘
 * @param {string} imageUrl - 图片URL（可能是base64、http URL或相对路径）
 * @param {string} toolKey - 工具标识
 * @returns {Promise<Object>} 保存结果 {file_path, file_name, public_url, mime_type}
 */
const saveSingleImage = async (imageUrl, toolKey) => {
  // Base64 图片
  if (isBase64ImageUrl(imageUrl)) {
    const saved = await saveBase64ImageWithRetry(imageUrl, toolKey, 2);
    if (!isProduction || isDebugMode) {
      logger.log(`✅ [图片保存成功] Base64图片已保存: ${saved.publicUrl}`);
    }
    return {
      file_path: saved.filePath,
      file_name: saved.fileName,
      public_url: saved.publicUrl,
      url: saved.publicUrl,
      mime_type: saved.mime_type
    };
  }
  
  // 兼容旧格式（data:image开头但格式不标准）
  if (imageUrl.startsWith('data:image')) {
    logger.warn(`⚠️ [图片格式警告] 检测到非标准Base64格式，尝试兼容处理: ${imageUrl.substring(0, 50)}...`);
    try {
      const saved = await saveBase64ImageWithRetry(imageUrl, toolKey, 2);
      if (!isProduction || isDebugMode) {
        logger.log(`✅ [图片保存成功] 兼容格式Base64图片已保存: ${saved.publicUrl}`);
      }
      return {
        file_path: saved.filePath,
        file_name: saved.fileName,
        public_url: saved.publicUrl,
        url: saved.publicUrl,
        mime_type: saved.mime_type
      };
    } catch (compatError) {
      throw new Error(`Base64图片保存失败（兼容处理失败）: ${compatError.message}`);
    }
  }
  
  // 外部URL（http/https），下载并保存
  if (imageUrl.startsWith('http://') || imageUrl.startsWith('https://')) {
    try {
      const parsedUrl = urlModule.parse(imageUrl);
      const client = parsedUrl.protocol === 'https:' ? https : http;
      
      const imageBuffer = await new Promise((resolve, reject) => {
        const req = client.get(imageUrl, (res) => {
          if (res.statusCode !== 200) {
            reject(new Error(`下载图片失败: HTTP ${res.statusCode}`));
            return;
          }
          
          const chunks = [];
          res.on('data', (chunk) => chunks.push(chunk));
          res.on('end', () => resolve(Buffer.concat(chunks)));
        });
        
        req.on('error', reject);
        req.setTimeout(10000, () => {
          req.destroy();
          reject(new Error('下载图片超时'));
        });
      });
      
      const headerValidation = validateImageFileHeader(imageBuffer);
      if (!headerValidation.valid) {
        throw new Error(`下载的图片文件头验证失败: ${headerValidation.error || '无法识别的图片格式'}`);
      }
      
      const formatToMime = {
        'png': 'image/png',
        'jpeg': 'image/jpeg',
        'gif': 'image/gif',
        'webp': 'image/webp',
        'bmp': 'image/bmp',
        'tiff': 'image/tiff',
        'ico': 'image/x-icon'
      };
      const detectedFormat = headerValidation.format;
      const mimeType = formatToMime[detectedFormat] || 'image/png';
      
      const base64Data = imageBuffer.toString('base64');
      const saved = await saveImageToDisk(base64Data, mimeType, toolKey);
      
      if (!isProduction || isDebugMode) {
        logger.log(`✅ [图片下载] 外部图片已下载并保存到本地: ${imageUrl} -> ${saved.publicUrl}`);
      }
      
      return {
        file_path: saved.filePath,
        file_name: saved.fileName,
        public_url: saved.publicUrl,
        url: saved.publicUrl,
        mime_type: saved.mime_type
      };
    } catch (downloadError) {
      logger.warn(`⚠️ [图片下载] 下载外部图片失败，使用原始URL: ${imageUrl} - ${downloadError.message}`);
      // 下载失败，保存原始URL（向后兼容）
      return {
        public_url: imageUrl,
        url: imageUrl,
        mime_type: 'image/png'
      };
    }
  }
  
  // 相对路径（已保存到本地）
  if (imageUrl.startsWith('/')) {
    const urlExt = imageUrl.split('.').pop()?.toLowerCase() || 'png';
    let mimeType = 'image/png';
    if (urlExt === 'jpg' || urlExt === 'jpeg') {
      mimeType = 'image/jpeg';
    } else if (urlExt === 'png') {
      mimeType = 'image/png';
    } else if (urlExt === 'gif') {
      mimeType = 'image/gif';
    } else if (urlExt === 'webp') {
      mimeType = 'image/webp';
    }
    
    return {
      public_url: imageUrl,
      url: imageUrl,
      mime_type: mimeType
    };
  }
  
  // 其他情况，根据扩展名确定MIME类型
  let mimeType = 'image/png';
  if (imageUrl.includes('.')) {
    const ext = imageUrl.split('.').pop()?.toLowerCase();
    if (ext === 'jpg' || ext === 'jpeg') mimeType = 'image/jpeg';
    else if (ext === 'png') mimeType = 'image/png';
    else if (ext === 'gif') mimeType = 'image/gif';
    else if (ext === 'webp') mimeType = 'image/webp';
  }
  
  return {
    url: imageUrl,
    public_url: imageUrl,
    mime_type: mimeType
  };
};

/**
 * 批量保存图片到磁盘
 * @param {Array<string>} imageUrls - 图片URL数组
 * @param {string} toolKey - 工具标识
 * @returns {Promise<Array<Object>>} 保存结果数组
 */
const saveImages = async (imageUrls, toolKey) => {
  const savedImages = [];
  
  for (let i = 0; i < imageUrls.length; i++) {
    const imageUrl = imageUrls[i];
    try {
      const saved = await saveSingleImage(imageUrl, toolKey);
      savedImages.push(saved);
    } catch (error) {
      // base64图片必须保存到磁盘，不能直接返回base64字符串
      if (isBase64ImageUrl(imageUrl) || imageUrl.startsWith('data:image')) {
        logger.error(`❌ [图片保存失败] Base64图片保存失败: ${error.message}`);
        throw new Error(`Base64图片保存失败: ${error.message}`);
      } else {
        // 非base64图片保存失败，保存URL（向后兼容）
        logger.warn(`⚠️ [图片保存失败] 图片保存失败，使用原始URL: ${imageUrl} - ${error.message}`);
        let mimeType = 'image/png';
        if (imageUrl.includes('.')) {
          const ext = imageUrl.split('.').pop()?.toLowerCase();
          if (ext === 'jpg' || ext === 'jpeg') mimeType = 'image/jpeg';
          else if (ext === 'png') mimeType = 'image/png';
          else if (ext === 'gif') mimeType = 'image/gif';
          else if (ext === 'webp') mimeType = 'image/webp';
        }
        savedImages.push({
          url: imageUrl,
          public_url: imageUrl,
          mime_type: mimeType
        });
      }
    }
  }
  
  return savedImages;
};

module.exports = {
  saveSingleImage,
  saveImages
};

