/**
 * 对象工具函数模块
 * 提供深度克隆、清理占位符等通用工具函数
 */

/**
 * 深度克隆对象
 * @param {*} obj - 要克隆的对象
 * @returns {*} 克隆后的对象
 */
function deepClone(obj) {
  if (obj === null || typeof obj !== 'object') {
    return obj;
  }

  if (obj instanceof Date) {
    return new Date(obj.getTime());
  }

  if (Array.isArray(obj)) {
    return obj.map(item => deepClone(item));
  }

  const cloned = {};
  for (const key in obj) {
    if (obj.hasOwnProperty(key)) {
      cloned[key] = deepClone(obj[key]);
    }
  }

  return cloned;
}

/**
 * 清理未使用的占位符（将 {{param}} 替换为空字符串或删除）
 * @param {Object} obj - 要清理的对象
 * @param {WeakSet} visited - 已访问的对象集合（防止循环引用）
 * @returns {*} 清理后的对象
 */
function cleanUnusedPlaceholders(obj, visited = new WeakSet()) {
  // 防止循环引用导致的栈溢出
  if (visited.has(obj)) {
    return obj;
  }
  
  if (typeof obj === 'string') {
    return obj.replace(/\{\{\w+\}\}/g, '');
  }

  if (Array.isArray(obj)) {
    // 标记数组为已访问
    visited.add(obj);
    return obj.map(item => {
      // 如果 item 已经在 visited 中，直接返回（避免循环引用）
      if (visited.has(item)) {
        return item;
      }
      return cleanUnusedPlaceholders(item, visited);
    });
  }

  if (typeof obj === 'object' && obj !== null) {
    // 标记对象为已访问
    visited.add(obj);
    
    for (const key in obj) {
      if (obj.hasOwnProperty(key)) {
        const value = obj[key];
        
        // 如果值已经在 visited 中，跳过（避免循环引用）
        if (visited.has(value)) {
          continue;
        }
        
        if (typeof value === 'string' && value.includes('{{')) {
          // 如果整个值都是占位符，删除该字段
          if (/^\{\{\w+\}\}$/.test(value)) {
            const paramName = value.match(/^\{\{(\w+)\}\}$/)[1];
            console.warn(`⚠️ [清理占位符] 删除未替换的占位符字段: ${key} = "{{${paramName}}}"`);
            console.warn(`⚠️ [参数隔离提示] 如果此占位符不应该存在，可能是参数污染导致，请检查模型的参数映射配置`);
            delete obj[key];
          } else {
            // 否则清理占位符
            obj[key] = value.replace(/\{\{\w+\}\}/g, '');
          }
        } else {
          obj[key] = cleanUnusedPlaceholders(value, visited);
        }
      }
    }
  }

  return obj;
}

module.exports = {
  deepClone,
  cleanUnusedPlaceholders
};

