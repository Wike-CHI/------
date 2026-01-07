/**
 * 延迟删除文件工具
 * 用于延迟删除临时文件，确保外部API有足够时间访问
 */

const fs = require('fs');

/**
 * 延迟删除文件
 * @param {string} filePath - 文件路径
 * @param {number} delayMs - 延迟时间（毫秒），默认1小时
 * @param {string} description - 文件描述（用于日志）
 * @returns {NodeJS.Timeout} 定时器ID，可用于取消删除
 */
const scheduleFileDeletion = (filePath, delayMs = 60 * 60 * 1000, description = '临时文件') => {
  const timeoutId = setTimeout(() => {
    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
        console.log(`✅ [延迟删除] 已删除${description}: ${filePath}`);
      } else {
        console.log(`ℹ️ [延迟删除] 文件不存在，跳过删除: ${filePath}`);
      }
    } catch (error) {
      console.warn(`⚠️ [延迟删除] 删除${description}失败: ${filePath} - ${error.message}`);
    }
  }, delayMs);
  
  return timeoutId;
};

/**
 * 批量延迟删除文件
 * @param {Array<string>} filePaths - 文件路径数组
 * @param {number} delayMs - 延迟时间（毫秒），默认1小时
 * @param {string} description - 文件描述（用于日志）
 * @returns {Array<NodeJS.Timeout>} 定时器ID数组，可用于取消删除
 */
const scheduleFilesDeletion = (filePaths, delayMs = 60 * 60 * 1000, description = '临时文件') => {
  if (!Array.isArray(filePaths) || filePaths.length === 0) {
    return [];
  }
  
  return filePaths.map(filePath => {
    return scheduleFileDeletion(filePath, delayMs, description);
  });
};

module.exports = {
  scheduleFileDeletion,
  scheduleFilesDeletion
};

