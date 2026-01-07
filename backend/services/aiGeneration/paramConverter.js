/**
 * 参数转换模块
 * 处理工具参数到API标准参数的转换、文件处理等
 */

const fs = require('fs');
const path = require('path');
const logger = require('../../utils/logger');
const { isProduction, isDebugMode } = require('./constants');

/**
 * 从文件系统路径生成公开URL
 * @param {string} filePath - 文件系统路径（如：/www/wwwroot/naodong-backend/uploads/temp/用户ID/YYYYMMDD/filename.jpg）
 * @returns {string} 公开URL（如：/uploads/temp/用户ID/YYYYMMDD/filename.jpg）
 */
const getPublicUrlFromPath = (filePath) => {
  if (!filePath) return null;
  
  // 提取相对于 uploads/temp 的路径
  const tempDirPattern = /uploads[\/\\]temp[\/\\](.+)$/i;
  const match = filePath.replace(/\\/g, '/').match(tempDirPattern);
  
  if (match) {
    // 匹配到的路径：用户ID/YYYYMMDD/filename.jpg
    const relativePath = match[1].replace(/\\/g, '/');
    return `/uploads/temp/${relativePath}`;
  }
  
  return null;
};

/**
 * 将文件 Buffer 转换为 base64 载荷（局部变量，不存入全局变量或数据库）
 * @param {Array} files - 文件数组（包含 buffer 属性）
 * @returns {Array} base64 编码的图片数据数组
 */
const mapFilesToPayload = (files = []) => {
  return files.map((file, index) => {
    let role = 'reference';
    if (index === 0) {
      role = 'base_model';
    } else if (index === 1) {
      role = 'face_reference';
    } else {
      role = `reference_${index}`;
    }

    // 从磁盘读取文件并转换为 base64（diskStorage 模式，文件在 file.path 中）
    let base64Data;
    let publicUrl = null;
    try {
      // 检查文件路径是否存在
      if (!file.path) {
        throw new Error(`文件 ${index + 1} 无效：缺少文件路径`);
      }
      
      if (!fs.existsSync(file.path)) {
        throw new Error(`文件 ${index + 1} 无效：文件不存在 ${file.path}`);
      }
      
      // 从文件路径生成公开URL（用于需要URL格式的API）
      publicUrl = getPublicUrlFromPath(file.path);
      
      // 从磁盘读取文件
      const fileBuffer = fs.readFileSync(file.path);
      if (!fileBuffer || fileBuffer.length === 0) {
        throw new Error(`文件 ${index + 1} 读取失败：文件为空`);
      }
      
      base64Data = fileBuffer.toString('base64');
      
      // 验证 base64 数据完整性
      if (!base64Data || base64Data.length === 0) {
        throw new Error(`文件 ${index + 1} 的 base64 数据为空`);
      }
      
      // 验证 base64 格式
      const base64Regex = /^[A-Za-z0-9+/]*={0,2}$/;
      if (!base64Regex.test(base64Data)) {
        throw new Error(`文件 ${index + 1} 的 base64 格式无效`);
      }
      
    } catch (error) {
      throw error;
    }
    
    // 返回 base64 数据
    // 注意：文件路径会在后续清理逻辑中删除
    return {
      data: base64Data,
      mime_type: file.mimetype,
      role,
      file_name: file.originalname,
      // 保存文件路径，用于后续清理
      tempFilePath: file.path,
      // 保存公开URL（如果需要URL格式的API可以使用）
      publicUrl: publicUrl
    };
  });
};

/**
 * 将工具参数转换为模型标准参数
 * @param {Object} toolParams - 工具参数（如：{resolution: '1080p', n: 2}）
 * @param {Array} toolToStandardParamMapping - 工具参数到标准参数的映射配置
 * @returns {Object} 标准参数对象（如：{size: '1920x1080', n: 2}）
 */
const convertToolParamsToStandardParams = (toolParams = {}, toolToStandardParamMapping = []) => {
  const standardParams = {};
  
  // 如果没有映射配置，直接返回空对象
  if (!Array.isArray(toolToStandardParamMapping) || toolToStandardParamMapping.length === 0) {
    return standardParams;
  }
  
  // 遍历每个映射配置
  toolToStandardParamMapping.forEach((mapping, index) => {
    const { tool_param, standard_param, value_mapping = [], default_value, required } = mapping;
    
    // 如果 tool_param 为空，表示这是后端管理员独立配置的参数值（如temperature），直接使用默认值
    if (!tool_param || tool_param.trim() === '') {
      // 如果配置了默认值，使用默认值
      if (default_value !== undefined && default_value !== null) {
        standardParams[standard_param] = default_value;
        // 调试：记录 temperature 参数使用默认值
        if (standard_param === 'temperature' && (!isProduction || isDebugMode)) {
          logger.log(`🔍 [参数映射调试] temperature 使用默认值: ${standard_param}=${default_value} (类型: ${typeof default_value})`);
        }
      }
      return; // 跳过此映射
    }
    
    // 获取工具参数值
    let toolValue = toolParams[tool_param];
    
    // 调试：记录 temperature 参数获取
    if ((tool_param === 'temperature' || standard_param === 'temperature') && (!isProduction || isDebugMode)) {
      logger.log(`🔍 [参数映射调试] temperature 参数获取: tool_param=${tool_param}, standard_param=${standard_param}, toolValue=${toolValue} (类型: ${typeof toolValue})`);
    }
    
    // 如果工具参数不存在
    if (toolValue === undefined || toolValue === null || toolValue === '') {
      // 如果配置了默认值，使用默认值
      if (default_value !== undefined && default_value !== null) {
        standardParams[standard_param] = default_value;
      } else if (required) {
        // 如果参数是必需的但没有值，记录警告
        logger.warn(`工具参数 "${tool_param}" 是必需的，但未提供值`);
      }
      return; // 跳过此映射
    }
    
    // 如果有值映射配置，先进行值映射
    if (Array.isArray(value_mapping) && value_mapping.length > 0) {
      // 查找匹配的值映射
      const matchedMapping = value_mapping.find(vm => {
        // 支持严格相等和字符串比较
        return vm.tool_value === toolValue || String(vm.tool_value) === String(toolValue);
      });
      
      if (matchedMapping) {
        // 使用映射后的值
        standardParams[standard_param] = matchedMapping.standard_value;
        // 调试：记录 temperature 参数映射
        if ((tool_param === 'temperature' || standard_param === 'temperature') && (!isProduction || isDebugMode)) {
          logger.log(`🔍 [参数映射调试] temperature 值映射: ${tool_param}=${toolValue} → ${standard_param}=${matchedMapping.standard_value}`);
        }
        return;
      }
    }
    
    // 如果没有值映射或未找到匹配的映射，直接使用工具参数值
    standardParams[standard_param] = toolValue;
    // 调试：记录 temperature 参数传递
    if ((tool_param === 'temperature' || standard_param === 'temperature') && (!isProduction || isDebugMode)) {
      logger.log(`🔍 [参数映射调试] temperature 直接传递: ${tool_param}=${toolValue} → ${standard_param}=${toolValue} (类型: ${typeof toolValue})`);
    }
  });
  
  return standardParams;
};

/**
 * 构建服务选项
 * @param {Object} body - 请求体
 * @returns {Object} 服务选项
 */
const buildServiceOptions = (body = {}) => {
  try {
    const options = typeof body.options === 'string' ? JSON.parse(body.options) : body.options || {};
    // 优先使用 n，如果没有则使用 quantity（向后兼容）
    const imageCount = options.n !== undefined ? parseInt(options.n) : (options.quantity !== undefined ? parseInt(options.quantity) : 1);
    return {
      resolution: options.resolution || '1080p',
      n: imageCount,
      mode: options.mode || 'fast',
      ...options
    };
  } catch (error) {
    logger.warn('解析选项失败，使用默认选项:', error);
    return {
      resolution: '1080p',
      n: 1,
      mode: 'fast'
    };
  }
};

/**
 * 构建元数据
 * @param {Object} body - 请求体
 * @returns {Object} 元数据对象
 */
const buildServiceMetadata = (body = {}) => {
  try {
    return typeof body.metadata === 'string' ? JSON.parse(body.metadata) : body.metadata || {};
  } catch (error) {
    logger.warn('解析元数据失败，使用空对象:', error);
    return {};
  }
};

module.exports = {
  getPublicUrlFromPath,
  mapFilesToPayload,
  convertToolParamsToStandardParams,
  buildServiceOptions,
  buildServiceMetadata
};

