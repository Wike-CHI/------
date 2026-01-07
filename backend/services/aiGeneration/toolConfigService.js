/**
 * 工具配置服务模块
 * 处理工具和模型配置的获取
 */

const AITool = require('../../models/AiTool');
const ToolModelBinding = require('../../models/ToolModelBinding');
const logger = require('../../utils/logger');
const { AppError, ERROR_CODES } = require('../../utils/errorHandler');
const { isProduction, isDebugMode, DEFAULT_API_TIMEOUT_MS } = require('./constants');

/**
 * 确保工具记录存在
 * @param {string} toolKey - 工具标识
 * @returns {Promise<Object>} 工具文档
 */
const ensureAiToolRecord = async (toolKey) => {
  const tool = await AITool.findOne({ identifier: toolKey })
    .select('_id identifier name config enabled prompt_template')
    .lean();
  
  if (!tool) {
    throw new AppError(`工具 ${toolKey} 不存在，请先在管理后台创建该工具并配置HTTP API`, 404, ERROR_CODES.NOT_FOUND);
  }

  return tool;
};

/**
 * 获取工具的模型配置（优先使用绑定的模型配置）
 * @param {Object} toolDoc - 工具文档
 * @param {String} quality - 质量级别（可选，向后兼容，如：'标准版', '高清版'）
 * @param {Object} options - 前端传递的选项参数（可选，用于参数条件匹配）
 * @returns {Object} 包含工具配置和模型配置的对象
 */
const getToolModelConfig = async (toolDoc, quality = null, options = {}) => {
  if (!toolDoc || !toolDoc._id) {
    return { tool: toolDoc, model: null, binding: null };
  }

  try {
    let binding = null;
    
    // 辅助函数：根据字段名获取可能的中文键名（向后兼容）
    const getChineseFieldName = (field) => {
      const fieldMap = {
        'quality': '质量',
        'imageQuality': '图片质量',
        'resolution': '分辨率',
        'videoResolution': '视频分辨率',
        'duration': '时长',
        'videoDuration': '视频时长'
      };
      return fieldMap[field] || field;
    };
    
    // 优先使用 quality_version 匹配（直接关联标准版或高清版）
    if (options && typeof options === 'object' && Object.keys(options).length > 0) {
      let qualityValue = null;
      const qualityFields = ['quality', '质量', '标准版', '高清版', 'quality_hd', 'quality_stable', 'quality_standard'];
      for (const field of qualityFields) {
        if (options[field] !== undefined && options[field] !== null) {
          qualityValue = String(options[field]);
          if (qualityValue === '标准版' || qualityValue === '高清版') {
            break;
          }
        }
      }
      
      // 如果找到了质量值，尝试匹配 quality_version
      if (qualityValue === '标准版' || qualityValue === '高清版') {
        const allBindings = await ToolModelBinding.find({
          tool_id: toolDoc._id,
          enabled: true,
          quality_version: qualityValue
        })
        .populate('model_id')
        .lean()
        .sort({ is_default: -1, created_at: -1 });
        
        if (allBindings.length > 0) {
          binding = allBindings[0];
          if (!isProduction || isDebugMode) {
            logger.log(`✅ [模型选择] 工具 "${toolDoc.identifier}" 匹配到质量版本 "${qualityValue}" 的模型绑定:`, {
              bindingId: binding._id,
              modelId: binding.model_id?._id,
              modelName: binding.model_id?.name,
              isDefault: binding.is_default,
              totalMatches: allBindings.length
            });
          }
        }
      }
    }
    
    // 向后兼容：如果使用 quality_version 没有找到匹配，尝试使用旧的 param_conditions
    if (!binding || !binding.model_id) {
      const allBindings = await ToolModelBinding.find({
        tool_id: toolDoc._id,
        enabled: true,
        param_conditions: { $exists: true, $ne: [], $size: { $gt: 0 } }
      })
      .populate('model_id')
      .lean()
      .sort({ is_default: -1, created_at: -1 });
      
      for (const b of allBindings) {
        if (!b.model_id || !b.param_conditions || b.param_conditions.length === 0) {
          continue;
        }
        
        const bindingConditions = b.param_conditions || [];
        let matchesAll = true;
        
        for (const condition of bindingConditions) {
          const { tool_field, param_value } = condition;
          
          if (!tool_field || !param_value) {
            continue;
          }
          
          const fieldValue = options[tool_field] || options[getChineseFieldName(tool_field)];
          
          if (!fieldValue || String(fieldValue) !== String(param_value)) {
            matchesAll = false;
            break;
          }
        }
        
        if (matchesAll && bindingConditions.length > 0) {
          binding = b;
          if (!isProduction || isDebugMode) {
            logger.log(`✅ [模型选择] 工具 "${toolDoc.identifier}" 通过 param_conditions 匹配到模型绑定:`, {
              bindingId: binding._id,
              modelId: binding.model_id?._id,
              modelName: binding.model_id?.name,
              conditions: bindingConditions
            });
          }
          break;
        }
      }
    }
    
    // 如果没有找到匹配的绑定，使用默认模型绑定
    if (!binding || !binding.model_id) {
      binding = await ToolModelBinding.findOne({
        tool_id: toolDoc._id,
        is_default: true,
        enabled: true
      })
      .populate('model_id')
      .lean()
      .sort({ created_at: -1 });
      
      if (binding) {
        if (!isProduction || isDebugMode) {
          logger.log(`✅ [模型选择] 工具 "${toolDoc.identifier}" 使用默认模型绑定:`, {
            bindingId: binding._id,
            modelId: binding.model_id?._id,
            modelName: binding.model_id?.name
          });
        }
      }
    }

    if (binding && binding.model_id) {
      const model = binding.model_id;
      const apiKeyId = model.api_config?.api_key_id;
      
      let apiConfig;
      
      if (binding.custom_http_config && binding.custom_http_config.endpoint) {
        apiConfig = {
          endpoint: binding.custom_http_config.endpoint,
          method: binding.custom_http_config.method || model.api_config?.method || 'POST',
          headers: {
            ...(model.api_config?.headers || {}),
            ...(binding.custom_http_config.headers || {})
          },
          timeout: binding.custom_http_config.timeout || model.api_config?.timeout || model.timeout || DEFAULT_API_TIMEOUT_MS,
          request_struct: binding.custom_http_config.request_struct || model.request_struct,
          api_key_id: apiKeyId
        };
      } else {
        apiConfig = {
          endpoint: binding.http_config_override?.endpoint || model.api_config?.endpoint,
          method: binding.http_config_override?.method || model.api_config?.method || 'POST',
          headers: {
            ...(model.api_config?.headers || {}),
            ...(binding.http_config_override?.headers || {})
          },
          timeout: binding.http_config_override?.timeout || model.api_config?.timeout || model.timeout || DEFAULT_API_TIMEOUT_MS,
          request_struct: binding.http_config_override?.request_struct_override || model.request_struct,
          api_key_id: apiKeyId
        };
      }

      if (!apiConfig.endpoint || typeof apiConfig.endpoint !== 'string' || apiConfig.endpoint.trim() === '') {
        throw new Error(`模型 ${model.name} (${model.identifier}) 的 API endpoint 未配置，请在"AI模型管理"中配置模型的 API endpoint`);
      }

      return {
        tool: toolDoc,
        model: model,
        binding: binding,
        apiConfig: apiConfig,
        requestStruct: binding.custom_http_config?.request_struct || 
                      binding.http_config_override?.request_struct_override || 
                      model.request_struct,
        responseMapping: model.response_mapping,
        paramMapping: binding.custom_params || model.image_params?.param_mapping || [],
        toolToStandardParamMapping: binding.tool_to_standard_param_mapping || []
      };
    }
  } catch (error) {
    logger.error('❌ [模型配置获取失败] 详细信息:', {
      toolId: toolDoc._id,
      toolIdentifier: toolDoc.identifier,
      quality: quality,
      options: JSON.stringify(options),
      errorMessage: error.message,
      errorStack: error.stack
    });
    throw new Error(`工具 "${toolDoc.identifier || toolDoc._id}" 获取模型配置失败: ${error.message}`);
  }

  logger.error('❌ [模型配置获取失败] 工具未绑定模型:', {
    toolId: toolDoc._id,
    toolIdentifier: toolDoc.identifier,
    quality: quality,
    options: JSON.stringify(options)
  });
  throw new Error(`工具 "${toolDoc.identifier || toolDoc._id}" 未绑定模型，请在"模型管理"标签页中绑定模型`);
};

module.exports = {
  ensureAiToolRecord,
  getToolModelConfig
};

