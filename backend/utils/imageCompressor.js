/**
 * 图片压缩工具
 * 
 * 压缩策略：优先缩小尺寸，不调整质量
 * - 保持原始图片格式（JPEG保持JPEG，PNG保持PNG）
 * - JPEG质量固定：90
 * - PNG压缩级别固定：5
 * - WebP质量固定：95
 * - 文件大小限制：5MB
 * - 尺寸限制：最长边 ≤ 2000px
 * - 每次缩小 10%（保持宽高比）
 * - 使用 Lanczos3 算法（PS 两次立方）
 * - 保留 Alpha 通道
 */

const sharp = require('sharp');

// 压缩配置常量
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const MAX_DIMENSION = 2000; // 最长边最大尺寸
const SIZE_REDUCTION_RATIO = 0.9; // 每次缩小 10%
const JPEG_QUALITY = 90; // JPEG 质量（固定）
const PNG_COMPRESSION_LEVEL = 5; // PNG 压缩级别（固定，0-9，数字越小质量越高）
const WEBP_QUALITY = 95; // WebP 质量（固定）

/**
 * 图片压缩工具
 * 优先缩小尺寸，质量参数固定不变
 * 
 * @param {Buffer} imageBuffer - 原始图片 Buffer
 * @param {string} originalMimeType - 原始 MIME 类型
 * @param {string} originalName - 原始文件名
 * @returns {Promise<{buffer: Buffer, mimeType: string, size: number, width: number, height: number}>}
 */
async function compressImage(imageBuffer, originalMimeType = 'image/jpeg', originalName = 'image.jpg') {
  try {
    console.log(`🖼️ [图片压缩] 开始压缩: ${originalName}, 原始大小: ${(imageBuffer.length / 1024 / 1024).toFixed(2)}MB`);
    
    // 获取原始图片信息
    const metadata = await sharp(imageBuffer).metadata();
    const originalWidth = metadata.width;
    const originalHeight = metadata.height;
    const originalSize = imageBuffer.length;
    const hasAlpha = metadata.hasAlpha; // 检查是否有 Alpha 通道
    
    console.log(`📐 [图片压缩] 原始尺寸: ${originalWidth}×${originalHeight}, 原始大小: ${(originalSize / 1024 / 1024).toFixed(2)}MB, Alpha通道: ${hasAlpha ? '是' : '否'}`);
    
    // 判断图片格式
    const isJPEG = originalMimeType === 'image/jpeg' || originalMimeType === 'image/jpg';
    const isPNG = originalMimeType === 'image/png';
    const isWebP = originalMimeType === 'image/webp';
    
    // 如果图片已经符合要求（大小和尺寸），无需压缩
    const maxDimension = Math.max(originalWidth, originalHeight);
    if (originalSize <= MAX_FILE_SIZE && maxDimension <= MAX_DIMENSION) {
      console.log(`✅ [图片压缩] 图片已符合要求，无需压缩`);
      return {
        buffer: imageBuffer,
        mimeType: originalMimeType,
        size: originalSize,
        width: originalWidth,
        height: originalHeight,
        compressed: false
      };
    }
    
    // 辅助函数：根据格式进行压缩
    const compressWithFormat = async (width, height) => {
      if (isJPEG) {
        // JPEG 格式：设置 quality 为 90
        const buffer = await sharp(imageBuffer)
          .resize(width, height, {
            fit: 'inside',
            withoutEnlargement: true,
            kernel: sharp.kernel.lanczos3 // Lanczos3 算法（PS 两次立方）
          })
          .jpeg({
            quality: JPEG_QUALITY // 固定质量 90
          })
          .toBuffer();
        return { buffer, mimeType: 'image/jpeg' };
      } else if (isPNG) {
        // PNG 格式：sharp 会自动保留 Alpha 通道（如果原图有）
        const buffer = await sharp(imageBuffer)
          .resize(width, height, {
            fit: 'inside',
            withoutEnlargement: true,
            kernel: sharp.kernel.lanczos3 // Lanczos3 算法（PS 两次立方）
          })
          .png({
            compressionLevel: PNG_COMPRESSION_LEVEL, // 固定压缩级别 2
            effort: 7
            // Alpha 通道会自动保留，无需特殊设置
          })
          .toBuffer();
        return { buffer, mimeType: 'image/png' };
      } else if (isWebP) {
        // WebP 格式：sharp 会自动保留 Alpha 通道（如果原图有）
        const buffer = await sharp(imageBuffer)
          .resize(width, height, {
            fit: 'inside',
            withoutEnlargement: true,
            kernel: sharp.kernel.lanczos3 // Lanczos3 算法（PS 两次立方）
          })
          .webp({
            quality: WEBP_QUALITY, // 固定质量 95
            effort: 9
            // Alpha 通道会自动保留，无需特殊设置
          })
          .toBuffer();
        return { buffer, mimeType: 'image/webp' };
      } else {
        // 其他格式：转换为 JPEG（高质量）
        const buffer = await sharp(imageBuffer)
          .resize(width, height, {
            fit: 'inside',
            withoutEnlargement: true,
            kernel: sharp.kernel.lanczos3
          })
          .jpeg({
            quality: JPEG_QUALITY,
            mozjpeg: true,
            progressive: false
          })
          .toBuffer();
        return { buffer, mimeType: 'image/jpeg' };
      }
    };
    
    // 开始缩小尺寸，直到文件大小 ≤ 5MB 或最长边 ≤ 2000px
    let currentWidth = originalWidth;
    let currentHeight = originalHeight;
    let compressedBuffer;
    let finalMimeType;
    let attempts = 0;
    const maxAttempts = 20; // 最多尝试20次（防止无限循环）
    
    // 如果最长边已经 ≤ 2000px，但文件大小 > 5MB，用当前尺寸压缩一次（不缩小）
    const originalMaxDimension = Math.max(originalWidth, originalHeight);
    if (originalMaxDimension <= MAX_DIMENSION && originalSize > MAX_FILE_SIZE) {
      console.log(`📏 [图片压缩] 最长边已 ≤ ${MAX_DIMENSION}px，但文件大小 > 5MB，用当前尺寸压缩（不缩小）`);
      const result = await compressWithFormat(currentWidth, currentHeight);
      compressedBuffer = result.buffer;
      finalMimeType = result.mimeType;
    } else {
      // 循环缩小尺寸，直到文件大小 ≤ 5MB 或最长边 ≤ 2000px
      do {
        attempts++;
        const currentMaxDimension = Math.max(currentWidth, currentHeight);
        
        // 如果最长边已经 ≤ 2000px，停止缩小
        if (currentMaxDimension <= MAX_DIMENSION) {
          console.log(`📏 [图片压缩] 最长边已 ≤ ${MAX_DIMENSION}px，停止缩小尺寸`);
          // 用当前尺寸压缩一次
          const result = await compressWithFormat(currentWidth, currentHeight);
          compressedBuffer = result.buffer;
          finalMimeType = result.mimeType;
          break;
        }
        
        // 计算新的尺寸（缩小 10%）
        currentWidth = Math.round(currentWidth * SIZE_REDUCTION_RATIO);
        currentHeight = Math.round(currentHeight * SIZE_REDUCTION_RATIO);
        
        console.log(`🔄 [图片压缩] 尝试 ${attempts}, 缩小尺寸至: ${currentWidth}×${currentHeight}`);
        
        // 根据格式进行压缩（质量参数固定）
        const result = await compressWithFormat(currentWidth, currentHeight);
        compressedBuffer = result.buffer;
        finalMimeType = result.mimeType;
        
        const compressedSize = compressedBuffer.length;
        const currentMaxDim = Math.max(currentWidth, currentHeight);
        console.log(`📊 [图片压缩] 压缩后大小: ${(compressedSize / 1024 / 1024).toFixed(2)}MB, 尺寸: ${currentWidth}×${currentHeight}, 最长边: ${currentMaxDim}px`);
        
        // 如果文件大小符合要求，退出循环
        if (compressedSize <= MAX_FILE_SIZE) {
          console.log(`✅ [图片压缩] 文件大小已 ≤ ${(MAX_FILE_SIZE / 1024 / 1024).toFixed(2)}MB，停止压缩`);
          break;
        }
        
        // 如果最长边已经 ≤ 2000px，停止缩小
        if (currentMaxDim <= MAX_DIMENSION) {
          console.log(`📏 [图片压缩] 最长边已 ≤ ${MAX_DIMENSION}px，停止缩小尺寸`);
          break;
        }
        
      } while (attempts < maxAttempts);
    }
    
    // 获取压缩后的元数据
    const compressedMetadata = await sharp(compressedBuffer).metadata();
    const finalSize = compressedBuffer.length;
    const finalMaxDimension = Math.max(compressedMetadata.width, compressedMetadata.height);
    
    console.log(`✅ [图片压缩] 压缩完成: ${originalName}`);
    console.log(`   - 原始: ${originalWidth}×${originalHeight}, ${(originalSize / 1024 / 1024).toFixed(2)}MB, ${originalMimeType}`);
    console.log(`   - 压缩后: ${compressedMetadata.width}×${compressedMetadata.height}, ${(finalSize / 1024 / 1024).toFixed(2)}MB, ${finalMimeType}`);
    console.log(`   - 最长边: ${finalMaxDimension}px`);
    console.log(`   - 压缩率: ${((1 - finalSize / originalSize) * 100).toFixed(1)}%`);
    
    return {
      buffer: compressedBuffer,
      mimeType: finalMimeType,
      size: finalSize,
      width: compressedMetadata.width,
      height: compressedMetadata.height,
      compressed: true
    };
  } catch (error) {
    console.error('❌ [图片压缩] 压缩失败:', error);
    // 如果压缩失败，返回原始图片（确保服务不中断）
    console.warn('⚠️ [图片压缩] 使用原始图片');
    return {
      buffer: imageBuffer,
      mimeType: originalMimeType,
      size: imageBuffer.length,
      width: null,
      height: null,
      compressed: false,
      error: error.message
    };
  }
}

/**
 * 批量压缩图片
 * 
 * @param {Array<{buffer: Buffer, mimetype: string, originalname: string}>} files - 文件数组
 * @returns {Promise<Array<{buffer: Buffer, mimetype: string, originalname: string, size: number, width: number, height: number, compressed: boolean}>>}
 */
async function compressImages(files) {
  if (!files || files.length === 0) {
    return [];
  }
  
  console.log(`🖼️ [批量压缩] 开始压缩 ${files.length} 个文件`);
  const startTime = Date.now();
  
  // 并行压缩所有图片（提高速度）
  const compressionPromises = files.map((file, index) => {
    return compressImage(file.buffer, file.mimetype, file.originalname || `image_${index + 1}.jpg`)
      .then(result => ({
        ...file,
        buffer: result.buffer,
        mimetype: result.mimeType,
        size: result.size,
        width: result.width,
        height: result.height,
        compressed: result.compressed,
        compressionError: result.error
      }));
  });
  
  const compressedFiles = await Promise.all(compressionPromises);
  
  const endTime = Date.now();
  const totalTime = ((endTime - startTime) / 1000).toFixed(2);
  const totalOriginalSize = files.reduce((sum, file) => sum + file.buffer.length, 0);
  const totalCompressedSize = compressedFiles.reduce((sum, file) => sum + file.size, 0);
  
  console.log(`✅ [批量压缩] 完成: ${files.length} 个文件`);
  console.log(`   - 总耗时: ${totalTime}秒`);
  console.log(`   - 原始总大小: ${(totalOriginalSize / 1024 / 1024).toFixed(2)}MB`);
  console.log(`   - 压缩后总大小: ${(totalCompressedSize / 1024 / 1024).toFixed(2)}MB`);
  console.log(`   - 总压缩率: ${((1 - totalCompressedSize / totalOriginalSize) * 100).toFixed(1)}%`);
  
  return compressedFiles;
}

module.exports = {
  compressImage,
  compressImages
};

