/**
 * AI模型CRUD操作模块
 * 包含：获取列表、获取详情、创建、更新、删除模型
 */

const AiModel = require('../../models/AiModel');
const ToolModelBinding = require('../../models/ToolModelBinding');
const CacheService = require('../../services/cacheService');
const logger = require('../../utils/logger');
const {
  cleanModelPromptDefaults,
  handleApiKey,
  invalidateModelCache,
  setCacheHeaders,
  buildModelQuery,
  populateModelFields,
  mergeApiConfig,
  createErrorResponse
} = require('./helpers');

/**
 * 获取AI模型列表
 */
const getAiModels = async (req, res) => {
  try {
    const { vendor, model_type, enabled, page = 1, limit = 20 } = req.query;
    const forceRefresh = req.query.refresh === 'true';
    
    // 设置缓存响应头（公开数据，10分钟，支持CDN）
    setCacheHeaders(res, 600, forceRefresh);
    
    // 对于分页查询，不使用缓存（只缓存完整列表）
    const pageNum = parseInt(page) || 1;
    const limitNum = parseInt(limit) || 20;
    
    // 如果有筛选条件或分页，直接查询数据库
    const query = buildModelQuery({ vendor, model_type, enabled });
    const hasFilters = pageNum > 1 || vendor || model_type || enabled !== undefined;
    
    if (hasFilters) {
      const skip = (pageNum - 1) * limitNum;
      
      const [models, total] = await Promise.all([
        populateModelFields(AiModel.find(query))
          .sort({ created_at: -1 })
          .skip(skip)
          .limit(limitNum)
          .lean(),
        AiModel.countDocuments(query)
      ]);
      
      return res.json({
        success: true,
        data: models,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total,
          pages: Math.ceil(total / limitNum)
        }
      });
    }
    
    // 第一页且无筛选条件时使用缓存
    try {
      const result = await CacheService.getModelConfig(async () => {
        const query = {};
        const skip = (pageNum - 1) * limitNum;
        
        const [models, total] = await Promise.all([
          populateModelFields(AiModel.find(query))
            .sort({ created_at: -1 })
            .skip(skip)
            .limit(limitNum)
            .lean(),
          AiModel.countDocuments(query)
        ]);
        
        return {
          models,
          pagination: {
            page: pageNum,
            limit: limitNum,
            total,
            pages: Math.ceil(total / limitNum)
          }
        };
      }, forceRefresh);
      
      res.json({
        success: true,
        data: result.models || result.data || [],
        pagination: result.pagination || {
          page: pageNum,
          limit: limitNum,
          total: 0,
          pages: 0
        }
      });
    } catch (cacheError) {
      // 缓存操作失败，直接查询数据库（优雅降级）
      logger.warn('缓存操作失败，直接查询数据库:', cacheError.message);
      const query = {};
      const skip = (pageNum - 1) * limitNum;
      
      const [models, total] = await Promise.all([
        populateModelFields(AiModel.find(query))
          .sort({ created_at: -1 })
          .skip(skip)
          .limit(limitNum)
          .lean(),
        AiModel.countDocuments(query)
      ]);
      
      res.json({
        success: true,
        data: models,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total,
          pages: Math.ceil(total / limitNum)
        }
      });
    }
  } catch (error) {
    logger.error('获取AI模型列表失败:', error);
    const errorResponse = createErrorResponse(error, '获取AI模型列表失败');
    res.status(errorResponse.statusCode).json(errorResponse);
  }
};

/**
 * 获取单个AI模型详情
 */
const getAiModelById = async (req, res) => {
  try {
    const { id } = req.params;
    
    const model = await populateModelFields(AiModel.findById(id)).lean();
    
    if (!model) {
      return res.status(404).json({
        success: false,
        message: 'AI模型未找到'
      });
    }
    
    res.json({
      success: true,
      data: model
    });
  } catch (error) {
    logger.error('获取AI模型详情失败:', error);
    const errorResponse = createErrorResponse(error, '获取AI模型详情失败');
    res.status(errorResponse.statusCode).json(errorResponse);
  }
};

/**
 * 创建AI模型
 */
const createAiModel = async (req, res) => {
  try {
    const created_by = req.user.id;
    let modelData = { ...req.body, created_by };
    
    // 清理 prompt 参数的 default_value
    modelData = cleanModelPromptDefaults(modelData);
    
    // 处理API密钥：如果提供了api_key（明文），自动加密存储
    if (modelData.api_key) {
      try {
        modelData = await handleApiKey({
          plainKey: modelData.api_key,
          modelData,
          userId: created_by,
          isUpdate: false,
          reqUser: req.user
        });
      } catch (keyError) {
        return res.status(500).json({
          success: false,
          message: keyError.message || 'API密钥处理失败',
          error: keyError.message
        });
      }
    }
    
    // 确保 request_struct 存在且不为空（模型要求必需）
    if (!modelData.request_struct || (typeof modelData.request_struct === 'string' && modelData.request_struct.trim() === '')) {
      return res.status(400).json({
        success: false,
        message: '请求体结构模板是必需的，不能为空'
      });
    }
    
    // 注意：已移除 identifier 的唯一性约束，允许同一模型创建多个实例
    const model = new AiModel(modelData);
    await model.save();
    
    const populatedModel = await populateModelFields(AiModel.findById(model._id)).lean();
    
    // 清除模型配置缓存，确保新创建的模型立即在列表中显示
    await invalidateModelCache('创建AI模型');
    
    res.status(201).json({
      success: true,
      message: 'AI模型创建成功',
      data: populatedModel
    });
  } catch (error) {
    logger.error('创建AI模型失败:', error);
    const errorResponse = createErrorResponse(error, '创建AI模型失败');
    res.status(errorResponse.statusCode).json(errorResponse);
  }
};

/**
 * 更新AI模型
 */
const updateAiModel = async (req, res) => {
  try {
    const { id } = req.params;
    const updated_by = req.user.id;
    
    const model = await AiModel.findById(id);
    if (!model) {
      return res.status(404).json({
        success: false,
        message: 'AI模型未找到'
      });
    }
    
    let updateData = {
      ...req.body,
      updated_by,
      updated_at: new Date()
    };
    
    // 处理API密钥：如果提供了api_key（明文），自动加密存储
    // 如果 api_key 是空字符串，表示用户想要清空密钥（删除关联的密钥）
    if (updateData.hasOwnProperty('api_key')) {
      try {
        updateData = await handleApiKey({
          plainKey: updateData.api_key,
          modelData: updateData,
          existingModel: model,
          userId: updated_by,
          isUpdate: true,
          reqUser: req.user
        });
      } catch (keyError) {
        return res.status(500).json({
          success: false,
          message: keyError.message || 'API密钥处理失败',
          error: keyError.message
        });
      }
    }
    
    // 清理 prompt 参数的 default_value
    updateData = cleanModelPromptDefaults(updateData);
    
    // 重要：如果更新 api_config 但没有提供 api_key_id，保留原有的 api_key_id
    // 这样可以避免在更新 request_struct、endpoint、headers 等字段时丢失密钥
    if (updateData.api_config) {
      updateData.api_config = mergeApiConfig(model.api_config, updateData.api_config);
    }
    
    // 确保 Mongoose 正确保存嵌套数组（参数映射）
    if (updateData.image_params?.param_mapping) {
      model.markModified('image_params.param_mapping');
    }
    if (updateData.video_params?.param_mapping) {
      model.markModified('video_params.param_mapping');
    }
    if (updateData.request_struct !== undefined) {
      model.markModified('request_struct');
    }
    // 确保 Mongoose 正确保存 api_config 对象（包括 endpoint）
    if (updateData.api_config !== undefined) {
      model.markModified('api_config');
    }
    
    Object.assign(model, updateData);
    await model.save();
    
    const populatedModel = await populateModelFields(AiModel.findById(model._id)).lean();
    
    // 清除模型配置缓存，确保更新的模型立即在列表中显示最新数据
    await invalidateModelCache('更新AI模型');
    
    res.json({
      success: true,
      message: 'AI模型更新成功',
      data: populatedModel
    });
  } catch (error) {
    logger.error('更新AI模型失败:', error);
    const errorResponse = createErrorResponse(error, '更新AI模型失败');
    res.status(errorResponse.statusCode).json(errorResponse);
  }
};

/**
 * 删除AI模型
 */
const deleteAiModel = async (req, res) => {
  try {
    const { id } = req.params;
    
    const model = await AiModel.findById(id);
    if (!model) {
      return res.status(404).json({
        success: false,
        message: 'AI模型未找到'
      });
    }
    
    // 检查是否有工具绑定此模型
    const bindings = await ToolModelBinding.find({ model_id: id });
    if (bindings.length > 0) {
      return res.status(400).json({
        success: false,
        message: `无法删除模型，已有 ${bindings.length} 个工具绑定此模型，请先解绑`
      });
    }
    
    await AiModel.findByIdAndDelete(id);
    
    // 清除模型配置缓存，确保删除的模型立即从列表中移除
    await invalidateModelCache('删除AI模型');
    
    res.json({
      success: true,
      message: 'AI模型删除成功'
    });
  } catch (error) {
    logger.error('删除AI模型失败:', error);
    const errorResponse = createErrorResponse(error, '删除AI模型失败');
    res.status(errorResponse.statusCode).json(errorResponse);
  }
};

module.exports = {
  getAiModels,
  getAiModelById,
  createAiModel,
  updateAiModel,
  deleteAiModel
};

