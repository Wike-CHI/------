/**
 * 平台配置映射
 * 建立「平台URL → 密钥字段名 + 请求头格式」的映射
 * 
 * 使用方式：
 * 1. 根据 API endpoint URL 识别平台
 * 2. 从环境变量读取对应的密钥（PLATFORM_XXX_KEY）
 * 3. 按照平台要求的格式组装请求头
 */

const platformConfig = {
  // OpenRouter 平台
  // 请求头格式：Authorization: Bearer <密钥>
  'openrouter.ai': {
    envKey: 'PLATFORM_OPENROUTER_KEY',
    headerFormat: {
      type: 'bearer',
      headerName: 'Authorization',
      template: 'Bearer {key}'
    }
  },
  
  // AIHubMix 平台（标准 OpenAI 兼容格式）
  // 请求头格式：Authorization: Bearer <密钥>
  'aihubmix.com': {
    envKey: 'PLATFORM_AIHUBMIX_KEY',
    headerFormat: {
      type: 'bearer',
      headerName: 'Authorization',
      template: 'Bearer {key}'
    }
  },
  
  // Gemini 原生 API（通过 AIHubMix）
  // 请求头格式：x-goog-api-key: <密钥>
  // 端点格式：https://aihubmix.com/gemini/v1beta/models/...
  'gemini-api': {
    envKey: 'PLATFORM_AIHUBMIX_KEY',
    headerFormat: {
      type: 'custom',
      headerName: 'x-goog-api-key',
      template: '{key}'
    },
    // 路径匹配规则：包含 /gemini/v1beta/
    pathPattern: /\/gemini\/v1beta\//
  },
  
  // 字节跳动火山方舟平台
  // 请求头格式：Authorization: Bearer <密钥>
  'ark.cn-beijing.volces.com': {
    envKey: 'PLATFORM_BYTEANCE_KEY',
    headerFormat: {
      type: 'bearer',
      headerName: 'Authorization',
      template: 'Bearer {key}'
    }
  },
  'volces.com': {
    envKey: 'PLATFORM_BYTEANCE_KEY',
    headerFormat: {
      type: 'bearer',
      headerName: 'Authorization',
      template: 'Bearer {key}'
    }
  },
  
  // 阿里云万相平台
  // 请求头格式：
  //   - Authorization: Bearer <密钥>
  //   - X-DashScope-Async: enable
  // 图片格式：需要完整Data URL格式（data:image/jpeg;base64,xxx）
  'dashscope.aliyuncs.com': {
    envKey: 'PLATFORM_ALIYUN_KEY',
    headerFormat: {
      type: 'bearer',
      headerName: 'Authorization',
      template: 'Bearer {key}'
    },
    // 额外的请求头（除了Authorization之外）
    extraHeaders: {
      'X-DashScope-Async': 'enable'
    },
    // 图片格式转换函数：将base64转换为完整Data URL格式
    transformImages: (images) => {
      if (!Array.isArray(images)) {
        return images;
      }
      return images.map((image) => {
        // 如果已经是完整Data URL格式，直接返回
        if (typeof image === 'string' && image.startsWith('data:')) {
          return image;
        }
        // 如果是对象，提取base64和mimeType
        if (typeof image === 'object' && image !== null) {
          const base64 = image.data || image.base64 || image;
          const mimeType = image.mime_type || 'image/jpeg';
          if (typeof base64 === 'string' && base64.length > 0) {
            return `data:${mimeType};base64,${base64}`;
          }
        }
        // 如果是纯base64字符串，添加Data URL前缀
        if (typeof image === 'string' && image.length > 0 && !image.startsWith('data:')) {
          return `data:image/jpeg;base64,${image}`;
        }
        return image;
      });
    }
  }
};

/**
 * 根据 API endpoint URL 识别平台
 * @param {string} endpoint - API endpoint URL
 * @returns {Object|null} 平台配置对象，如果未找到则返回 null
 */
function identifyPlatform(endpoint) {
  if (!endpoint || typeof endpoint !== 'string') {
    return null;
  }
  
  try {
    const url = new URL(endpoint);
    const hostname = url.hostname.toLowerCase();
    const pathname = url.pathname;
    
    // 优先检查路径匹配（用于识别 Gemini API 等特殊路径）
    for (const [platformKey, config] of Object.entries(platformConfig)) {
      if (config.pathPattern && config.pathPattern.test(pathname)) {
        return {
          ...config,
          platform: platformKey
        };
      }
    }
    
    // 精确匹配主机名
    if (platformConfig[hostname]) {
      return {
        ...platformConfig[hostname],
        platform: hostname
      };
    }
    
    // 部分匹配（支持子域名）
    for (const [platformKey, config] of Object.entries(platformConfig)) {
      // 跳过有 pathPattern 的配置（已经在上面处理过了）
      if (config.pathPattern) {
        continue;
      }
      if (hostname.includes(platformKey) || hostname.endsWith('.' + platformKey)) {
        return {
          ...config,
          platform: platformKey
        };
      }
    }
    
    return null;
  } catch (error) {
    return null;
  }
}

/**
 * 从环境变量获取平台密钥
 * @param {string} envKey - 环境变量键名
 * @returns {string|null} 密钥值，如果未设置则返回 null
 */
function getPlatformKey(envKey) {
  if (!envKey) {
    return null;
  }
  
  const key = process.env[envKey];
  if (!key || key.trim() === '') {
    return null;
  }
  
  return key.trim();
}

/**
 * 根据平台配置组装请求头
 * @param {string} endpoint - API endpoint URL
 * @param {string} apiKey - API密钥（可选，如果提供则优先使用，否则从环境变量读取）
 * @returns {Object} 请求头对象
 */
function buildPlatformHeaders(endpoint, apiKey = null) {
  const platform = identifyPlatform(endpoint);
  
  if (!platform) {
    // 如果无法识别平台，返回空对象（使用默认配置）
    return {};
  }
  
  // 如果提供了 apiKey 参数，优先使用；否则从环境变量读取
  const key = apiKey || getPlatformKey(platform.envKey);
  
  if (!key) {
    return {};
  }
  
  // 验证密钥格式（不能为空字符串或只有空格）
  if (typeof key !== 'string' || key.trim() === '') {
    return {};
  }
  
  const headerFormat = platform.headerFormat;
  const headerValue = headerFormat.template.replace('{key}', key);
  
  // 构建请求头对象
  const headers = {
    [headerFormat.headerName]: headerValue
  };
  
  // 如果有额外的请求头配置，添加到headers中
  if (platform.extraHeaders && typeof platform.extraHeaders === 'object') {
    Object.assign(headers, platform.extraHeaders);
  }
  
  return headers;
}

/**
 * 获取平台密钥（用于其他用途）
 * @param {string} endpoint - API endpoint URL
 * @returns {string|null} 密钥值
 */
function getPlatformKeyByEndpoint(endpoint) {
  const platform = identifyPlatform(endpoint);
  if (!platform) {
    return null;
  }
  
  return getPlatformKey(platform.envKey);
}

/**
 * 根据平台配置转换图片格式
 * @param {string} endpoint - API endpoint URL
 * @param {Array} images - 图片数组（可以是base64字符串或对象）
 * @returns {Array} 转换后的图片数组
 */
function transformImagesByPlatform(endpoint, images) {
  if (!images || !Array.isArray(images)) {
    return images;
  }
  
  const platform = identifyPlatform(endpoint);
  if (!platform || !platform.transformImages) {
    // 如果没有平台配置或没有转换函数，直接返回原数组
    return images;
  }
  
  return platform.transformImages(images);
}

module.exports = {
  platformConfig,
  identifyPlatform,
  getPlatformKey,
  buildPlatformHeaders,
  getPlatformKeyByEndpoint,
  transformImagesByPlatform
};

