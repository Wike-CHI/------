/**
 * 响应统一化模块
 * 提供API响应格式统一化功能，提取图片URL和错误信息
 */

const { getNestedValue } = require('./objectPathUtils');

/**
 * 统一化响应格式
 * @param {Object} vendorResponse - 厂商原始响应
 * @param {Object} responseMapping - 响应映射配置
 * @returns {Object} 统一化的响应
 */
function normalizeResponse(vendorResponse, responseMapping) {
  if (!responseMapping) {
    return vendorResponse;
  }

  try {
    const normalized = {
      success: true,
      data: {}
    };

    let extractedImages = [];

    // 方案1：使用配置的响应映射路径
    if (responseMapping.image_path) {
      console.log(`🔍 [normalizeResponse] 尝试从路径 "${responseMapping.image_path}" 提取图片URL`);
      const imageUrl = getNestedValue(vendorResponse, responseMapping.image_path);
      console.log(`🔍 [normalizeResponse] 提取到的图片URL:`, imageUrl ? (Array.isArray(imageUrl) ? `数组(${imageUrl.length}项)` : typeof imageUrl) : 'null');
      if (imageUrl) {
        extractedImages = Array.isArray(imageUrl) ? imageUrl : [imageUrl];
        console.log(`✅ [normalizeResponse] 从配置路径成功提取 ${extractedImages.length} 张图片`);
      } else {
        console.warn(`⚠️ [normalizeResponse] 从路径 "${responseMapping.image_path}" 未找到图片URL`);
      }
    }

    // 方案2：自动检测 aihubmix.com 格式（Gemini原生API格式）
    // candidates[0].content.parts[0].inlineData.data
    if (extractedImages.length === 0 && vendorResponse.candidates && Array.isArray(vendorResponse.candidates)) {
      console.log(`🔍 [normalizeResponse] 尝试从 aihubmix.com 格式（candidates）提取图片`);
      for (const candidate of vendorResponse.candidates) {
        if (candidate?.content?.parts && Array.isArray(candidate.content.parts)) {
          for (const part of candidate.content.parts) {
            if (part.inlineData?.data) {
              const mimeType = part.inlineData.mimeType || 'image/png';
              extractedImages.push(`data:${mimeType};base64,${part.inlineData.data}`);
              console.log(`✅ [normalizeResponse] 从 candidates[].content.parts[].inlineData.data 提取到图片`);
            } else if (part.inline_data?.data) {
              const mimeType = part.inline_data.mime_type || part.inline_data.mimeType || 'image/png';
              extractedImages.push(`data:${mimeType};base64,${part.inline_data.data}`);
              console.log(`✅ [normalizeResponse] 从 candidates[].content.parts[].inline_data.data 提取到图片`);
            }
          }
        }
      }
      if (extractedImages.length > 0) {
        console.log(`✅ [normalizeResponse] 从 aihubmix.com 格式成功提取 ${extractedImages.length} 张图片`);
      }
    }

    // 方案3：自动检测 openrouter.ai 格式
    // choices[0].message.images[0].image_url.url
    if (extractedImages.length === 0 && vendorResponse.choices && Array.isArray(vendorResponse.choices)) {
      console.log(`🔍 [normalizeResponse] 尝试从 openrouter.ai 格式（choices）提取图片`);
      for (const choice of vendorResponse.choices) {
        if (choice?.message?.images && Array.isArray(choice.message.images)) {
          for (const img of choice.message.images) {
            if (img.image_url?.url) {
              extractedImages.push(img.image_url.url);
              console.log(`✅ [normalizeResponse] 从 choices[].message.images[].image_url.url 提取到图片`);
            } else if (img.url) {
              extractedImages.push(img.url);
              console.log(`✅ [normalizeResponse] 从 choices[].message.images[].url 提取到图片`);
            }
          }
        }
        // 兼容：从 message.content 获取 base64 图片
        if (extractedImages.length === 0 && choice?.message?.content) {
          const content = choice.message.content;
          if (typeof content === 'string' && content.startsWith('data:image')) {
            extractedImages.push(content);
            console.log(`✅ [normalizeResponse] 从 choices[].message.content 提取到 base64 图片`);
          }
        }
      }
      if (extractedImages.length > 0) {
        console.log(`✅ [normalizeResponse] 从 openrouter.ai 格式成功提取 ${extractedImages.length} 张图片`);
      }
    }

    // 设置提取到的图片
    if (extractedImages.length > 0) {
      normalized.data.images = extractedImages;
      console.log(`✅ [normalizeResponse] 最终成功提取 ${extractedImages.length} 张图片`);
    } else {
      console.warn(`⚠️ [normalizeResponse] 未能从任何路径提取到图片URL`);
      console.warn(`⚠️ [normalizeResponse] 响应结构预览:`, JSON.stringify(vendorResponse, null, 2).substring(0, 1000));
    }

    // 提取错误信息
    if (responseMapping.error_path) {
      const error = getNestedValue(vendorResponse, responseMapping.error_path);
      if (error) {
        normalized.success = false;
        normalized.error = error;
      }
    }

    // 保留原始响应（用于调试）
    normalized.raw = vendorResponse;

    return normalized;
  } catch (error) {
    console.error('❌ 统一化响应格式失败:', error);
    return vendorResponse;
  }
}

module.exports = {
  normalizeResponse
};

