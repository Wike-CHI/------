/**
 * Gemini 格式转换模块
 * 提供 Gemini API 格式转换功能
 */

/**
 * 将 OpenAI 格式的 content 数组转换为 Gemini 格式的 parts 数组
 * @param {Array} contentArray - OpenAI 格式的 content 数组
 * @returns {Array} Gemini 格式的 parts 数组
 */
function convertContentToGeminiParts(contentArray) {
  if (!Array.isArray(contentArray)) {
    return contentArray;
  }
  
  return contentArray.map(item => {
    if (item.type === 'text' && item.text) {
      // 文本：转换为 { text: "..." }
      return { text: item.text };
    } else if (item.type === 'image_url' && item.image_url?.url) {
      // 图片：转换为 { inline_data: { mime_type: "...", data: "..." } }
      const url = item.image_url.url;
      
      // 解析 data URL 格式：data:image/jpeg;base64,/9j/4AAQ...
      if (url.startsWith('data:')) {
        const parts = url.split(',');
        const header = parts[0]; // data:image/jpeg;base64
        let base64Data = parts[1] || ''; // 实际的 base64 数据
        
        // 🔒 修复：清理 base64 数据中的换行符和空格，避免 API 调用失败
        try {
          // 移除所有空白字符（空格、换行符、制表符等）
          base64Data = base64Data.replace(/\s/g, '').replace(/\r/g, '').replace(/\n/g, '');
          
          // 🔒 修复：验证清理后的 base64 格式
          if (!base64Data || base64Data.length === 0) {
            console.error('❌ [Gemini转换] Base64数据清理后为空');
            throw new Error('Base64数据为空');
          }
          
          // 验证 base64 格式（只包含有效字符）
          const base64Regex = /^[A-Za-z0-9+/]*={0,2}$/;
          if (!base64Regex.test(base64Data)) {
            console.error(`❌ [Gemini转换] Base64数据格式无效，长度: ${base64Data.length}`);
            // 不抛出错误，让 API 处理（可能包含特殊字符）
          }
        } catch (error) {
          console.warn(`⚠️ [Gemini转换] Base64数据清理失败: ${error.message}`);
        }
        
        // 提取 MIME 类型
        const mimeMatch = header.match(/data:([^;]+)/);
        const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
        
        return {
          inline_data: {
            mime_type: mimeType,
            data: base64Data
          }
        };
      } else {
        // 如果不是 data URL，验证是否为有效的 base64 字符串
        // Base64 字符串特征：只包含 A-Z, a-z, 0-9, +, /, =，且长度合理
        const base64Regex = /^[A-Za-z0-9+/]*={0,2}$/;
        const isBase64Like = base64Regex.test(url) && url.length > 20 && url.length < 10000000; // 10MB base64 限制
        
        if (isBase64Like) {
          // 可能是纯 base64 字符串，作为 base64 处理
          // 🔒 修复：清理 base64 数据中的换行符和空格
          let cleanedUrl = url;
          try {
            cleanedUrl = url.replace(/\s/g, '').replace(/\r/g, '').replace(/\n/g, '');
          } catch (error) {
            console.warn(`⚠️ [Gemini转换] Base64数据清理失败: ${error.message}`);
          }
          
          return {
            inline_data: {
              mime_type: 'image/jpeg',
              data: cleanedUrl
            }
          };
        } else {
          // 既不是 data URL 也不是 base64，可能是 HTTP URL，记录警告并跳过
          console.warn(`⚠️ [Gemini转换] 检测到非 data URL 且非 base64 的 URL，跳过转换: ${url.substring(0, 100)}`);
          // 返回原格式，让 API 处理（可能支持 HTTP URL）
          return item;
        }
      }
    } else {
      // 其他格式，直接返回（向后兼容）
      return item;
    }
  });
}

/**
 * 检测请求体是否是 Gemini API 格式（通过检查是否有 contents 字段）
 * @param {Object} requestBody - 请求体对象
 * @returns {boolean} 是否是 Gemini API 格式
 */
function isGeminiApiFormat(requestBody) {
  if (!requestBody || typeof requestBody !== 'object') {
    return false;
  }
  
  // 检查是否有 contents 字段（Gemini API 的特征）
  if (requestBody.contents && Array.isArray(requestBody.contents)) {
    return true;
  }
  
  // 检查是否有 generationConfig 字段（Gemini API 的特征）
  if (requestBody.generationConfig) {
    return true;
  }
  
  return false;
}

/**
 * 在对象中设置 content 字段（递归查找）
 * @param {*} obj - 要设置的对象
 * @param {*} contentValue - content 的值（数组）
 * @param {WeakSet} visited - 已访问的对象集合（防止循环引用）
 * @param {string} path - 当前路径（用于调试）
 * @param {Object} rootRequestBody - 根请求体对象（用于检测是否是 Gemini API）
 */
function setContentInObject(obj, contentValue, visited = new WeakSet(), path = '', rootRequestBody = null) {
  // 防止循环引用
  if (visited.has(obj)) {
    return;
  }
  
  if (typeof obj === 'object' && obj !== null) {
    // 标记当前对象为已访问
    visited.add(obj);
    
    if (Array.isArray(obj)) {
      // 如果是数组，且这个数组就是 contentValue 本身，跳过（避免在 content 数组的元素上设置 content 字段）
      if (obj === contentValue) {
        return;
      }
      // 递归处理每个元素
      obj.forEach((item, index) => {
        // 如果元素是 contentValue 本身，跳过
        if (item !== contentValue) {
          setContentInObject(item, contentValue, visited, `${path}[${index}]`, rootRequestBody);
        }
      });
    } else {
      // 如果当前对象就是 contentValue 本身，跳过（避免在 content 数组的元素上设置 content 字段）
      if (obj === contentValue) {
        return;
      }
      
      // 如果是对象，检查是否有值为 null 的 content 字段（这是 {content} 占位符被替换为 null 的结果）
      // 重要：只有当对象明确存在 content 属性时才设置，不要为 undefined 创建新字段
      // 这样可以避免在分开传递模式下意外添加 content 字段
      if (obj.hasOwnProperty('content') && (obj.content === null || obj.content === 'null' || obj.content === '{null}' || obj.content === '"{null}"')) {
        // 检查是否是 Gemini API 格式（通过检查根请求体是否有 contents 或 generationConfig 字段）
        const requestBodyToCheck = rootRequestBody || obj;
        const isGemini = isGeminiApiFormat(requestBodyToCheck) || path.includes('contents') || path.includes('parts');
        
        if (isGemini && Array.isArray(contentValue)) {
          // 转换为 Gemini 格式的 parts
          const geminiParts = convertContentToGeminiParts(contentValue);
          obj.content = geminiParts;
          console.log('✅ [Gemini转换] 已将 content 转换为 Gemini parts 格式');
        } else {
          obj.content = contentValue;
        }
        return; // 找到并设置后返回
      }
      
      // 检查是否有 parts 字段（Gemini API 的 parts 数组）
      if (obj.hasOwnProperty('parts') && (obj.parts === null || obj.parts === 'null' || obj.parts === '{null}' || obj.parts === '"{null}"')) {
        // 如果找到 parts 字段，说明这是 Gemini API，需要转换
        if (Array.isArray(contentValue)) {
          const geminiParts = convertContentToGeminiParts(contentValue);
          obj.parts = geminiParts;
          console.log('✅ [Gemini转换] 已将 content 转换为 Gemini parts 格式（通过 parts 字段）');
        } else {
          obj.parts = contentValue;
        }
        return; // 找到并设置后返回
      }
      
      // 如果 content 字段是字符串且看起来像是占位符或错误格式，也尝试替换
      if (typeof obj.content === 'string' && (
        obj.content === '{{content}}' || 
        obj.content === '{null}' || 
        obj.content === '"{null}"' ||
        obj.content === 'null' ||
        obj.content.trim() === ''
      )) {
        obj.content = contentValue;
        return;
      }
      
      // 递归处理所有属性（但跳过 content 字段，如果它已经是数组）
      for (const key in obj) {
        if (obj.hasOwnProperty(key)) {
          // 如果 key 是 content 且值已经是 contentValue，跳过（避免循环引用）
          if (key === 'content' && obj[key] === contentValue) {
            continue;
          }
          const newPath = path ? `${path}.${key}` : key;
          setContentInObject(obj[key], contentValue, visited, newPath, rootRequestBody);
        }
      }
    }
  }
}

module.exports = {
  convertContentToGeminiParts,
  isGeminiApiFormat,
  setContentInObject
};

