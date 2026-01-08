/**
 * 占位符替换模块
 * 提供占位符替换功能，支持特殊占位符、复杂占位符和递归替换
 */

const { setNestedValue } = require('./objectPathUtils');

/**
 * 替换特殊占位符（{key}, {prompt}, {template_prompt}, {user_prompt}, {negative_prompt}, {content}等）
 * @param {Object} obj - 要替换的对象
 * @param {Object} params - 业务参数
 * @param {String} apiKey - API密钥
 */
function replaceSpecialPlaceholders(obj, params, apiKey) {
  if (typeof obj === 'object' && obj !== null) {
    for (const key in obj) {
      if (obj.hasOwnProperty(key)) {
        const value = obj[key];
        
        // 如果值是字符串且包含特殊占位符
        if (typeof value === 'string') {
          // 替换 {key} 占位符
          if (apiKey && value.includes('{key}')) {
            obj[key] = value.replace(/\{key\}/g, apiKey);
          }
          
          // 替换 {prompt} 占位符
          if (params.prompt !== undefined && params.prompt !== null && value.includes('{prompt}')) {
            obj[key] = value.replace(/\{prompt\}/g, params.prompt);
          }
          
          // 替换 {template_prompt} 占位符
          if (params.template_prompt !== undefined && params.template_prompt !== null && value.includes('{template_prompt}')) {
            obj[key] = value.replace(/\{template_prompt\}/g, params.template_prompt);
          }
          
          // 替换 {user_prompt} 占位符
          if (params.user_prompt !== undefined && params.user_prompt !== null && value.includes('{user_prompt}')) {
            obj[key] = value.replace(/\{user_prompt\}/g, params.user_prompt);
          }
          
          // 替换 {negative_prompt} 占位符
          if (params.negative_prompt !== undefined && params.negative_prompt !== null && value.includes('{negative_prompt}')) {
            obj[key] = value.replace(/\{negative_prompt\}/g, params.negative_prompt);
          }
          
          // 替换 {content} 占位符（特殊处理，因为content是数组）
          if (params.content !== undefined && params.content !== null && value === '{content}') {
            obj[key] = params.content;
          }
        }
        
        // 递归处理嵌套对象
        if (typeof value === 'object') {
          replaceSpecialPlaceholders(value, params, apiKey);
        }
      }
    }
  }
}

/**
 * 替换复杂占位符（数组/对象类型）
 * @param {Object} obj - 要替换的对象
 * @param {Object} params - 业务参数
 */
function replaceComplexPlaceholders(obj, params) {
  if (typeof obj === 'object' && obj !== null) {
    for (const key in obj) {
      if (obj.hasOwnProperty(key)) {
        const value = obj[key];
        
        // 如果值是字符串且是占位符格式 {{param}}
        if (typeof value === 'string' && value.match(/^\{\{(\w+)\}\}$/)) {
          const paramName = value.match(/^\{\{(\w+)\}\}$/)[1];
          const paramValue = params[paramName];
          
          // 特殊处理 content 参数：必须是数组
          if (paramName === 'content') {
            if (paramValue !== undefined && paramValue !== null && Array.isArray(paramValue)) {
              obj[key] = paramValue;
              continue; // 已替换，跳过递归处理
            } else {
              console.warn(`⚠️ [复杂占位符] {{content}} 参数值不是数组:`, typeof paramValue);
            }
          }
          
          // 如果参数值是数组或对象，直接替换（不转换为字符串）
          if (paramValue !== undefined && paramValue !== null && typeof paramValue === 'object') {
            obj[key] = paramValue;
            continue; // 已替换，跳过递归处理
          }
          
          // 如果参数值是数字或布尔值，直接替换（保持类型）
          if (paramValue !== undefined && paramValue !== null && (typeof paramValue === 'number' || typeof paramValue === 'boolean')) {
            obj[key] = paramValue;
            continue; // 已替换，跳过递归处理
          }
          
          // 如果参数值存在，直接替换（字符串类型会在后续处理中处理）
          if (paramValue !== undefined && paramValue !== null) {
            obj[key] = paramValue;
            continue; // 已替换，跳过递归处理
          }
        }
        
        // 递归处理嵌套对象
        if (typeof value === 'object') {
          replaceComplexPlaceholders(value, params);
        }
      }
    }
  }
}

/**
 * 递归替换占位符（内部方法）
 * @param {*} obj - 当前对象
 * @param {Object} params - 业务参数
 * @param {Boolean} skipContent - 是否跳过 content 字段的处理（避免将 content 数组转换为字符串）
 * @returns {*} 替换后的对象
 */
function replacePlaceholdersRecursive(obj, params, skipContent = false) {
  if (obj === null || obj === undefined) {
    return obj;
  }

  if (typeof obj === 'string') {
    // 处理字符串中的占位符 {{param}}
    return obj.replace(/\{\{(\w+)\}\}/g, (match, paramName) => {
      // 如果 skipContent 为 true 且参数名是 content，跳过处理（避免将 content 数组转换为字符串）
      if (skipContent && paramName === 'content') {
        return match; // 保留原占位符，不进行替换
      }
      
      // 特殊处理 content 参数：不应该在字符串层面处理，应该通过 setContentInObject 处理
      if (paramName === 'content' && params[paramName] && Array.isArray(params[paramName])) {
        console.warn(`⚠️ 检测到字符串中的 {{content}} 占位符，应该通过 setContentInObject 处理，跳过字符串替换`);
        return match; // 保留原占位符，不进行替换
      }
      
      if (params[paramName] !== undefined && params[paramName] !== null) {
        const value = params[paramName];
        // 如果值是对象或数组，转换为JSON字符串（但如果是content数组，需要特殊处理）
        if (typeof value === 'object') {
          // 如果是数组（如content），直接返回JSON字符串
          if (Array.isArray(value)) {
            return JSON.stringify(value);
          }
          return JSON.stringify(value);
        }
        return String(value);
      }
      return match; // 如果参数不存在，保留原占位符
    });
  }
  
  // 注意：content 数组不应该通过这个方法处理，应该通过 setContentInObject 直接设置
  // 如果对象中已经有 content 字段且是字符串，可能是被错误转换了，需要检查

  if (Array.isArray(obj)) {
    return obj.map(item => replacePlaceholdersRecursive(item, params, skipContent));
  }

  if (typeof obj === 'object') {
    const result = {};
    for (const key in obj) {
      if (obj.hasOwnProperty(key)) {
        const value = obj[key];
        
        // 如果值是字符串且是 {{content}} 占位符，且 skipContent 为 true，跳过处理
        if (skipContent && typeof value === 'string' && value === '{{content}}') {
          result[key] = value; // 保持原占位符，不进行替换
          continue;
        }
        
        // 如果值是字符串且包含占位符，直接替换
        if (typeof value === 'string' && value.includes('{{')) {
          result[key] = replacePlaceholdersRecursive(value, params, skipContent);
        } else {
          // 递归处理嵌套对象
          result[key] = replacePlaceholdersRecursive(value, params, skipContent);
        }
      }
    }
    // 更新原对象
    Object.assign(obj, result);
  }

  return obj;
}

/**
 * 替换占位符（支持嵌套JSON路径）
 * @param {Object} obj - 要替换的对象
 * @param {Object} params - 业务参数
 * @param {Array} paramMappings - 参数映射配置（用于参数隔离检查）
 * @param {String} apiKey - API密钥（用于替换{key}占位符）
 */
function replacePlaceholders(obj, params, paramMappings, apiKey = null) {
  // 先处理特殊占位符（{key}, {prompt}, {negative_prompt}, {content}等）
  replaceSpecialPlaceholders(obj, params, apiKey);
  
  // 处理复杂占位符：如果模板中有{{content}}这样的占位符，且值是数组/对象，直接替换
  // 注意：必须在 replacePlaceholdersRecursive 之前处理，避免 content 被转换为字符串
  replaceComplexPlaceholders(obj, params);
  
  // 递归替换字符串中的占位符（但跳过 content 字段，因为已经在 replaceComplexPlaceholders 中处理）
  replacePlaceholdersRecursive(obj, params, true); // 传入 skipContent 标志
  
  // 根据参数映射配置，将业务参数设置到厂商参数路径
  // 新逻辑：业务参数名=厂商参数名，直接使用 business_param 作为路径
  // 确保 paramMappings 是数组
  if (!Array.isArray(paramMappings)) {
    console.warn(`⚠️ replacePlaceholders: paramMappings 不是数组，类型: ${typeof paramMappings}, 值: ${paramMappings}`);
    return; // 如果没有参数映射配置，直接返回
  }
  
  paramMappings.forEach(mapping => {
    const { business_param, vendor_param } = mapping;
    // 优先使用 vendor_param（兼容旧数据），如果没有则使用 business_param
    const paramPath = vendor_param || business_param;
    let businessValue = params[business_param];
    
    // 特殊处理：对于图片URL字段，如果是数组，自动取第一个元素（因为阿里云等API只支持单个图片）
    // 注意：image 字段也包含在内，因为豆包等API的 image 字段期望字符串而不是数组
    const imageUrlFields = ['base_image_url', 'mask_image_url', 'image_url', 'url', 'image'];
    if (imageUrlFields.includes(business_param) && Array.isArray(businessValue) && businessValue.length > 0) {
      const firstValue = businessValue[0];
      if (typeof firstValue === 'string') {
        businessValue = firstValue;
      } else {
        console.warn(`⚠️ [参数映射] ${business_param} 是数组，但第一个元素不是字符串，保持原样`);
      }
    }
    
    // 特殊处理：对于图片URL字段，如果是相对路径，转换为公网可访问的完整URL
    // 确保外部API能够访问这些图片URL
    if (imageUrlFields.includes(business_param) && typeof businessValue === 'string' && businessValue.trim()) {
      // 检查是否是相对路径（以 / 开头，但不是 http:// 或 https://）
      if (businessValue.startsWith('/') && !businessValue.startsWith('http://') && !businessValue.startsWith('https://')) {
        // 生成完整的公网URL
        // 优先级：PUBLIC_API_URL（用于外部API访问的公开地址） > API_BASE_URL > VITE_API_URL > 生产环境默认值
        // 使用 kairos.xingjuai.icu 域名（nginx已配置 /uploads/ location，可以访问）
        const apiBaseUrl = process.env.PUBLIC_API_URL ||
          process.env.API_BASE_URL ||
          process.env.VITE_API_URL ||
          (process.env.NODE_ENV === 'production'
            ? 'https://kairos.xingjuai.icu'
            : 'https://kairos.xingjuai.icu'); // 使用 kairos.xingjuai.icu，确保外部API能访问

        // 显式提醒：使用了默认域名，管理员未配置 PUBLIC/API/VITE
        if (!process.env.PUBLIC_API_URL && !process.env.API_BASE_URL && !process.env.VITE_API_URL) {
          console.warn(`⚠️ [URL转换] 未配置 PUBLIC_API_URL/API_BASE_URL/VITE_API_URL，已使用默认域名 https://kairos.xingjuai.icu 生成 ${business_param}`);
        }
        
        businessValue = `${apiBaseUrl}${businessValue}`;
        console.log(`✅ [URL转换] ${business_param} 相对路径已转换为公网URL: ${businessValue.substring(0, 100)}...`);
      }
      // 如果是base64数据，保持不变
      else if (businessValue.startsWith('data:image')) {
        // base64数据保持不变
      }
      // 如果已经是完整URL（http:// 或 https://），保持不变
      else if (businessValue.startsWith('http://') || businessValue.startsWith('https://')) {
        // 已经是完整URL，保持不变
      }
    }
    
    // 如果业务参数有值，设置到厂商参数路径
    // 🔒 参数隔离：只有在 paramMappings 中定义的参数才会被设置
    // 这样可以避免参数污染（一个模型的参数不会影响另一个模型）
    if (businessValue !== undefined && businessValue !== null && businessValue !== '') {
      try {
        setNestedValue(obj, paramPath, businessValue);
      } catch (error) {
        console.error(`❌ 设置嵌套值失败: 路径=${paramPath}, 值=${JSON.stringify(businessValue).substring(0, 100)}, 错误=${error.message}`);
        // 如果设置失败，尝试在根级别设置（作为备用方案）
        if (paramPath && paramPath.trim()) {
          console.warn(`⚠️ 尝试在根级别设置参数 ${business_param} 作为备用方案`);
          obj[business_param] = businessValue;
        }
      }
    }
  });
}

module.exports = {
  replacePlaceholders,
  replaceSpecialPlaceholders,
  replaceComplexPlaceholders,
  replacePlaceholdersRecursive
};

