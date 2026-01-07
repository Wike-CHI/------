/**
 * 对象路径操作工具模块
 * 提供解析路径、获取嵌套值、设置嵌套值等功能
 */

/**
 * 解析路径字符串为键数组
 * @param {String} path - 路径字符串，如：'data.images[0].url'
 * @returns {Array} 键数组，如：['data', 'images', '0', 'url']
 */
function parsePath(path) {
  return path
    .replace(/\[(\d+)\]/g, '.$1') // 将 [0] 转换为 .0
    .split('.')
    .filter(key => key !== '');
}

/**
 * 获取嵌套对象的值
 * @param {Object} obj - 源对象
 * @param {String} path - 路径
 * @returns {*} 值
 */
function getNestedValue(obj, path) {
  const keys = parsePath(path);
  let current = obj;

  for (const key of keys) {
    if (current === null || current === undefined) {
      return undefined;
    }
    current = current[key];
  }

  return current;
}

/**
 * 设置嵌套对象的值（支持数组索引）
 * @param {Object} obj - 目标对象
 * @param {String} path - 路径字符串，如：'data.images[0].url'
 * @param {*} value - 要设置的值
 */
function setNestedValue(obj, path, value) {
  const keys = parsePath(path);
  let current = obj;

  // 创建路径（如果不存在）
  for (let i = 0; i < keys.length - 1; i++) {
    const key = keys[i];
    
    // 如果当前值不存在，创建新对象或数组
    if (current[key] === undefined || current[key] === null) {
      // 判断下一个key是否为数字（数组索引）
      const nextKey = keys[i + 1];
      current[key] = /^\d+$/.test(nextKey) ? [] : {};
    } else {
      // 如果当前值存在，检查类型是否正确
      const currentValue = current[key];
      const nextKey = keys[i + 1];
      const isNextKeyArrayIndex = /^\d+$/.test(nextKey);
      
      // 如果下一个key是数组索引，但当前值是字符串或其他非数组类型，需要转换
      if (isNextKeyArrayIndex && !Array.isArray(currentValue)) {
        // 如果当前值是字符串（可能是空字符串或占位符），转换为数组
        if (typeof currentValue === 'string') {
          console.warn(`⚠️ 路径 ${path} 中，${key} 的值是字符串 "${currentValue}"，但需要数组，将转换为数组`);
          current[key] = [];
        } else if (typeof currentValue === 'object' && currentValue !== null) {
          // 如果是对象，转换为数组（将对象作为第一个元素）
          console.warn(`⚠️ 路径 ${path} 中，${key} 的值是对象，但需要数组，将对象包装为数组`);
          current[key] = [currentValue];
        } else {
          // 其他类型，创建新数组
          console.warn(`⚠️ 路径 ${path} 中，${key} 的值类型不匹配（${typeof currentValue}），需要数组，将创建新数组`);
          current[key] = [];
        }
      } 
      // 如果下一个key不是数组索引，但当前值是数组，需要转换
      else if (!isNextKeyArrayIndex && Array.isArray(currentValue)) {
        // 数组不能作为对象的键，需要转换为对象
        console.warn(`⚠️ 路径 ${path} 中，${key} 的值是数组，但需要对象，将数组转换为对象`);
        current[key] = {};
      }
      // 如果下一个key不是数组索引，但当前值是字符串，需要转换
      else if (!isNextKeyArrayIndex && typeof currentValue === 'string') {
        // 字符串不能作为对象的键，需要转换为对象
        console.warn(`⚠️ 路径 ${path} 中，${key} 的值是字符串 "${currentValue}"，但需要对象，将转换为对象`);
        current[key] = {};
      }
    }
    
    // 确保 current 是对象或数组，才能继续访问
    if (typeof current[key] !== 'object' || current[key] === null) {
      throw new Error(`无法在路径 ${path} 中设置值：${key} 的值类型错误（${typeof current[key]}），无法创建嵌套路径`);
    }
    
    current = current[key];
  }

  // 设置值
  const lastKey = keys[keys.length - 1];
  
  // 如果最后一个key是数组索引，确保current是数组
  if (/^\d+$/.test(lastKey)) {
    if (!Array.isArray(current)) {
      console.warn(`⚠️ 路径 ${path} 的最后一部分是数组索引 ${lastKey}，但当前值不是数组，将转换为数组`);
      // 如果current是字符串或其他类型，转换为数组
      if (typeof current === 'string') {
        current = [];
      } else if (typeof current === 'object' && current !== null) {
        current = [current];
      } else {
        current = [];
      }
    }
    const index = parseInt(lastKey);
    // 确保数组有足够的长度
    while (current.length <= index) {
      current.push(null);
    }
    current[index] = value;
  } else {
    // 如果最后一个key不是数组索引，确保current是对象
    if (typeof current !== 'object' || current === null || Array.isArray(current)) {
      throw new Error(`无法在路径 ${path} 中设置值：当前值类型错误（${typeof current}），无法设置属性 ${lastKey}`);
    }
    current[lastKey] = value;
  }
}

module.exports = {
  parsePath,
  getNestedValue,
  setNestedValue
};

