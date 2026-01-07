/**
 * 模型元数据和统计模块
 * 包含：获取厂商列表、获取模型统计、获取模板预设
 */

const AiModel = require('../../models/AiModel');
const logger = require('../../utils/logger');
const { getTemplatePreset, getSupportedPlatformTypes, getModelTypesForPlatform } = require('../../services/templatePresets');
const { createErrorResponse } = require('./helpers');

/**
 * 获取所有厂商列表
 */
const getVendors = async (req, res) => {
  try {
    const vendors = await AiModel.distinct('vendor');
    res.json({
      success: true,
      data: vendors
    });
  } catch (error) {
    logger.error('获取厂商列表失败:', error);
    const errorResponse = createErrorResponse(error, '获取厂商列表失败');
    res.status(errorResponse.statusCode).json(errorResponse);
  }
};

/**
 * 获取模型统计信息
 */
const getModelStats = async (req, res) => {
  try {
    const stats = {
      total: await AiModel.countDocuments(),
      enabled: await AiModel.countDocuments({ enabled: true }),
      by_vendor: await AiModel.aggregate([
        { $group: { _id: '$vendor', count: { $sum: 1 } } },
        { $sort: { count: -1 } }
      ]),
      by_type: await AiModel.aggregate([
        { $group: { _id: '$model_type', count: { $sum: 1 } } },
        { $sort: { count: -1 } }
      ])
    };
    
    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    logger.error('获取模型统计失败:', error);
    const errorResponse = createErrorResponse(error, '获取模型统计失败');
    res.status(errorResponse.statusCode).json(errorResponse);
  }
};

/**
 * 获取模板预设
 */
const getTemplatePresets = async (req, res) => {
  try {
    const { platform_type, model_type } = req.query;
    
    if (platform_type && model_type) {
      // 获取特定平台和模型类型的模板预设
      const preset = getTemplatePreset(platform_type, model_type);
      if (!preset) {
        return res.status(404).json({
          success: false,
          message: '未找到对应的模板预设'
        });
      }
      return res.json({
        success: true,
        data: preset
      });
    } else if (platform_type) {
      // 获取特定平台的所有模型类型
      const modelTypes = getModelTypesForPlatform(platform_type);
      return res.json({
        success: true,
        data: {
          platform_type,
          model_types: modelTypes
        }
      });
    } else {
      // 获取所有支持的平台类型
      const platformTypes = getSupportedPlatformTypes();
      return res.json({
        success: true,
        data: {
          platform_types: platformTypes
        }
      });
    }
  } catch (error) {
    logger.error('获取模板预设失败:', error);
    const errorResponse = createErrorResponse(error, '获取模板预设失败');
    res.status(errorResponse.statusCode).json(errorResponse);
  }
};

module.exports = {
  getVendors,
  getModelStats,
  getTemplatePresets
};

