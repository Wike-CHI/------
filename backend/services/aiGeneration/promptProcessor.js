/**
 * 提示词处理模块
 * 处理提示词模板、占位符替换等功能
 */

const logger = require('../../utils/logger');
const { isProduction, isDebugMode } = require('./constants');

/**
 * 构建图片占位符映射
 * @param {Array} images - 图片数组
 * @param {string} toolKey - 工具标识
 * @param {Object} workflow - 工作流配置
 * @returns {Object} 图片占位符映射对象
 */
const buildImagePlaceholderMap = (images, toolKey, workflow = {}) => {
  const mainLabel = workflow.main_label || '主图';
  const referenceLabel = workflow.reference_label || '参考图';
  const imagePlaceholderMap = {};
  
  images.forEach((image, index) => {
    const fileName = image.file_name || `图片${index + 1}`;
    const imageNumber = index + 1;
    
    // 主图（第一个图片）
    if (image.role === 'base_model' || index === 0) {
      if (mainLabel) {
        const uploadPlaceholder = `上传${mainLabel}`;
        imagePlaceholderMap[uploadPlaceholder] = `图${imageNumber}`;
      }
      
      // 兼容旧的占位符格式
      if (toolKey === 'white-background') {
        imagePlaceholderMap['上传商品图片'] = `图${imageNumber}`;
        imagePlaceholderMap['商品图片'] = `根据（${mainLabel}）`;
      } else if (toolKey === 'model-pose-change') {
        imagePlaceholderMap['上传模特图片'] = `图${imageNumber}`;
        imagePlaceholderMap['模特图片'] = `根据（${mainLabel}）`;
      } else if (toolKey === 'model-tryon') {
        if (images.length === 2) {
          imagePlaceholderMap['上传服装图片'] = `图${imageNumber}`;
        } else if (images.length >= 3) {
          imagePlaceholderMap['上传上装图片'] = `图${imageNumber}`;
        }
        imagePlaceholderMap['模特图片'] = `根据（${mainLabel}）`;
      } else if (toolKey === 'style-to-sketch') {
        imagePlaceholderMap['款式图'] = `图${imageNumber}`;
      } else if (toolKey === 'print-design') {
        imagePlaceholderMap['服饰图片'] = `图${imageNumber}`;
      } else if (toolKey === 'fabric-tryon') {
        imagePlaceholderMap['线稿图'] = `图${imageNumber}`;
      } else if (toolKey === 'pattern-extract') {
        imagePlaceholderMap['上传图片'] = `图${imageNumber}`;
      } else {
        imagePlaceholderMap['商品主图'] = `根据（${mainLabel}）`;
        imagePlaceholderMap['商品图片'] = `根据（${mainLabel}）`;
      }
    } 
    // 参考图（第二个图片）
    else if (image.role === 'face_reference' || index === 1) {
      if (referenceLabel) {
        const uploadPlaceholder = `上传${referenceLabel}`;
        imagePlaceholderMap[uploadPlaceholder] = `图${imageNumber}`;
      }
      
      // 兼容旧的占位符格式
      if (toolKey === 'model-pose-change') {
        imagePlaceholderMap['上传姿势参考图'] = `图${imageNumber}`;
        imagePlaceholderMap['姿势参考图'] = `根据（${referenceLabel}）`;
      } else if (toolKey === 'model-tryon') {
        if (images.length === 2) {
          imagePlaceholderMap['上传模特图片'] = `图${imageNumber}`;
        } else if (images.length >= 3) {
          imagePlaceholderMap['上传下装图片'] = `图${imageNumber}`;
        }
        imagePlaceholderMap['服装图片'] = `根据（${referenceLabel}）`;
      } else if (toolKey === 'fabric-tryon') {
        imagePlaceholderMap['面料图片'] = `图${imageNumber}`;
        imagePlaceholderMap['上传面料图片'] = `图${imageNumber}`;
      } else if (toolKey === 'print-design') {
        imagePlaceholderMap['印花图案'] = `图${imageNumber}`;
        imagePlaceholderMap['上传印花图案'] = `图${imageNumber}`;
      } else {
        imagePlaceholderMap['参考图'] = `根据（${referenceLabel}）`;
      }
    } 
    // 其他参考图（第三个及以后的图片）
    else {
      if (referenceLabel) {
        const uploadPlaceholder = `上传${referenceLabel}${index}`;
        imagePlaceholderMap[uploadPlaceholder] = `图${imageNumber}`;
      }
      
      if (toolKey === 'model-tryon' && index === 2) {
        imagePlaceholderMap['上传模特图片'] = `图${imageNumber}`;
      }
      
      const refLabel = `${referenceLabel}${index}`;
      imagePlaceholderMap[`参考图${index}`] = `根据（${refLabel}）`;
    }
  });
  
  return imagePlaceholderMap;
};

/**
 * 构建所有占位符映射（包括图片占位符和用户选项）
 * @param {Object} imagePlaceholderMap - 图片占位符映射
 * @param {Object} options - 用户选项
 * @param {Object} defaultOptions - 默认选项
 * @param {Object} placeholderOptions - 占位符选项
 * @returns {Object} 所有占位符映射
 */
const buildAllPlaceholders = (imagePlaceholderMap, options, defaultOptions = {}, placeholderOptions = {}) => {
  const allPlaceholders = {};
  
  // 1. 先处理图片占位符（从图片映射中获取，这些是自动生成的）
  Object.keys(imagePlaceholderMap).forEach(key => {
    allPlaceholders[key] = imagePlaceholderMap[key];
  });
  
  // 2. 处理用户提交的选项（最高优先级，覆盖图片占位符）
  const specialMappings = {
    'prompt': '提示词',
    'ratio': '比例',
    'duration': '时长',
    'quality': '质量',
    'n': 'n'
  };
  
  Object.keys(options).forEach(key => {
    if (options[key] !== null && options[key] !== undefined && options[key] !== '') {
      let placeholderName = key;
      if (specialMappings[key]) {
        placeholderName = specialMappings[key];
      }
      
      if (Array.isArray(options[key]) && options[key].length > 0) {
        allPlaceholders[placeholderName] = options[key].join(', ');
      } else if (typeof options[key] === 'string') {
        allPlaceholders[placeholderName] = options[key];
      } else {
        allPlaceholders[placeholderName] = String(options[key]);
      }
    }
  });
  
  // 3. 处理默认选项（优先级低于用户选项）
  Object.keys(defaultOptions).forEach(key => {
    if (allPlaceholders[key] === undefined && defaultOptions[key] !== null && defaultOptions[key] !== undefined) {
      if (Array.isArray(defaultOptions[key])) {
        allPlaceholders[key] = defaultOptions[key].join(', ');
      } else {
        allPlaceholders[key] = String(defaultOptions[key]);
      }
    }
  });
  
  // 4. 处理占位符选项（兜底默认值）
  Object.keys(placeholderOptions).forEach(key => {
    if (allPlaceholders[key] === undefined && placeholderOptions[key] !== null && placeholderOptions[key] !== undefined) {
      if (Array.isArray(placeholderOptions[key])) {
        allPlaceholders[key] = placeholderOptions[key].join(', ');
      } else {
        allPlaceholders[key] = String(placeholderOptions[key]);
      }
    }
  });
  
  return allPlaceholders;
};

/**
 * 替换模板中的占位符
 * @param {string} template - 模板字符串
 * @param {Object} placeholders - 占位符映射
 * @returns {string} 替换后的字符串
 */
const replacePlaceholders = (template, placeholders) => {
  let result = template;
  
  // 支持全角和半角括号
  Object.keys(placeholders).forEach(key => {
    const value = placeholders[key];
    if (value !== null && value !== undefined) {
      // 全角括号：{占位符} 和 {{占位符}}
      const fullWidthRegex = new RegExp(`\\{${key}\\}|\\{\\{${key}\\}\\}`, 'g');
      result = result.replace(fullWidthRegex, String(value));
      
      // 半角括号：{占位符} 和 {{占位符}}
      const halfWidthRegex = new RegExp(`\\{${key}\\}|\\{\\{${key}\\}\\}`, 'g');
      result = result.replace(halfWidthRegex, String(value));
    }
  });
  
  return result;
};

/**
 * 处理提示词模板
 * @param {string} dbPromptTemplate - 数据库中的提示词模板
 * @param {string} userPrompt - 用户输入的提示词
 * @param {Object} allPlaceholders - 所有占位符映射
 * @param {Object} options - 用户选项（用于处理动态占位符）
 * @param {Object} defaultOptions - 默认选项（用于英文占位符兜底）
 * @returns {{finalPrompt: string, templatePrompt: string, userPrompt: string}}
 */
const processPromptTemplate = (dbPromptTemplate, userPrompt, allPlaceholders, options = {}, defaultOptions = {}) => {
  const hasTemplate = dbPromptTemplate && dbPromptTemplate.trim() !== '';
  let finalPrompt = '';
  let templatePrompt = '';
  
  // 英文占位符的兜底默认值（保持向后兼容）
  const englishPlaceholderDefaults = {
    product_description: '商品展示',
    product_type: '商品',
    style: '时尚',
    fabric_description: '高品质面料',
    fabric_type: '棉质',
    clothing_style: '修身',
    accessory_type: '配件',
    accessory_category: '配件',
    shoe_description: '鞋靴',
    shoe_type: '运动鞋',
    scene_description: '高级商业背景',
    scene_type: '室内',
    target_color: '目标色彩',
    target_color_name: '红色'
  };
  
  if (hasTemplate) {
    templatePrompt = dbPromptTemplate;
    
    // 合并英文占位符的兜底值到 allPlaceholders（如果需要）
    const mergedPlaceholders = { ...allPlaceholders };
    Object.keys(englishPlaceholderDefaults).forEach(key => {
      if (!mergedPlaceholders[key]) {
        mergedPlaceholders[key] = options[key] || defaultOptions[key] || englishPlaceholderDefaults[key];
      }
    });
    
    // 检查模板中是否包含"提示词"占位符
    const hasPromptPlaceholder = /｛提示词｝|\{提示词\}|｛prompt｝|\{prompt\}/.test(dbPromptTemplate);
    
    // 统一替换所有占位符（支持全角括号 ｛key｝ 和半角括号 {key}）
    Object.entries(mergedPlaceholders).forEach(([key, value]) => {
      if (value) {
        try {
          // 替换全角括号：｛key｝
          const fullWidthRegex = new RegExp(`｛${key}｝`, 'g');
          templatePrompt = templatePrompt.replace(fullWidthRegex, value);
          
          // 替换半角括号：{key}
          const halfWidthRegex = new RegExp(`\\{${key}\\}`, 'g');
          templatePrompt = templatePrompt.replace(halfWidthRegex, value);
        } catch (error) {
          // 替换占位符失败，忽略
        }
      }
    });
    
    // 处理其他未定义的占位符（从options中获取，支持全角和半角括号）
    // 这些是动态的占位符，不在配置中但在用户提交的options中
    Object.entries(options).forEach(([key, value]) => {
      if (value && typeof value === 'string' && !(key in mergedPlaceholders)) {
        try {
          // 替换全角括号：｛key｝
          const fullWidthRegex = new RegExp(`｛${key}｝`, 'g');
          templatePrompt = templatePrompt.replace(fullWidthRegex, value);
          // 替换半角括号：{key}
          const halfWidthRegex = new RegExp(`\\{${key}\\}`, 'g');
          templatePrompt = templatePrompt.replace(halfWidthRegex, value);
        } catch (error) {
          // 替换动态占位符失败，忽略
        }
      }
    });
    
    // 清理所有未替换的占位符（包括"提示词"和其他未定义的占位符）
    // 1. 清理未替换的"提示词"占位符（如果用户没有输入提示词）
    if (!userPrompt && hasPromptPlaceholder) {
      // 移除全角括号的提示词占位符：｛提示词｝
      templatePrompt = templatePrompt.replace(/｛提示词｝/g, '');
      // 移除半角括号的提示词占位符：{提示词}
      templatePrompt = templatePrompt.replace(/\{提示词\}/g, '');
    }
    
    // 2. 清理所有其他未替换的占位符（全角和半角括号格式）
    templatePrompt = templatePrompt.replace(/｛[^｝]+｝/g, ''); // 移除所有全角括号占位符
    templatePrompt = templatePrompt.replace(/\{[^}]+\}/g, ''); // 移除所有半角括号占位符
    
    // 3. 清理可能产生的多余空格和标点
    templatePrompt = templatePrompt.replace(/\s*,\s*,/g, ','); // 清理连续逗号
    templatePrompt = templatePrompt.replace(/\s*，\s*，/g, '，'); // 清理连续中文逗号
    templatePrompt = templatePrompt.replace(/,\s*$/g, ''); // 清理末尾英文逗号
    templatePrompt = templatePrompt.replace(/，\s*$/g, ''); // 清理末尾中文逗号
    templatePrompt = templatePrompt.replace(/^\s*,\s*/g, ''); // 清理开头英文逗号
    templatePrompt = templatePrompt.replace(/^\s*，\s*/g, ''); // 清理开头中文逗号
    templatePrompt = templatePrompt.replace(/\s+/g, ' '); // 将多个连续空格替换为单个空格
    templatePrompt = templatePrompt.trim();
    
    // 组装最终提示词
    if (hasPromptPlaceholder) {
      // 模板中有{提示词}占位符，已经在占位符替换时处理了，直接使用替换后的模板
      finalPrompt = templatePrompt;
    } else if (userPrompt) {
      // 模板中没有{提示词}占位符，但有用户输入，将用户输入追加到模板后面
      finalPrompt = templatePrompt ? `${templatePrompt}, ${userPrompt}` : userPrompt;
    } else {
      // 模板中没有{提示词}占位符，且用户也没有输入，只使用模板
      finalPrompt = templatePrompt;
    }
  } else {
    // 没有模板，直接使用用户输入的提示词
    if (!userPrompt) {
      throw new Error('未配置提示词模板且用户未输入提示词，无法生成图片');
    }
    finalPrompt = userPrompt;
    templatePrompt = '';
  }
  
  return { finalPrompt, templatePrompt, userPrompt };
};

module.exports = {
  buildImagePlaceholderMap,
  buildAllPlaceholders,
  replacePlaceholders,
  processPromptTemplate
};

