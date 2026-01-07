/**
 * 模板预设服务
 * 为不同平台类型提供常用的请求体结构模板
 */

const TEMPLATE_PRESETS = {
  // OpenAI兼容平台（OpenAI, AIHubMix等）
  openai_compatible: {
    image_generation: {
      name: 'OpenAI兼容 - 图像生成',
      request_struct: {
        model: '{{model}}',
        messages: [
          {
            role: 'user',
            content: '{{content}}'
          }
        ],
        temperature: '{{temperature}}'
      },
      default_headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer {key}'
      },
      common_params: ['model', 'temperature', 'max_tokens', 'top_p']
    },
    text_to_image: {
      name: 'OpenAI兼容 - 文生图',
      request_struct: {
        model: '{{model}}',
        prompt: '{{prompt}}',
        n: '{{n}}',
        size: '{{size}}',
        response_format: 'url'
      },
      default_headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer {key}'
      },
      common_params: ['model', 'prompt', 'n', 'size', 'quality', 'style']
    }
  },
  
  // Stability AI平台
  stability_ai: {
    image_generation: {
      name: 'Stability AI - 图像生成',
      request_struct: {
        text_prompts: [
          {
            text: '{{prompt}}',
            weight: 1
          }
        ],
        cfg_scale: '{{cfg_scale}}',
        width: '{{width}}',
        height: '{{height}}',
        steps: '{{steps}}',
        samples: '{{samples}}'
      },
      default_headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer {key}'
      },
      common_params: ['prompt', 'cfg_scale', 'width', 'height', 'steps', 'samples', 'style_preset']
    }
  },
  
  // Google AI平台（Gemini）
  google_ai: {
    image_generation: {
      name: 'Google AI - 图像生成',
      request_struct: {
        model: '{{model}}',
        contents: [
          {
            parts: [
              {
                text: '{{prompt}}'
              }
            ]
          }
        ],
        generationConfig: {
          temperature: '{{temperature}}',
          topK: '{{top_k}}',
          topP: '{{top_p}}'
        }
      },
      default_headers: {
        'Content-Type': 'application/json'
      },
      common_params: ['model', 'prompt', 'temperature', 'top_k', 'top_p']
    }
  },
  
  // 阿里云百炼（万相）平台
  aliyun_bailian: {
    image_generation: {
      name: '阿里云百炼 - 万相图像生成',
      request_struct: {
        model: '{{model}}',
        input: {
          prompt: '{{prompt}}',
          negative_prompt: '{{negative_prompt}}'
        },
        parameters: {
          size: '{{size}}',
          n: '{{n}}',
          seed: '{{seed}}',
          steps: '{{steps}}',
          scale: '{{scale}}'
        }
      },
      default_headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer {key}',
        'X-DashScope-Async': 'enable'
      },
      common_params: ['model', 'prompt', 'negative_prompt', 'size', 'n', 'seed', 'steps', 'scale'],
      api_docs: 'https://bailian.console.aliyun.com/?spm=5176.29597918.J_SEsSjsNv72yRuRFS2VknO.2.5f107b08z2sDe4&tab=api#/api/?type=model&url=2868981'
    },
    image_to_image: {
      name: '阿里云百炼 - 万相图生图（image-synthesis）',
      request_struct: {
        model: '{{model}}',
        input: {
          function: '{{function}}',
          prompt: '{{template_prompt}}',
          base_image_url: '{{base_image_url}}'
        },
        parameters: {
          n: '{{n}}'
        }
      },
      default_headers: {
        'Content-Type': 'application/json',
        'X-DashScope-Async': 'enable',
        'Authorization': 'Bearer {key}'
      },
      common_params: ['model', 'function', 'template_prompt', 'base_image_url', 'n'],
      api_docs: 'https://help.aliyun.com/zh/model-studio/developer-reference/api-details-9'
    },
    text_to_image: {
      name: '阿里云百炼 - 万相文生图',
      request_struct: {
        model: '{{model}}',
        input: {
          prompt: '{{prompt}}'
        },
        parameters: {
          size: '{{size}}',
          n: '{{n}}'
        }
      },
      default_headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer {key}'
      },
      common_params: ['model', 'prompt', 'size', 'n']
    }
  },
  
  // 字节跳动火山方舟（豆包）平台
  volcano_ark: {
    image_generation: {
      name: '火山方舟 - 豆包图像生成（Seedream 4.0）',
      request_struct: {
        model: '{{model}}',
        messages: [
          {
            role: 'user',
            content: '{{content}}'
          }
        ],
        parameters: {
          temperature: '{{temperature}}',
          top_p: '{{top_p}}',
          max_tokens: '{{max_tokens}}'
        }
      },
      default_headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer {key}'
      },
      common_params: ['model', 'temperature', 'top_p', 'max_tokens'],
      api_docs: 'https://www.volcengine.com/docs/82379/1824121?lang=zh'
    },
    text_to_image: {
      name: '火山方舟 - 豆包文生图（Seedream 4.0）',
      request_struct: {
        model: '{{model}}',
        prompt: '{{prompt}}',
        parameters: {
          width: '{{width}}',
          height: '{{height}}',
          num_images: '{{num_images}}',
          seed: '{{seed}}'
        }
      },
      default_headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer {key}'
      },
      common_params: ['model', 'prompt', 'width', 'height', 'num_images', 'seed'],
      api_docs: 'https://www.volcengine.com/docs/82379/1824121?lang=zh'
    }
  },
  
  // 自定义平台
  custom: {
    image_generation: {
      name: '自定义平台 - 图像生成',
      request_struct: {},
      default_headers: {},
      common_params: []
    }
  }
};

/**
 * 根据平台类型和模型类型获取模板预设
 * @param {String} platformType - 平台类型
 * @param {String} modelType - 模型类型
 * @returns {Object|null} 模板预设对象
 */
function getTemplatePreset(platformType, modelType) {
  const platform = TEMPLATE_PRESETS[platformType];
  if (!platform) {
    return null;
  }
  
  const preset = platform[modelType];
  if (!preset) {
    // 如果没有找到对应的模型类型，尝试使用 image_generation 作为默认
    return platform.image_generation || null;
  }
  
  return preset;
}

/**
 * 获取所有支持的平台类型
 * @returns {Array} 平台类型列表
 */
function getSupportedPlatformTypes() {
  return Object.keys(TEMPLATE_PRESETS);
}

/**
 * 获取平台类型的所有模型类型
 * @param {String} platformType - 平台类型
 * @returns {Array} 模型类型列表
 */
function getModelTypesForPlatform(platformType) {
  const platform = TEMPLATE_PRESETS[platformType];
  if (!platform) {
    return [];
  }
  
  return Object.keys(platform);
}

module.exports = {
  TEMPLATE_PRESETS,
  getTemplatePreset,
  getSupportedPlatformTypes,
  getModelTypesForPlatform
};

