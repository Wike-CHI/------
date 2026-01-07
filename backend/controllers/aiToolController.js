const AITool = require('../models/AiTool');
const ToolModelBinding = require('../models/ToolModelBinding');
const { newTools } = require('../services/new-tools');
const AIGeneration = require('../models/AIGeneration');
const mongoose = require('mongoose');
const CacheService = require('../services/cacheService');
const fs = require('fs').promises;
const path = require('path');
const logger = require('../utils/logger');
const { safeMap } = require('../utils/safeHelpers');

// 工具默认配置（仅保留不在 newTools 中的工具作为后备）
// 注意：大部分工具的默认配置已迁移到 services/new-tools.js
// 此处仅保留 ai-video 作为后备，因为它尚未添加到 newTools 中
const toolDefaultConfig = {
  'ai-video': {
    name: 'AI视频',
    description: '生成AI视频内容',
    credit_cost: 30,
    prompt_template: 'Generate AI video content, smooth motion, high quality, professional cinematography',
    negative_prompt: 'blurry, low quality, jittery motion, artifacts'
  }
};

// 获取工具默认值
function getToolDefaults(identifier) {
  try {
    if (!identifier) {
      logger.warn('⚠️ getToolDefaults: identifier为空');
      return {
        name: '',
        description: '',
        credit_cost: 0,
        prompt_template: '',
        negative_prompt: ''
      };
    }
    
    // 优先从 newTools 获取（newTools 是数组，需要查找）
    if (newTools && Array.isArray(newTools)) {
      const tool = newTools.find(t => t && t.identifier === identifier);
      if (tool) {
        // newTools 中的工具配置已完整，直接使用，无需 toolDefaultConfig 作为后备
        return {
          name: tool.name || '',
          description: tool.description || '',
          credit_cost: tool.credit_cost || 0,
          prompt_template: tool.prompt_template || '',
          negative_prompt: tool.negative_prompt || ''
        };
      }
    } else if (newTools && typeof newTools === 'object' && newTools[identifier]) {
      // 如果 newTools 是对象（向后兼容）
      const tool = newTools[identifier];
      return {
        name: tool.name || '',
        description: tool.description || '',
        credit_cost: tool.credit_cost || 0,
        prompt_template: tool.prompt_template || '',
        negative_prompt: tool.negative_prompt || ''
      };
    }
    
    // 从 toolDefaultConfig 获取
    if (toolDefaultConfig[identifier]) {
      return toolDefaultConfig[identifier];
    }
    
    // 如果都没有，返回空默认值
    return {
      name: '',
      description: '',
      credit_cost: 0,
      prompt_template: '',
      negative_prompt: ''
    };
  } catch (error) {
    logger.error('❌ getToolDefaults 错误:', error);
    logger.error('错误堆栈:', error.stack);
    return {
      name: '',
      description: '',
      credit_cost: 0,
      prompt_template: '',
      negative_prompt: ''
    };
  }
}

// 辅助函数：按sort_order排序工具（数值越小越靠前，相同则按identifier字母顺序）
function sortToolsByOrder(tools) {
  return tools.sort((a, b) => {
    const sortOrderA = a.config?.sort_order ?? a._sortOrder ?? Number.MAX_SAFE_INTEGER;
    const sortOrderB = b.config?.sort_order ?? b._sortOrder ?? Number.MAX_SAFE_INTEGER;
    
    // 首先按sort_order排序
    if (sortOrderA !== sortOrderB) {
      return sortOrderA - sortOrderB;
    }
    
    // 如果sort_order相同，按identifier或id字母顺序排序
    const idA = a.identifier || a.id || '';
    const idB = b.identifier || b.id || '';
    return idA.localeCompare(idB);
  });
}

// 辅助函数：设置无缓存响应头
function setNoCacheHeaders(res) {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');
}

// 辅助函数：设置公共缓存响应头
function setPublicCacheHeaders(res, maxAge = 300) {
  res.set('Cache-Control', `public, max-age=${maxAge}, s-maxage=${maxAge * 2}`);
}

// 辅助函数：查找工具（通过ID或identifier）
async function findToolByIdOrIdentifier(id) {
  let tool = null;
  if (isValidObjectId(id)) {
    tool = await AITool.findById(id);
  }
  if (!tool) {
    tool = await AITool.findOne({ identifier: id });
  }
  return tool;
}

// 辅助函数：验证是否为有效的ObjectId
function isValidObjectId(id) {
  return id && typeof id === 'string' && /^[0-9a-fA-F]{24}$/.test(id);
}

// 辅助函数：格式化和排序工具列表
function formatAndSortTools(tools) {
  const formattedTools = tools.map(formatToolForFrontend);
  sortToolsByOrder(formattedTools);
  formattedTools.forEach(tool => {
    if (tool._sortOrder !== undefined) {
      delete tool._sortOrder;
    }
  });
  return formattedTools;
}

// 辅助函数：格式化工具数据供前端使用
function formatToolForFrontend(tool) {
  const workflow = tool.config?.workflow || {};
  return {
    id: tool.identifier,
    name: tool.name,
    description: tool.description,
    creditCost: tool.credit_cost,
    navSection: tool.nav_section || 'product',
    requiresReference: workflow.require_reference || false,
    requiresPromptInput: workflow.requires_prompt || false,
    workflow: workflow,
    showColorPicker: workflow.show_color_picker || false,
    showScenePicker: workflow.show_scene_picker || false,
    _sortOrder: tool.config?.sort_order ?? Number.MAX_SAFE_INTEGER // 临时字段用于排序
  };
}

// 辅助函数：验证工具更新数据
function validateToolUpdateData(id, updateData) {
  if (!id) {
    return { valid: false, error: { success: false, message: '工具ID不能为空', statusCode: 400 } };
  }
  
  if (!isValidObjectId(id)) {
    logger.error('❌ 无效的ID格式:', id);
    return { valid: false, error: { success: false, message: '无效的工具ID格式', details: { id }, statusCode: 400 } };
  }
  
  // 移除不可更新的字段
  delete updateData._id;
  delete updateData.created_at;
  delete updateData.updated_at;
  
  // 移除已删除的字段（如果存在）
  delete updateData.type;
  delete updateData.category;
  
  // 移除废弃的 api_key 字段
  if (updateData.hasOwnProperty('api_key')) {
    logger.warn(`⚠️ 工具配置中的 api_key 已废弃，请使用模型配置中的 API 密钥`);
    delete updateData.api_key;
  }
  
  return { valid: true };
}

// 辅助函数：验证工具启用时的提示词模板
function validateToolEnablement(currentTool, updateData) {
  const willBeEnabled = updateData.enabled === true || 
                        (updateData.enabled === undefined && currentTool.enabled === true);
  
  if (!willBeEnabled) {
    return { valid: true };
  }
  
  // 确定要使用的提示词模板
  let promptTemplate = null;
  
  if (updateData.prompt_template !== undefined) {
    promptTemplate = updateData.prompt_template && updateData.prompt_template.trim() 
      ? updateData.prompt_template.trim() 
      : null;
  } else {
    promptTemplate = currentTool.prompt_template && currentTool.prompt_template.trim()
      ? currentTool.prompt_template.trim()
      : null;
  }
  
  if (!promptTemplate || promptTemplate.trim() === '') {
    logger.error('❌ 后端验证失败：启用的工具缺少提示词模板');
    return {
      valid: false,
      error: {
        success: false,
        message: '无法启用工具：缺少提示词模板。请先配置 prompt_template 字段后再启用工具',
        statusCode: 400
      }
    };
  }
  
  return { valid: true };
}

// 辅助函数：处理占位图更新
async function handlePlaceholderImageUpdate(currentTool, updateData) {
  // 检查占位图URL是否发生变化
  const currentPlaceholderUrl = currentTool.config?.placeholder_image_url || currentTool.placeholder_image_url || '';
  const newPlaceholderUrl = updateData.config?.placeholder_image_url || '';
  
  // 如果占位图URL发生变化，且旧URL存在，需要删除旧图片
  if (currentPlaceholderUrl && newPlaceholderUrl !== currentPlaceholderUrl) {
    await deletePlaceholderImage(currentPlaceholderUrl);
  }
  
  // 如果前端明确传递了 old_placeholder_image_url，也处理它（兼容旧逻辑）
  if (updateData.config && updateData.config.old_placeholder_image_url) {
    await deletePlaceholderImage(updateData.config.old_placeholder_image_url);
    // 从config中移除old_placeholder_image_url，不保存到数据库
    delete updateData.config.old_placeholder_image_url;
  }
}

// 辅助函数：处理排序值冲突
async function handleSortOrderConflict(toolId, newSortOrder, currentSortOrder) {
  if (newSortOrder === undefined || newSortOrder === null || newSortOrder === currentSortOrder) {
    return; // 无需处理
  }
  
  const sortOrder = Number(newSortOrder);
  const currentOrder = currentSortOrder;
  
  // 查找使用相同排序值的其他工具
  const conflictingTool = await AITool.findOne({
    _id: { $ne: toolId },
    'config.sort_order': sortOrder
  });
  
  if (conflictingTool) {
    // 如果存在冲突，交换两个工具的排序值
    const swapSortOrder = currentOrder !== undefined && currentOrder !== null 
      ? currentOrder 
      : sortOrder + 1;
    
    // 更新冲突工具的排序值
    await AITool.findByIdAndUpdate(
      conflictingTool._id,
      { $set: { 'config.sort_order': swapSortOrder } },
      { new: true }
    );
  }
}

// 辅助函数：合并工具配置
function mergeToolConfig(currentConfig, updateConfig) {
  if (!updateConfig || typeof updateConfig !== 'object') {
    return currentConfig || {};
  }
  
  const current = currentConfig || {};
  
  // 合并基础配置
  const merged = {
    ...current,
    ...updateConfig
  };
  
  // 确保嵌套对象也被正确合并（如 response_mapping）
  if (updateConfig.response_mapping && current.response_mapping) {
    merged.response_mapping = {
      ...current.response_mapping,
      ...updateConfig.response_mapping
    };
  }
  
  // 确保 workflow 对象也被正确合并
  if (updateConfig.workflow || current.workflow) {
    merged.workflow = {
      ...(current.workflow || {}),
      ...(updateConfig.workflow || {})
    };
    
    // 处理 quality_selector_visible
    if (updateConfig.workflow?.quality_selector_visible !== undefined) {
      merged.workflow.quality_selector_visible = Boolean(updateConfig.workflow.quality_selector_visible);
    } else if (current.workflow?.quality_selector_visible !== undefined) {
      merged.workflow.quality_selector_visible = Boolean(current.workflow.quality_selector_visible);
    } else {
      merged.workflow.quality_selector_visible = true;
    }
    
    // 处理 image_count_selector_visible
    if (updateConfig.workflow?.image_count_selector_visible !== undefined) {
      merged.workflow.image_count_selector_visible = Boolean(updateConfig.workflow.image_count_selector_visible);
    } else if (current.workflow?.image_count_selector_visible !== undefined) {
      merged.workflow.image_count_selector_visible = Boolean(current.workflow.image_count_selector_visible);
    } else {
      merged.workflow.image_count_selector_visible = true;
    }
  } else {
    // 如果 workflow 对象不存在，创建一个默认的
    merged.workflow = {
      quality_selector_visible: true,
      image_count_selector_visible: true
    };
  }
  
  return merged;
}

// 辅助函数：验证工具保存结果
function validateToolSaveResult(savedTool, updateData) {
  const fieldChecks = [];
  
  // 验证基本字段
  if (updateData.name && savedTool.name !== updateData.name) {
    fieldChecks.push(`❌ 警告：name 未正确保存 (期望: ${updateData.name}, 实际: ${savedTool.name})`);
  }
  if (updateData.description !== undefined && savedTool.description !== updateData.description) {
    fieldChecks.push(`❌ 警告：description 未正确保存 (期望: ${updateData.description}, 实际: ${savedTool.description})`);
  }
  if (updateData.prompt_template !== undefined && savedTool.prompt_template !== updateData.prompt_template) {
    fieldChecks.push(`❌ 警告：prompt_template 未正确保存`);
  }
  if (updateData.negative_prompt !== undefined && savedTool.negative_prompt !== updateData.negative_prompt) {
    fieldChecks.push(`❌ 警告：negative_prompt 未正确保存`);
  }
  if (updateData.credit_cost !== undefined && savedTool.credit_cost !== updateData.credit_cost) {
    fieldChecks.push(`❌ 警告：credit_cost 未正确保存 (期望: ${updateData.credit_cost}, 实际: ${savedTool.credit_cost})`);
  }
  if (updateData.enabled !== undefined && savedTool.enabled !== updateData.enabled) {
    fieldChecks.push(`❌ 警告：enabled 未正确保存 (期望: ${updateData.enabled}, 实际: ${savedTool.enabled})`);
  }
  
  // 验证配置字段
  if (updateData.config?.request_struct && !savedTool.config?.request_struct) {
    fieldChecks.push('❌ 警告：request_struct 未正确保存到数据库');
  }
  if (updateData.config?.extra_params_mapping && !savedTool.config?.extra_params_mapping) {
    fieldChecks.push('❌ 警告：extra_params_mapping 未正确保存到数据库');
  }
  if (updateData.config?.response_mapping && !savedTool.config?.response_mapping) {
    fieldChecks.push('❌ 警告：response_mapping 未正确保存到数据库');
  }
  if (updateData.config?.placeholder_image_url !== undefined && savedTool.config?.placeholder_image_url !== updateData.config?.placeholder_image_url) {
    fieldChecks.push('❌ 警告：placeholder_image_url 未正确保存到数据库');
  }
  
  if (fieldChecks.length > 0) {
    logger.error('❌ 数据保存验证失败，以下字段未正确保存:');
    fieldChecks.forEach(check => logger.error(`   ${check}`));
  }
}

// 辅助函数：清除工具相关缓存
async function invalidateToolCache(toolId, clearList = true) {
  try {
    await CacheService.invalidateToolDetail(toolId);
    if (clearList) {
      // 也清除工具列表缓存，因为列表可能包含工具的基本信息
      await CacheService.invalidateToolsList();
    }
  } catch (cacheError) {
    logger.warn('⚠️ 清除缓存失败（不影响数据保存）:', cacheError);
  }
}

// 辅助函数：获取文件路径（从URL或相对路径）
function getFilePathFromUrl(url) {
  if (!url) return null;
  
  // 处理相对路径（如 /uploads/...）
  if (url.startsWith('/')) {
    if (process.env.NODE_ENV === 'production') {
      return path.join('/www/wwwroot/naodong-backend', url);
    }
    return path.join(__dirname, '..', url);
  }
  
  // 处理完整URL（如 http://... 或 https://...）
  if (url.startsWith('http://') || url.startsWith('https://')) {
    try {
      const urlObj = new URL(url);
      const relativePath = urlObj.pathname;
      if (relativePath.startsWith('/uploads/')) {
        if (process.env.NODE_ENV === 'production') {
          return path.join('/www/wwwroot/naodong-backend', relativePath);
        }
        return path.join(__dirname, '..', relativePath);
      }
    } catch (urlError) {
      logger.warn(`⚠️ 解析URL失败: ${urlError.message}`);
      return null;
    }
  }
  
  return null;
}

// 辅助函数：删除旧占位图文件
async function deletePlaceholderImage(oldImageUrl) {
  if (!oldImageUrl) return;
  
  try {
    const filePath = getFilePathFromUrl(oldImageUrl);
    if (filePath) {
      try {
        await fs.access(filePath);
        await fs.unlink(filePath);
      } catch (unlinkError) {
        if (unlinkError.code !== 'ENOENT') {
          logger.warn(`⚠️ 删除旧占位图文件失败: ${unlinkError.message}`);
        }
      }
    }
  } catch (error) {
    logger.warn(`⚠️ 处理旧占位图删除时出错: ${error.message}`);
  }
}

// 填充工具数据（确保所有字段都有值）
function enrichToolData(tool) {
  if (!tool) return tool;
  
  try {
    const toolObj = tool.toObject ? tool.toObject() : tool;
    const identifier = toolObj.identifier;
    
    // 如果identifier不存在，直接返回原始对象
    if (!identifier) {
      logger.warn('工具缺少identifier字段:', toolObj._id || toolObj.id);
      return toolObj;
    }
    
    const defaults = getToolDefaults(identifier);
    
    // 辅助函数：如果值为 null、undefined 或空字符串，使用默认值；否则保留原值
    const getValue = (value, defaultValue) => {
      if (value === null || value === undefined || value === '') {
        return defaultValue;
      }
      return value;
    };
    
    // 特殊处理 negative_prompt：如果值为 null，保持 null（表示用户明确清空了）；如果为 undefined 或空字符串，使用默认值
    const getNegativePrompt = (value, defaultValue) => {
      if (value === null) {
        // 明确为 null，保持 null（用户已清空）
        return null;
      }
      if (value === undefined || value === '') {
        // undefined 或空字符串，使用默认值
        return defaultValue;
      }
      // 有值，保留原值
      return value;
    };
    
    // 确保 config 对象存在
    const config = toolObj.config || {};
    
    // 确保 workflow 对象存在，并保留所有字段
    const workflow = config.workflow || {};
    const enrichedWorkflow = {
      ...workflow,
      // 直接使用数据库中的值，如果不存在则默认为 true（显示）
      quality_selector_visible: workflow.quality_selector_visible !== undefined 
        ? Boolean(workflow.quality_selector_visible)
        : true,
      image_count_selector_visible: workflow.image_count_selector_visible !== undefined 
        ? Boolean(workflow.image_count_selector_visible)
        : true,
      // 支持的质量级别（1K, 2K, 4K）- 如果为空数组或未定义，前端默认全部支持
      supported_qualities: Array.isArray(workflow.supported_qualities) && workflow.supported_qualities.length > 0
        ? workflow.supported_qualities
        : undefined,
      // 支持的生成张数（1-4张）- 如果为空数组或未定义，前端默认全部支持
      supported_counts: Array.isArray(workflow.supported_counts) && workflow.supported_counts.length > 0
        ? workflow.supported_counts
        : undefined
    };
    
    const enriched = {
      ...toolObj,
      name: getValue(toolObj.name, defaults.name),
      description: getValue(toolObj.description, defaults.description),
      credit_cost: getValue(toolObj.credit_cost, defaults.credit_cost),
      prompt_template: getValue(toolObj.prompt_template, defaults.prompt_template),
      negative_prompt: getNegativePrompt(toolObj.negative_prompt, defaults.negative_prompt),
      // 确保 config 对象被正确保留（保留所有字段，包括新增的HTTP API配置字段）
      config: (() => {
        // 清理旧的质量积分配置（1K/2K/4K），只保留标准版/高清版
        const cleanedConfig = { ...config };
        if (cleanedConfig.quality_credits) {
          const cleanedQualityCredits = {};
          if (cleanedConfig.quality_credits['标准版'] !== undefined) {
            cleanedQualityCredits['标准版'] = cleanedConfig.quality_credits['标准版'];
          }
          if (cleanedConfig.quality_credits['高清版'] !== undefined) {
            cleanedQualityCredits['高清版'] = cleanedConfig.quality_credits['高清版'];
          }
          // 移除旧的1K/2K/4K配置
          if (cleanedConfig.quality_credits['1K'] !== undefined) {
            delete cleanedConfig.quality_credits['1K'];
          }
          if (cleanedConfig.quality_credits['2K'] !== undefined) {
            delete cleanedConfig.quality_credits['2K'];
          }
          if (cleanedConfig.quality_credits['4K'] !== undefined) {
            delete cleanedConfig.quality_credits['4K'];
          }
          cleanedConfig.quality_credits = cleanedQualityCredits;
        }
        
        return {
          ...cleanedConfig, // 先展开所有原有配置，这样所有字段都会被保留
          // 确保 workflow 对象被正确保留，包括所有新字段（放在 ...config 之后，确保不会被覆盖）
          workflow: enrichedWorkflow,
          // 如果 config 中有 placeholder_image_url，确保它被保留（即使是空字符串也要保留）
          placeholder_image_url: config.placeholder_image_url !== undefined 
            ? config.placeholder_image_url 
            : (config.placeholder_image_url === undefined ? undefined : null),
          // 积分价格矩阵（quality_pricing）- 如果存在则保留
          quality_pricing: config.quality_pricing && typeof config.quality_pricing === 'object' && Object.keys(config.quality_pricing).length > 0
            ? config.quality_pricing
            : undefined,
          // 注意：request_struct、extra_params_mapping、response_mapping 等字段
          // 已经通过 ...config 展开保留了，不需要单独处理
        };
      })(),
      // 兼容前端字段名
      creditCost: getValue(toolObj.credit_cost, defaults.credit_cost),
      promptTemplate: getValue(toolObj.prompt_template, defaults.prompt_template),
      negativePrompt: getNegativePrompt(toolObj.negative_prompt, defaults.negative_prompt),
      // 将 sort_order 提升到顶层，方便前端访问
      sort_order: config?.sort_order !== undefined && config?.sort_order !== null ? Number(config.sort_order) : undefined,
      sortOrder: config?.sort_order !== undefined && config?.sort_order !== null ? Number(config.sort_order) : undefined
    };
    
    return enriched;
  } catch (error) {
    logger.error('enrichToolData 错误:', error);
    // 如果出错，返回原始对象
    return tool.toObject ? tool.toObject() : tool;
  }
}

// 获取AI工具列表（管理后台接口，禁用缓存）
const getAITools = async (req, res) => {
  try {
    // 管理后台接口禁用缓存，确保数据实时性
    setNoCacheHeaders(res);
    
    const { page = 1, limit = 20, search = '', status = '', nav_section = '' } = req.query;
    
    const query = {};
    
    // 搜索条件
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }
    
    // 导航分类筛选
    if (nav_section) {
      query.nav_section = nav_section;
    }
    
    // type 和 category 字段已删除，移除相关筛选
    
    // 状态筛选
    if (status === 'active') {
      query.enabled = true;
    } else if (status === 'inactive') {
      query.enabled = false;
    } else if (status === 'maintenance') {
      query.maintenance_mode = true;
    }

    const skip = (page - 1) * limit;
    
    // 先查询所有工具，然后在内存中按sort_order排序
    const [allTools, total] = await Promise.all([
      AITool.find(query)
        .skip(skip)
        .limit(parseInt(limit))
        .lean(),
      AITool.countDocuments(query)
    ]);

    // 按照sort_order字段排序
    sortToolsByOrder(allTools);
    const tools = allTools;


    // 获取所有工具的identifier用于统计（安全检查）
    const toolIdentifiers = safeMap(tools || [], tool => tool?.identifier).filter(Boolean);
    
    // 从AIGeneration表实时聚合每个工具的使用统计
    const usageStatsMap = {};
    if (toolIdentifiers.length > 0) {
      const usageStats = await AIGeneration.aggregate([
        {
          $match: {
            tool_key: { $in: toolIdentifiers },
            status: 'completed' // 只统计成功完成的
          }
        },
        {
          $group: {
            _id: '$tool_key',
            usage_count: { $sum: 1 },
            total_credits_charged: { $sum: { $abs: '$credits_used' } }
          }
        }
      ]);
      
      // 转换为Map便于查找
      usageStats.forEach(stat => {
        usageStatsMap[stat._id] = {
          usage_count: stat.usage_count,
          total_credits_charged: stat.total_credits_charged
        };
      });
    }
    
    // 为每个工具添加实时统计数据并填充缺失字段
    const toolsWithStats = tools.map(tool => {
      const toolStats = usageStatsMap[tool.identifier] || { usage_count: 0, total_credits_charged: 0 };
      const enrichedTool = enrichToolData(tool);
      return {
        ...enrichedTool,
        usage_count: toolStats.usage_count, // 使用实时统计数据
        total_credits_charged: toolStats.total_credits_charged, // 使用实时统计数据
        // 保留原有字段以便兼容
        usageCount: toolStats.usage_count,
        totalCreditsCharged: toolStats.total_credits_charged
      };
    });

    res.json({
      success: true,
      data: {
        tools: toolsWithStats,
        pagination: {
          current_page: parseInt(page),
          total_pages: Math.ceil(total / limit),
          total_items: total,
          items_per_page: parseInt(limit)
        }
      }
    });
  } catch (error) {
    logger.error('Get AI tools error:', error);
    res.status(500).json({
      success: false,
      message: '获取AI工具列表失败'
    });
  }
};

// 获取启用的AI工具列表（公开接口，前端使用）
const getEnabledTools = async (req, res) => {
  try {
    const forceRefresh = req.query.refresh === 'true';
    const nav_section = req.query.nav_section || '';
    
    // 设置缓存响应头（公开数据，5分钟，支持CDN）
    if (!forceRefresh) {
      res.set('Cache-Control', 'public, max-age=300, s-maxage=600'); // 浏览器5分钟，CDN 10分钟
    } else {
      res.set('Cache-Control', 'no-cache');
    }
    
    // 构建查询条件
    const query = {
      enabled: true,
      maintenance_mode: { $ne: true }
    };
    
    // 如果指定了nav_section，添加筛选条件
    if (nav_section) {
      query.nav_section = nav_section;
    }
    
    let result;
    try {
      // 使用nav_section作为缓存key的一部分
      const cacheKey = nav_section ? `tools_${nav_section}` : 'tools';
      result = await CacheService.getToolsList({ nav_section }, async () => {
        // 只返回启用且不在维护模式的工具
        // 注意：MongoDB 对嵌套字段的排序可能不稳定，所以先查询所有数据，然后在内存中排序
        const tools = await AITool.find(query)
          .select('identifier name description credit_cost config enabled created_at nav_section')
          .lean();

        const formattedTools = formatAndSortTools(tools);

        return {
          tools: formattedTools,
          total: formattedTools.length
        };
      }, forceRefresh);
    } catch (error) {
      // 缓存操作失败，直接查询数据库（优雅降级）
      logger.warn('缓存操作失败，直接查询数据库:', error.message);
      const tools = await AITool.find(query)
        .select('identifier name description credit_cost config enabled created_at nav_section')
        .lean();

      const formattedTools = formatAndSortTools(tools);

      result = {
        tools: formattedTools,
        total: formattedTools.length
      };
    }

    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    logger.error('Get enabled tools error:', error);
    res.status(500).json({
      success: false,
      message: '获取工具列表失败',
      error: error.message
    });
  }
};

// 获取单个AI工具详情（带缓存优化）
const getAIToolById = async (req, res) => {
  try {
    const { id } = req.params;
    const forceRefresh = req.query.refresh === 'true';
    
    if (!id) {
      return res.status(400).json({
        success: false,
        message: '工具ID或标识符不能为空'
      });
    }
    
    // 设置缓存响应头（公开数据，5分钟，支持CDN）
    if (!forceRefresh) {
      setPublicCacheHeaders(res, 300); // 浏览器5分钟，CDN 10分钟
    } else {
      res.set('Cache-Control', 'no-cache');
    }
    let enrichedTool;
    
    try {
      enrichedTool = await CacheService.getToolDetail(id, async () => {
        // 缓存未命中时的获取逻辑
        const tool = await findToolByIdOrIdentifier(id);
        
        if (!tool) {
          return null; // 返回null表示未找到
        }
        
        // 使用 enrichToolData 确保所有字段都有值
        try {
          return enrichToolData(tool);
        } catch (enrichError) {
          logger.error('❌ 数据填充错误:', enrichError);
          return tool.toObject ? tool.toObject() : tool;
        }
      }, forceRefresh);
    } catch (cacheError) {
      // 缓存失败，降级到直接查询数据库
      if (process.env.NODE_ENV !== 'production') {
        logger.warn('⚠️ 缓存服务不可用，直接查询数据库:', cacheError.message);
      }
      
      const tool = await findToolByIdOrIdentifier(id);
    
    if (!tool) {
      return res.status(404).json({
        success: false,
        message: `AI工具不存在: ${id}`
      });
    }

    try {
      enrichedTool = enrichToolData(tool);
    } catch (enrichError) {
        logger.error('❌ 数据填充错误:', enrichError);
      enrichedTool = tool.toObject ? tool.toObject() : tool;
      }
    }
    
    if (!enrichedTool) {
      return res.status(404).json({
        success: false,
        message: `AI工具不存在: ${id}`
      });
    }
    
    // 合并模型绑定的价格矩阵到工具信息中
    // 优先级：模型绑定价格矩阵 > 工具级别价格矩阵
    try {
      const toolId = enrichedTool._id || (enrichedTool.id && isValidObjectId(enrichedTool.id) ? enrichedTool.id : null);
      if (toolId) {
        // 获取所有启用的模型绑定
        const bindings = await ToolModelBinding.find({
          tool_id: toolId,
          enabled: true
        }).lean();
        
        // 合并所有模型绑定的价格矩阵
        // 格式：{ "标准版": { "1K": 10, "2K": 15, "4K": 20 }, "高清版": { "1K": 15, "2K": 20, "4K": 25 } }
        const mergedPricing = {};
        
        // 先使用工具级别的价格矩阵作为基础
        if (enrichedTool.config?.quality_pricing && typeof enrichedTool.config.quality_pricing === 'object') {
          Object.assign(mergedPricing, enrichedTool.config.quality_pricing);
        }
        
        // 然后合并模型绑定的价格矩阵（优先级更高）
        bindings.forEach(binding => {
          if (binding.quality_pricing && typeof binding.quality_pricing === 'object' && Object.keys(binding.quality_pricing).length > 0) {
            const qualityVersion = binding.quality_version || '默认';
            
            // 如果该质量版本还没有价格矩阵，创建它
            if (!mergedPricing[qualityVersion]) {
              mergedPricing[qualityVersion] = {};
            }
            
            // 合并该绑定的价格矩阵（模型绑定优先级高于工具级别）
            // 格式：{ "1K": 10, "2K": 15, "4K": 20 } （单张积分）
            Object.keys(binding.quality_pricing).forEach(resolution => {
              const price = binding.quality_pricing[resolution];
              if (typeof price === 'number' && price > 0) {
                // 如果价格是数字，表示单张积分，需要转换为价格矩阵格式
                // 格式：{ "1": 10, "2": 20, "3": 30, "4": 40 }
                if (!mergedPricing[qualityVersion][resolution]) {
                  mergedPricing[qualityVersion][resolution] = {};
                }
                // 为1-4张分别设置价格（单张价格 × 张数）
                for (let count = 1; count <= 4; count++) {
                  mergedPricing[qualityVersion][resolution][String(count)] = price * count;
                }
              } else if (typeof price === 'object' && price !== null) {
                // 如果价格是对象，表示已经是价格矩阵格式 { "1": 10, "2": 18, ... }
                if (!mergedPricing[qualityVersion][resolution]) {
                  mergedPricing[qualityVersion][resolution] = {};
                }
                // 直接合并对象
                Object.assign(mergedPricing[qualityVersion][resolution], price);
              }
            });
          }
        });
        
        // 如果有合并后的价格矩阵，更新工具信息
        if (Object.keys(mergedPricing).length > 0) {
          if (!enrichedTool.config) {
            enrichedTool.config = {};
          }
          enrichedTool.config.quality_pricing = mergedPricing;
        }
      }
    } catch (pricingError) {
      // 合并价格矩阵失败不影响返回工具信息，只记录警告
      logger.warn('⚠️ 合并模型绑定价格矩阵失败:', pricingError.message);
    }
    
    res.json({
      success: true,
      data: enrichedTool
    });
  } catch (error) {
    logger.error('❌ Get AI tool by ID error:', error);
    res.status(500).json({
      success: false,
      message: '获取AI工具详情失败',
      error: error.message
    });
  }
};

// 创建AI工具
const createAITool = async (req, res) => {
  try {
    const toolData = req.body;
    
    // 检查工具名称是否已存在
    if (toolData.name) {
      const existingToolByName = await AITool.findOne({ name: toolData.name });
      if (existingToolByName) {
        return res.status(400).json({
          success: false,
          message: '工具名称已存在'
        });
      }
    }
    
    // 处理 identifier：如果为空字符串，删除该属性（让后续逻辑自动生成）
    if (toolData.identifier === '' || (toolData.identifier && !toolData.identifier.trim())) {
      delete toolData.identifier; // 删除属性，而不是设置为 undefined
    }
    
    // 检查工具标识符是否已存在
    if (toolData.identifier) {
      const existingToolByIdentifier = await AITool.findOne({ identifier: toolData.identifier });
      if (existingToolByIdentifier) {
        return res.status(400).json({
          success: false,
          message: '工具标识符已存在'
        });
      }
    } else {
      // 如果没有提供 identifier，自动生成（基于工具名称）
      if (toolData.name) {
        // 将中文名称转换为拼音或使用英文名称，这里简化处理，使用小写和连字符
        toolData.identifier = toolData.name
          .toLowerCase()
          .replace(/\s+/g, '-')
          .replace(/[^\w-]/g, '')
          .replace(/-+/g, '-')
          .replace(/^-|-$/g, '');
        
        // 如果生成的 identifier 已存在，添加时间戳
        const existingTool = await AITool.findOne({ identifier: toolData.identifier });
        if (existingTool) {
          toolData.identifier = `${toolData.identifier}-${Date.now()}`;
        }
      } else {
        return res.status(400).json({
          success: false,
          message: '工具名称或标识符不能为空'
        });
      }
    }

    // 设置默认值
    if (!toolData.credit_cost) {
      toolData.credit_cost = 10; // 默认积分消耗
    }
    if (toolData.enabled === undefined) {
      toolData.enabled = false; // 默认禁用，需要配置完成后手动启用
    }
    // 设置默认nav_section（如果未提供）
    if (!toolData.nav_section) {
      toolData.nav_section = 'product'; // 默认为服装板块
    }
    if (!toolData.config) {
      toolData.config = {};
    }
    if (!toolData.config.workflow) {
      toolData.config.workflow = {
        main_label: '主图',
        main_placeholder: '上传主图',
        require_reference: false,
        requires_prompt: false,
        no_main_image: false,
        max_images: 2
      };
    }
    // 设置默认排序值（如果没有提供，设置为当前最大排序值+1）
    if (toolData.config.sort_order === undefined || toolData.config.sort_order === null) {
      const maxSortOrderTool = await AITool.findOne({}, { 'config.sort_order': 1 })
        .sort({ 'config.sort_order': -1 })
        .lean();
      const maxSortOrder = maxSortOrderTool?.config?.sort_order || 0;
      toolData.config.sort_order = maxSortOrder + 1;
    } else {
      // 如果提供了排序值，检查是否与其他工具冲突
      const newSortOrder = Number(toolData.config.sort_order);
      const conflictingTool = await AITool.findOne({
        'config.sort_order': newSortOrder
      });
      
      if (conflictingTool) {
        // 如果存在冲突，将冲突工具的排序值设置为最大值+1
        const maxSortOrderTool = await AITool.findOne({}, { 'config.sort_order': 1 })
          .sort({ 'config.sort_order': -1 })
          .lean();
        const maxSortOrder = maxSortOrderTool?.config?.sort_order || 0;
        const swapSortOrder = maxSortOrder + 1;
        
        // 更新冲突工具的排序值
        await AITool.findByIdAndUpdate(
          conflictingTool._id,
          { $set: { 'config.sort_order': swapSortOrder } },
          { new: true }
        );
      }
    }

    // 清理 extra_params_mapping，过滤掉不完整的项，并自动补充缺失的 vendor_param
    if (toolData.config.extra_params_mapping && Array.isArray(toolData.config.extra_params_mapping)) {
      toolData.config.extra_params_mapping = toolData.config.extra_params_mapping
        .filter(item => {
          // 只保留有 business_param 的项
          return item && item.business_param;
        })
        .map(item => {
          // 如果缺少 vendor_param，自动设置为 business_param 的值
          if (!item.vendor_param && item.business_param) {
            item.vendor_param = item.business_param;
          }
          return item;
        });
    }

    // 确保 description 不为空字符串（如果为空，设置为 null）
    if (toolData.description === '') {
      toolData.description = null;
    }

    // 最终验证：确保 identifier 存在（应该已经通过自动生成逻辑设置）
    if (!toolData.identifier || toolData.identifier.trim() === '') {
      return res.status(400).json({
        success: false,
        message: '工具标识符生成失败，请手动指定标识符'
      });
    }

    const tool = new AITool(toolData);
    await tool.save();

    // 使用 enrichToolData 填充数据
    const enrichedTool = enrichToolData(tool);

    res.status(201).json({
      success: true,
      message: 'AI工具创建成功',
      data: enrichedTool
    });
  } catch (error) {
    logger.error('Create AI tool error:', error);
    
    if (error.name === 'ValidationError') {
      const errors = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({
        success: false,
        message: '数据验证失败',
        errors
      });
    }
    
    res.status(500).json({
      success: false,
      message: '创建AI工具失败',
      error: error.message
    });
  }
};

// 更新AI工具
const updateAITool = async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = { ...req.body };
    
    // 验证ID和清理不可更新字段
    const validation = validateToolUpdateData(id, updateData);
    if (!validation.valid) {
      return res.status(validation.error.statusCode).json(validation.error);
    }
    
    // 获取当前工具数据
    const currentTool = await AITool.findById(id);
    if (!currentTool) {
      return res.status(404).json({
        success: false,
        message: 'AI工具不存在'
      });
    }
    
    // 验证工具启用时的提示词模板
    const enablementValidation = validateToolEnablement(currentTool, updateData);
    if (!enablementValidation.valid) {
      return res.status(enablementValidation.error.statusCode).json(enablementValidation.error);
                }
    
    // 处理占位图更新
    await handlePlaceholderImageUpdate(currentTool, updateData);
    
    // 确保必需字段存在
    if (updateData.description === undefined || updateData.description === null || updateData.description.trim() === '') {
      updateData.description = currentTool.description || updateData.name || '工具描述';
    }
    
    // 处理排序值冲突
    if (updateData.config?.sort_order !== undefined && updateData.config.sort_order !== null) {
      await handleSortOrderConflict(id, updateData.config.sort_order, currentTool.config?.sort_order);
    }
    
    // 合并配置
    const normalizedUpdateData = { ...updateData };
    if (normalizedUpdateData.config && typeof normalizedUpdateData.config === 'object') {
      normalizedUpdateData.config = mergeToolConfig(currentTool.config, normalizedUpdateData.config);
    }
    
    // 更新工具
    let tool;
    try {
      tool = await AITool.findByIdAndUpdate(
        id,
        { $set: normalizedUpdateData },
        { new: true, runValidators: true }
      );
    } catch (validationError) {
      if (validationError.name === 'ValidationError') {
        const errors = Object.values(validationError.errors).map(err => err.message);
        logger.error('❌ 数据验证失败:', errors);
        return res.status(400).json({
          success: false,
          message: '数据验证失败',
          errors: errors,
          details: validationError.errors
        });
      }
      throw validationError;
    }
    
    if (!tool) {
      return res.status(404).json({
        success: false,
        message: 'AI工具不存在'
      });
    }
    
    // 验证保存结果
    const savedTool = await AITool.findById(id).lean();
    if (!savedTool) {
      return res.status(404).json({
        success: false,
        message: '工具保存后无法从数据库读取'
      });
    }
    
    validateToolSaveResult(savedTool, normalizedUpdateData);
    
    // 清除缓存
    await invalidateToolCache(id);
    
    // 重新读取工具数据并填充
    tool = await AITool.findById(id);
    const enrichedTool = enrichToolData(tool);
    
    res.json({
      success: true,
      message: 'AI工具更新成功',
      data: enrichedTool
    });
  } catch (error) {
    logger.error('Update AI tool error:', error);
    
    if (error.name === 'ValidationError') {
      const errors = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({
        success: false,
        message: '数据验证失败',
        errors
      });
    }
    
    res.status(500).json({
      success: false,
      message: '更新AI工具失败'
    });
  }
};

// 删除AI工具
const deleteAITool = async (req, res) => {
  try {
    const { id } = req.params;
    
    const tool = await AITool.findByIdAndDelete(id);
    
    if (!tool) {
      return res.status(404).json({
        success: false,
        message: 'AI工具不存在'
      });
    }

    // 清除缓存
    await invalidateToolCache(id);

    res.json({
      success: true,
      message: 'AI工具删除成功'
    });
  } catch (error) {
    logger.error('Delete AI tool error:', error);
    res.status(500).json({
      success: false,
      message: '删除AI工具失败'
    });
  }
};

// 切换AI工具启用状态
const toggleAIToolStatus = async (req, res) => {
  try {
    const { id } = req.params;
    // 允许从body或query中获取enabled，如果没有则取反当前状态
    let { enabled } = req.body;
    
    // 如果body中没有enabled，尝试从query获取
    if (enabled === undefined) {
      enabled = req.query.enabled;
    }
    
    // 查找工具以获取当前状态
    const tool = await AITool.findById(id);
    
    if (!tool) {
      return res.status(404).json({
        success: false,
        message: 'AI工具不存在'
      });
    }
    
    // 如果enabled未指定，则取反当前状态
    if (enabled === undefined) {
      enabled = !tool.enabled;
    } else {
      // 确保enabled是布尔值
      enabled = enabled === true || enabled === 'true' || enabled === 1;
    }
    
    // 验证：如果要启用工具，必须确保有提示词模板
    if (enabled === true) {
      if (!tool.prompt_template || tool.prompt_template.trim() === '') {
        return res.status(400).json({
          success: false,
          message: '无法启用工具：缺少提示词模板。请先配置 prompt_template 字段后再启用工具'
        });
      }
    }
    
    // 更新状态
    const updatedTool = await AITool.findByIdAndUpdate(
      id,
      { $set: { enabled: enabled } },
      { new: true, runValidators: true }
    );

    // 清除缓存
    await invalidateToolCache(id);

    res.json({
      success: true,
      message: `AI工具已${enabled ? '启用' : '禁用'}`,
      data: { enabled: updatedTool.enabled }
    });
  } catch (error) {
    logger.error('Toggle AI tool status error:', error);
    
    // 如果是验证错误，返回更详细的错误信息
    if (error.name === 'ValidationError') {
      const errors = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({
        success: false,
        message: '数据验证失败',
        errors
      });
    }
    
    res.status(500).json({
      success: false,
      message: '切换AI工具状态失败',
      error: error.message
    });
  }
};

// 获取工具类型列表
const getToolTypes = async (req, res) => {
  try {
    // 管理后台接口禁用缓存
    setNoCacheHeaders(res);
    
    const types = [
      { value: 'image_generation', label: '图像生成' },
      { value: 'image_editing', label: '图像编辑' },
      { value: 'style_transfer', label: '风格转换' },
      { value: 'text_to_image', label: '文本转图像' },
      { value: 'image_to_image', label: '图像转图像' }
    ];
    
    res.json({
      success: true,
      data: types
    });
  } catch (error) {
    logger.error('Get tool types error:', error);
    res.status(500).json({
      success: false,
      message: '获取工具类型失败'
    });
  }
};

// 获取工具分类列表
// 完全从数据库读取提示词模板（遵循"如无必要 勿增实体"原则，不再使用硬编码后备）
const getBuiltinPrompts = async (req, res) => {
  try {
    // 管理后台接口禁用缓存
    setNoCacheHeaders(res);
    
    // 从数据库获取所有工具的提示词模板
    const tools = await AITool.find({}, 'identifier name prompt_template');

    const builtinPrompts = {};
    const byIdentifier = {};

    // 构建按工具ID索引的映射
    tools.forEach(tool => {
      if (tool.identifier) {
        const promptData = {
          toolId: tool._id.toString(),
          identifier: tool.identifier,
          toolName: tool.name,
          promptTemplate: tool.prompt_template || '' // 完全依赖数据库，不再使用硬编码后备
        };
        
        builtinPrompts[tool._id.toString()] = promptData;
        byIdentifier[tool.identifier] = promptData;
      }
    });

    res.json({
      success: true,
      data: {
        byToolId: builtinPrompts, // 按数据库工具ID索引
        byIdentifier: byIdentifier, // 按工具identifier索引
        all: tools.map(tool => ({
          toolId: tool._id.toString(),
          identifier: tool.identifier,
          name: tool.name,
          promptTemplate: tool.prompt_template || '' // 完全依赖数据库
        }))
      }
    });
  } catch (error) {
    logger.error('Get builtin prompts error:', error);
    res.status(500).json({
      success: false,
      message: '获取内置提示词失败'
    });
  }
};

const getToolCategories = async (req, res) => {
  try {
    // 管理后台接口禁用缓存
    setNoCacheHeaders(res);
    
    const categories = [
      { value: '创意生成', label: '创意生成' },
      { value: '图像处理', label: '图像处理' },
      { value: '风格转换', label: '风格转换' },
      { value: '内容编辑', label: '内容编辑' },
      { value: '批量处理', label: '批量处理' }
    ];
    
    res.json({
      success: true,
      data: categories
    });
  } catch (error) {
    logger.error('Get tool categories error:', error);
    res.status(500).json({
      success: false,
      message: '获取工具分类失败'
    });
  }
};

// 获取工具统计（管理后台接口，禁用缓存）
const getToolStats = async (req, res) => {
  try {
    // 管理后台接口禁用缓存，确保统计数据实时性
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');
    
    const days = parseInt(req.query.days) || 30;
    
    // 使用缓存
    const stats = await CacheService.getToolStats(days, async () => {
      // 获取工具基础统计
      const toolStats = await AITool.aggregate([
        {
          $group: {
            _id: null,
            total_tools: { $sum: 1 },
            active_tools: {
              $sum: {
                $cond: [{ $eq: ['$enabled', true] }, 1, 0]
              }
            },
            avg_success_rate: { $avg: '$success_rate' }
          }
        }
      ]);

      // 获取真实使用统计（从AIGeneration表，只统计成功完成的）
      const usageStats = await AIGeneration.aggregate([
        {
          $match: {
            status: 'completed' // 只统计成功完成的生成记录
          }
        },
        {
          $group: {
            _id: null,
            total_usage: { $sum: 1 },
            total_credits: { $sum: { $abs: '$credits_used' } }
          }
        }
      ]);

      return {
        total_tools: toolStats[0]?.total_tools || 0,
        active_tools: toolStats[0]?.active_tools || 0,
        total_usage: usageStats[0]?.total_usage || 0,
        total_credits: usageStats[0]?.total_credits || 0,
        avg_success_rate: toolStats[0]?.avg_success_rate || 0
      };
    });

    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    logger.error('Get tool stats error:', error);
    res.status(500).json({
      success: false,
      message: '获取工具统计失败'
    });
  }
};

// 测试工具可用性
const testToolAvailability = async (req, res) => {
  try {
    const { id } = req.params;
    
    const tool = await AITool.findById(id);
    
    if (!tool) {
      return res.status(404).json({
        success: false,
        message: 'AI工具不存在'
      });
    }

    // 模拟测试结果
    const isAvailable = tool.isAvailable();
    const status = tool.getStatus();
    
    res.json({
      success: true,
      data: {
        tool_id: tool._id,
        name: tool.name,
        is_available: isAvailable,
        status: status,
        message: isAvailable ? '工具可用' : status === 'maintenance' ? '工具维护中' : '工具已禁用'
      }
    });
  } catch (error) {
    logger.error('Test tool availability error:', error);
    res.status(500).json({
      success: false,
      message: '测试工具可用性失败'
    });
  }
};

// 批量操作工具
const batchUpdateTools = async (req, res) => {
  try {
    const { tool_ids, action, data } = req.body;
    
    if (!tool_ids || !Array.isArray(tool_ids) || tool_ids.length === 0) {
      return res.status(400).json({
        success: false,
        message: '工具ID列表不能为空'
      });
    }

    let updateData = {};
    let message = '';

    switch (action) {
      case 'enable':
        updateData = { enabled: true };
        message = '工具已批量启用';
        break;
      case 'disable':
        updateData = { enabled: false };
        message = '工具已批量禁用';
        break;
      case 'delete':
        await AITool.deleteMany({ _id: { $in: tool_ids } });
        return res.json({
          success: true,
          message: `成功删除 ${tool_ids.length} 个工具`
        });
      case 'update_prompt':
        if (!data.prompt_template && !data.negative_prompt) {
          return res.status(400).json({
            success: false,
            message: '提示词参数缺失'
          });
        }
        updateData = {};
        if (data.prompt_template !== undefined) updateData.prompt_template = data.prompt_template;
        if (data.negative_prompt !== undefined) updateData.negative_prompt = data.negative_prompt;
        message = '提示词已批量更新';
        break;
      default:
        return res.status(400).json({
          success: false,
          message: '无效的操作类型'
        });
    }

    const result = await AITool.updateMany(
      { _id: { $in: tool_ids } },
      { $set: updateData }
    );

    // 清除工具列表缓存（批量操作后需要刷新列表）
    try {
      await CacheService.invalidateToolsList();
    } catch (cacheError) {
      logger.warn('⚠️ 清除缓存失败（不影响批量操作）:', cacheError);
    }

    res.json({
      success: true,
      message,
      data: {
        matched_count: result.matchedCount,
        modified_count: result.modifiedCount
      }
    });
  } catch (error) {
    logger.error('Batch update tools error:', error);
    res.status(500).json({
      success: false,
      message: '批量操作工具失败'
    });
  }
};

// 预览提示词（替换占位符）
// 使用与 aiGenerationService 相同的映射逻辑，确保预览结果与实际生成一致
const previewPrompt = async (req, res) => {
  try {
    const { id } = req.params;
    const { options = {} } = req.body;

    const tool = await AITool.findById(id);
    if (!tool) {
      return res.status(404).json({
        success: false,
        message: '工具不存在'
      });
    }

    let promptTemplate = tool.prompt_template || '';
    let negativePrompt = tool.negative_prompt || '';

    // 使用与 aiGenerationService 相同的映射逻辑
    // 前端已硬编码控件配置，传递的键名直接对应占位符名称
    const specialMappings = {
      'prompt': '提示词',
      'ratio': '比例',
      'duration': '时长',
      'quality': '质量',
      'n': 'n'
    };

    // 处理用户提交的options，直接使用键名作为占位符名称
    const placeholderValues = {};
    Object.keys(options).forEach(key => {
      if (options[key] !== null && options[key] !== undefined && options[key] !== '') {
        // 前端传递的键名就是占位符名称（如：类目、方向、类型、一级类目、二级类目等）
        // 特殊处理：英文键名映射到中文占位符
        let placeholderName = key;
        
        if (specialMappings[key]) {
          placeholderName = specialMappings[key];
        }
        
        // 处理数组类型的选项
        if (Array.isArray(options[key]) && options[key].length > 0) {
          placeholderValues[placeholderName] = options[key].join(', ');
        }
        // 如果值是字符串，直接使用
        else if (typeof options[key] === 'string') {
          placeholderValues[placeholderName] = options[key];
        } 
        // 如果值是其他类型，转换为字符串
        else {
          placeholderValues[placeholderName] = String(options[key]);
        }
      }
    });

    // 处理 body 中的 prompt 字段（如果存在）
    if (options.prompt && typeof options.prompt === 'string' && options.prompt.trim() !== '') {
      placeholderValues['提示词'] = options.prompt.trim();
    }

    // 替换占位符（支持半角和全角括号）
    let finalPrompt = promptTemplate;
    Object.entries(placeholderValues).forEach(([key, value]) => {
      // 替换半角括号占位符：{key}
      const regexHalfWidth = new RegExp(`\\{${key}\\}`, 'g');
      finalPrompt = finalPrompt.replace(regexHalfWidth, value);
      // 替换全角括号占位符：｛key｝
      const regexFullWidth = new RegExp(`｛${key}｝`, 'g');
      finalPrompt = finalPrompt.replace(regexFullWidth, value);
    });

    // 提取未使用的占位符（排除图片占位符）
    const allPlaceholders = promptTemplate.match(/\{([^}]+)\}/g) || [];
    const fullWidthPlaceholders = promptTemplate.match(/｛([^｝]+)｝/g) || [];
    const unusedPlaceholders = [...allPlaceholders, ...fullWidthPlaceholders].filter(ph => {
      const key = ph.replace(/[{}｛｝]/g, '');
      return !placeholderValues[key] && !key.includes('上传') && !key.includes('图') && !key.includes('商品');
    });

    res.json({
      success: true,
      data: {
        original_template: promptTemplate,
        preview_prompt: finalPrompt,
        negative_prompt: negativePrompt,
        placeholder_values: placeholderValues,
        unused_placeholders: unusedPlaceholders
      }
    });
  } catch (error) {
    logger.error('Preview prompt error:', error);
    res.status(500).json({
      success: false,
      message: '预览提示词失败',
      error: error.message
    });
  }
};

module.exports = {
  getEnabledTools,
  getAITools,
  getAIToolById,
  createAITool,
  updateAITool,
  deleteAITool,
  toggleAIToolStatus,
  getToolTypes,
  getToolCategories,
  getToolStats,
  getBuiltinPrompts,
  testToolAvailability,
  batchUpdateTools,
  previewPrompt
};