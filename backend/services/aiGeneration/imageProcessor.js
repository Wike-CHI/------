/**
 * 图片处理模块
 * 处理图片的验证、保存、Base64转换等功能
 */

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const logger = require('../../utils/logger');
const {
  GENERATED_DIR,
  UPLOADS_TEMP_DIR,
  MAX_IMAGE_SIZE_BYTES,
  MAX_BASE64_SIZE,
  RETRY_BASE_DELAY_MS,
  RETRY_MAX_DELAY_MS
} = require('./constants');

/**
 * 确保输出目录存在
 * @param {string} dirPath - 目录路径
 */
const ensureOutputDir = (dirPath) => {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
};

/**
 * 严格验证图片文件头（Magic Number）
 * @param {Buffer} buffer - 图片文件的 Buffer
 * @returns {{valid: boolean, format?: string, error?: string}} 验证结果
 */
const validateImageFileHeader = (buffer) => {
  if (!buffer || !Buffer.isBuffer(buffer)) {
    return { valid: false, error: 'Buffer 无效或不是 Buffer 类型' };
  }
  
  if (buffer.length < 12) {
    return { valid: false, error: '文件太小，无法验证文件头（至少需要12字节）' };
  }
  
  // PNG: 89 50 4E 47 0D 0A 1A 0A (8字节签名)
  if (buffer.length >= 8 && 
      buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47 &&
      buffer[4] === 0x0D && buffer[5] === 0x0A && buffer[6] === 0x1A && buffer[7] === 0x0A) {
    return { valid: true, format: 'png' };
  }
  
  // JPEG: FF D8 FF
  if (buffer.length >= 4 &&
      buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) {
    const jpegMarker = buffer[3];
    if ((jpegMarker >= 0xE0 && jpegMarker <= 0xEF) ||
        (jpegMarker >= 0xC0 && jpegMarker <= 0xC3) ||
        (jpegMarker >= 0xC4 && jpegMarker <= 0xC7) ||
        (jpegMarker >= 0xC8 && jpegMarker <= 0xCB) ||
        (jpegMarker >= 0xCC && jpegMarker <= 0xCF) ||
        jpegMarker === 0xDA || jpegMarker === 0xDB) {
      return { valid: true, format: 'jpeg' };
    }
  }
  
  // GIF: 47 49 46 38 39 61 (GIF89a) 或 47 49 46 38 37 61 (GIF87a)
  if (buffer.length >= 6 &&
      buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x38) {
    if ((buffer[4] === 0x39 && buffer[5] === 0x61) || (buffer[4] === 0x37 && buffer[5] === 0x61)) {
      return { valid: true, format: 'gif' };
    }
  }
  
  // WebP: 52 49 46 46 (RIFF) + 4字节 + 57 45 42 50 (WEBP)
  if (buffer.length >= 12 &&
      buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46 &&
      buffer[8] === 0x57 && buffer[9] === 0x45 && buffer[10] === 0x42 && buffer[11] === 0x50) {
    return { valid: true, format: 'webp' };
  }
  
  // BMP: 42 4D (BM)
  if (buffer.length >= 2 && buffer[0] === 0x42 && buffer[1] === 0x4D) {
    return { valid: true, format: 'bmp' };
  }
  
  // TIFF (Little Endian): 49 49 2A 00 (II*)
  if (buffer.length >= 4 &&
      buffer[0] === 0x49 && buffer[1] === 0x49 && buffer[2] === 0x2A && buffer[3] === 0x00) {
    return { valid: true, format: 'tiff' };
  }
  
  // TIFF (Big Endian): 4D 4D 00 2A (MM*)
  if (buffer.length >= 4 &&
      buffer[0] === 0x4D && buffer[1] === 0x4D && buffer[2] === 0x00 && buffer[3] === 0x2A) {
    return { valid: true, format: 'tiff' };
  }
  
  // ICO: 00 00 01 00
  if (buffer.length >= 4 &&
      buffer[0] === 0x00 && buffer[1] === 0x00 && buffer[2] === 0x01 && buffer[3] === 0x00) {
    return { valid: true, format: 'ico' };
  }
  
  return { 
    valid: false, 
    error: `无法识别的图片格式。文件头: ${Array.from(buffer.slice(0, 12)).map(b => '0x' + b.toString(16).padStart(2, '0')).join(' ')}` 
  };
};

/**
 * 从 Base64 字符串解码为 Buffer 并验证图片文件头
 * @param {string} base64Data - Base64 编码的图片数据
 * @returns {{valid: boolean, buffer?: Buffer, format?: string, error?: string}} 验证结果
 */
const decodeAndValidateImage = (base64Data) => {
  if (!base64Data || typeof base64Data !== 'string') {
    return { valid: false, error: 'Base64 数据为空或类型错误' };
  }
  
  if (base64Data.length > MAX_BASE64_SIZE) {
    const sizeMB = (base64Data.length / 1024 / 1024).toFixed(2);
    return { valid: false, error: `Base64 数据过大 (${sizeMB}MB)，超过限制 (${(MAX_BASE64_SIZE / 1024 / 1024).toFixed(2)}MB)` };
  }
  
  let buffer;
  try {
    buffer = Buffer.from(base64Data, 'base64');
  } catch (error) {
    return { valid: false, error: `Base64 解码失败: ${error.message}` };
  }
  
  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
    return { valid: false, error: 'Base64 解码后未得到有效的 Buffer' };
  }
  
  if (buffer.length > MAX_IMAGE_SIZE_BYTES) {
    const sizeMB = (buffer.length / 1024 / 1024).toFixed(2);
    return { valid: false, error: `图片文件过大 (${sizeMB}MB)，超过限制 (${(MAX_IMAGE_SIZE_BYTES / 1024 / 1024).toFixed(2)}MB)` };
  }
  
  const headerValidation = validateImageFileHeader(buffer);
  if (!headerValidation.valid) {
    return {
      valid: false,
      error: headerValidation.error || '无法识别的图片格式',
      buffer: buffer
    };
  }
  
  return {
    valid: true,
    buffer: buffer,
    format: headerValidation.format
  };
};

/**
 * 检测URL是否为Base64格式
 * @param {string} url - 待检测的URL
 * @returns {boolean} 是否为Base64格式
 */
const isBase64ImageUrl = (url) => {
  if (!url || typeof url !== 'string') return false;
  const base64ImageRegex = /^data:image\/[a-zA-Z0-9]+;base64,/;
  return base64ImageRegex.test(url);
};

/**
 * 清洗Base64字符串，移除冗余字符
 * @param {string} base64Data - 原始Base64字符串
 * @returns {string} 清洗后的Base64字符串
 */
const cleanBase64Data = (base64Data) => {
  if (!base64Data || typeof base64Data !== 'string') {
    throw new Error('Base64数据为空或类型错误');
  }
  return base64Data.replace(/\s/g, '').replace(/\r/g, '').replace(/\n/g, '');
};

/**
 * 校验Base64格式合法性
 * @param {string} base64Data - Base64字符串
 * @returns {{valid: boolean, error?: string}} 校验结果
 */
const validateBase64Format = (base64Data) => {
  if (!base64Data || typeof base64Data !== 'string' || base64Data.trim() === '') {
    return { valid: false, error: 'Base64数据为空字符串' };
  }
  
  const base64Regex = /^[A-Za-z0-9+/]*={0,2}$/;
  if (!base64Regex.test(base64Data)) {
    return { valid: false, error: 'Base64数据包含非法字符' };
  }
  
  const paddingIndex = base64Data.indexOf('=');
  if (paddingIndex !== -1 && paddingIndex < base64Data.length - 2) {
    return { valid: false, error: 'Base64填充字符位置错误（=只能出现在末尾）' };
  }
  
  const paddingCount = (base64Data.match(/=/g) || []).length;
  if (paddingCount > 2) {
    return { valid: false, error: 'Base64填充字符过多（最多2个=）' };
  }
  
  return { valid: true };
};

/**
 * 解析Base64图片URL，提取MIME类型和数据
 * @param {string} base64Url - Base64图片URL
 * @returns {{mimeType: string, base64Data: string, error?: string}} 解析结果
 */
const parseBase64ImageUrl = (base64Url) => {
  if (!isBase64ImageUrl(base64Url)) {
    return { mimeType: null, base64Data: null, error: '不是有效的Base64图片URL格式' };
  }
  
  const parts = base64Url.split(',');
  if (parts.length !== 2) {
    return { mimeType: null, base64Data: null, error: 'Base64 URL格式错误：缺少数据部分' };
  }
  
  const header = parts[0];
  const base64Data = parts[1];
  
  const mimeMatch = /^data:image\/([a-zA-Z0-9]+);base64$/i.exec(header);
  if (!mimeMatch) {
    return { mimeType: null, base64Data: null, error: '无法从Base64 URL中提取MIME类型' };
  }
  
  const mimeType = `image/${mimeMatch[1].toLowerCase()}`;
  
  const validation = validateBase64Format(base64Data);
  if (!validation.valid) {
    return { mimeType: null, base64Data: null, error: `Base64数据格式校验失败: ${validation.error}` };
  }
  
  let cleanedData;
  try {
    cleanedData = cleanBase64Data(base64Data);
  } catch (error) {
    return { mimeType: null, base64Data: null, error: `Base64数据清洗失败: ${error.message}` };
  }
  
  const cleanedValidation = validateBase64Format(cleanedData);
  if (!cleanedValidation.valid) {
    return { mimeType: null, base64Data: null, error: `清洗后Base64数据格式校验失败: ${cleanedValidation.error}` };
  }
  
  return { mimeType, base64Data: cleanedData };
};

/**
 * 判断错误是否可重试
 * @param {Error} error - 错误对象
 * @returns {boolean} 是否可重试
 */
const isRetryableError = (error) => {
  if (!error || !error.message) return false;
  
  const errorMessage = error.message.toLowerCase();
  const nonRetryableErrors = [
    'base64', '格式', '格式错误', '格式无效', '解码失败', '转换失败',
    '数据为空', '非法字符', '填充字符', 'mime类型', '校验失败'
  ];
  
  for (const keyword of nonRetryableErrors) {
    if (errorMessage.includes(keyword)) {
      return false;
    }
  }
  
  return true;
};

/**
 * 保存图片到临时目录（用于API调用）
 * @param {string} base64Data - base64 编码的图片数据
 * @param {string} toolKey - 工具标识
 * @param {string} userId - 用户ID（用于文件隔离）
 * @returns {Promise<{filePath: string, fileName: string, publicUrl: string}>}
 */
const saveImageForAPI = async (base64Data, toolKey, userId = null) => {
  try {
    let pureBase64 = base64Data;
    let mimeType = 'image/jpeg';
    let extension = 'jpg';
    
    if (base64Data.includes(',')) {
      const parts = base64Data.split(',');
      if (parts.length < 2) {
        throw new Error('Base64 URL 格式错误：缺少数据部分');
      }
      const dataUrlPrefix = parts[0];
      pureBase64 = parts[1] || '';
      
      const mimeMatch = dataUrlPrefix.match(/data:([^;]+)/);
      if (mimeMatch) {
        mimeType = mimeMatch[1];
        if (mimeType === 'image/png') {
          extension = 'png';
        } else if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') {
          extension = 'jpg';
        } else if (mimeType === 'image/webp') {
          extension = 'webp';
        } else if (mimeType === 'image/gif') {
          extension = 'gif';
        }
      }
    }
    
    const base64Regex = /^[A-Za-z0-9+/]*={0,2}$/;
    if (!base64Regex.test(pureBase64)) {
      throw new Error('Base64 数据格式无效');
    }
    
    const decodeResult = decodeAndValidateImage(pureBase64);
    if (!decodeResult.valid) {
      throw new Error(`图片验证失败: ${decodeResult.error}`);
    }
    
    let buffer = decodeResult.buffer;
    const detectedFormat = decodeResult.format;
    if (detectedFormat) {
      const formatToMime = {
        'png': 'image/png',
        'jpeg': 'image/jpeg',
        'gif': 'image/gif',
        'webp': 'image/webp',
        'bmp': 'image/bmp',
        'tiff': 'image/tiff',
        'ico': 'image/x-icon'
      };
      const formatToExt = {
        'png': 'png',
        'jpeg': 'jpg',
        'gif': 'gif',
        'webp': 'webp',
        'bmp': 'bmp',
        'tiff': 'tiff',
        'ico': 'ico'
      };
      
      if (formatToMime[detectedFormat] && formatToMime[detectedFormat] !== mimeType) {
        logger.warn(`⚠️ [saveImageForAPI] MIME类型(${mimeType})与文件头检测格式(${detectedFormat})不匹配，使用检测到的格式`);
        mimeType = formatToMime[detectedFormat];
        extension = formatToExt[detectedFormat] || extension;
      }
    }
    
    const now = new Date();
    const dateDir = now.toISOString().slice(0, 10).replace(/-/g, '');
    
    const randomBytes = crypto.randomBytes(32);
    const randomString = randomBytes.toString('base64')
      .replace(/\+/g, '')
      .replace(/\//g, '')
      .replace(/=/g, '')
      .substring(0, 48);
    
    const fileName = `${randomString}.${extension}`;
    const baseDir = UPLOADS_TEMP_DIR;
    const userDir = userId ? userId.toString() : 'anonymous';
    const dateDirPath = path.join(baseDir, userDir, dateDir);
    
    ensureOutputDir(dateDirPath);
    const outputPath = path.join(dateDirPath, fileName);
    
    try {
      await fs.promises.writeFile(outputPath, buffer);
      const publicUrl = `/uploads/temp/${userDir}/${dateDir}/${fileName}`;
      
      return {
        filePath: outputPath,
        fileName: fileName,
        publicUrl: publicUrl
      };
    } finally {
      buffer = null;
    }
  } catch (error) {
    logger.error('❌ [图片保存] 保存失败:', error);
    throw new Error(`保存图片失败: ${error.message}`);
  }
};

/**
 * 保存Base64图片到磁盘（带重试机制）
 * @param {string} base64Url - Base64图片URL
 * @param {string} toolKey - 工具标识
 * @param {number} maxRetries - 最大重试次数（默认2次）
 * @returns {Promise<{filePath: string, fileName: string, publicUrl: string, mime_type: string}>} 保存结果
 */
const saveBase64ImageWithRetry = async (base64Url, toolKey, maxRetries = 2) => {
  if (!isBase64ImageUrl(base64Url)) {
    throw new Error(`不是有效的Base64图片URL格式: ${base64Url.substring(0, 50)}...`);
  }
  
  const parseResult = parseBase64ImageUrl(base64Url);
  if (parseResult.error) {
    throw new Error(`Base64格式校验失败: ${parseResult.error}`);
  }
  
  const { mimeType, base64Data } = parseResult;
  
  let lastError = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const saved = await saveImageToDisk(base64Data, mimeType, toolKey);
      
      if (attempt > 0) {
        logger.log(`✅ [图片保存重试成功] 第${attempt}次重试成功: ${saved.publicUrl}`);
      }
      
      return saved;
    } catch (error) {
      lastError = error;
      
      if (!isRetryableError(error)) {
        throw new Error(`Base64图片保存失败（不可重试）: ${error.message}`);
      }
      
      if (attempt >= maxRetries) {
        break;
      }
      
      logger.warn(`⚠️ [图片保存失败] 第${attempt + 1}次尝试失败，准备重试: ${error.message}`);
      
      const delay = Math.min(RETRY_BASE_DELAY_MS * Math.pow(2, attempt), RETRY_MAX_DELAY_MS);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
  
  throw new Error(`Base64图片保存失败（已重试${maxRetries}次）: ${lastError ? lastError.message : '未知错误'}`);
};

/**
 * 保存生成的图片到磁盘（最终保存）
 * @param {string} base64Data - base64 编码的图片数据
 * @param {string} mimeType - MIME 类型
 * @param {string} toolKey - 工具标识
 * @returns {Promise<{filePath: string, fileName: string, publicUrl: string, mime_type: string}>}
 */
const saveImageToDisk = async (base64Data, mimeType, toolKey) => {
  if (!base64Data || typeof base64Data !== 'string' || base64Data.trim() === '') {
    throw new Error('Base64 数据为空或无效');
  }
  
  const base64Regex = /^[A-Za-z0-9+/]*={0,2}$/;
  if (!base64Regex.test(base64Data)) {
    throw new Error('Base64 数据格式无效');
  }
  
  let buffer;
  let extension;
  let finalMimeType;
  
  try {
    const decodeResult = decodeAndValidateImage(base64Data);
    if (!decodeResult.valid) {
      throw new Error(`图片验证失败: ${decodeResult.error}`);
    }
    
    buffer = decodeResult.buffer;
    const detectedFormat = decodeResult.format;
    
    const formatToMime = {
      'png': 'image/png',
      'jpeg': 'image/jpeg',
      'gif': 'image/gif',
      'webp': 'image/webp',
      'bmp': 'image/bmp',
      'tiff': 'image/tiff',
      'ico': 'image/x-icon'
    };
    const formatToExt = {
      'png': 'png',
      'jpeg': 'jpg',
      'gif': 'gif',
      'webp': 'webp',
      'bmp': 'bmp',
      'tiff': 'tiff',
      'ico': 'ico'
    };
    
    if (detectedFormat && formatToMime[detectedFormat] && formatToExt[detectedFormat]) {
      finalMimeType = formatToMime[detectedFormat];
      extension = formatToExt[detectedFormat];
      
      if (mimeType && mimeType.toLowerCase() !== finalMimeType) {
        logger.warn(`⚠️ [saveImageToDisk] MIME类型(${mimeType})与文件头检测格式(${detectedFormat})不匹配，使用检测到的格式`);
      }
    } else {
      if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') {
        extension = 'jpg';
        finalMimeType = 'image/jpeg';
      } else if (mimeType === 'image/png') {
        extension = 'png';
        finalMimeType = 'image/png';
      } else if (mimeType === 'image/gif') {
        extension = 'gif';
        finalMimeType = 'image/gif';
      } else if (mimeType === 'image/webp') {
        extension = 'webp';
        finalMimeType = 'image/webp';
      } else {
        extension = 'png';
        finalMimeType = 'image/png';
        logger.warn(`⚠️ [saveImageToDisk] 无法确定图片格式，使用默认格式 PNG`);
      }
    }
  } catch (error) {
    const originalError = error instanceof Error ? error : new Error(String(error));
    throw new Error(`Base64 转换失败: ${originalError.message}${originalError.stack ? '\n' + originalError.stack : ''}`);
  }
  
  if (!buffer || !extension || !finalMimeType) {
    throw new Error(`内部错误：变量未正确初始化 (buffer: ${!!buffer}, extension: ${extension}, finalMimeType: ${finalMimeType})`);
  }
  
  let finalBuffer = buffer;
  
  const now = new Date();
  const dateDir = now.toISOString().slice(0, 10).replace(/-/g, '');
  const timestamp = now.getTime();
  const uuid = uuidv4().replace(/-/g, '').slice(0, 12);
  const fileName = `${timestamp}_${uuid}.${extension}`;
  
  const dateDirPath = path.join(GENERATED_DIR, dateDir);
  ensureOutputDir(dateDirPath);
  const outputPath = path.join(dateDirPath, fileName);
  
  try {
    await fs.promises.writeFile(outputPath, finalBuffer);
  } catch (error) {
    const originalError = error instanceof Error ? error : new Error(String(error));
    throw new Error(`保存图片失败: ${originalError.message}${originalError.stack ? '\n' + originalError.stack : ''}`);
  } finally {
    finalBuffer = null;
    buffer = null;
  }
  
  return {
    filePath: outputPath,
    fileName: fileName,
    publicUrl: `/generated/${dateDir}/${fileName}`,
    mime_type: finalMimeType
  };
};

// 向后兼容：保留旧函数名
const compressAndSaveImageForAPI = saveImageForAPI;

module.exports = {
  ensureOutputDir,
  decodeAndValidateImage,
  validateImageFileHeader,
  isBase64ImageUrl,
  cleanBase64Data,
  validateBase64Format,
  parseBase64ImageUrl,
  isRetryableError,
  saveImageForAPI,
  compressAndSaveImageForAPI,
  saveImageToDisk,
  saveBase64ImageWithRetry
};

