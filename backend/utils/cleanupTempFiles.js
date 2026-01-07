/**
 * 定期清理过期的临时文件
 * 清理 /uploads/temp/ 目录下超过指定时间的文件
 */

const fs = require('fs');
const path = require('path');

/**
 * 清理过期的临时文件
 * @param {number} maxAgeHours - 文件最大保留时间（小时），默认 0.25 小时（15分钟）
 * @returns {Object} 清理结果 { deleted: number, errors: number, totalSize: number }
 */
const cleanupTempFiles = (maxAgeHours = 0.25) => {
  const baseDir = process.env.NODE_ENV === 'production'
    ? '/www/wwwroot/naodong-backend/uploads/temp'
    : path.join(__dirname, '..', 'uploads', 'temp');
  
  if (!fs.existsSync(baseDir)) {
    return { deleted: 0, errors: 0, totalSize: 0 };
  }
  
  const maxAge = maxAgeHours * 60 * 60 * 1000; // 转换为毫秒
  const now = Date.now();
  let deleted = 0;
  let errors = 0;
  let totalSize = 0;
  
  try {
    // 新的目录结构：uploads/temp/用户ID/YYYYMMDD/
    // 先遍历所有用户目录
    const userDirs = fs.readdirSync(baseDir, { withFileTypes: true })
      .filter(dirent => dirent.isDirectory())
      .map(dirent => dirent.name);
    
    for (const userDir of userDirs) {
      const userDirPath = path.join(baseDir, userDir);
      
      try {
        // 遍历用户目录下的日期目录
        const dateDirs = fs.readdirSync(userDirPath, { withFileTypes: true })
          .filter(dirent => dirent.isDirectory())
          .map(dirent => dirent.name);
        
        for (const dateDir of dateDirs) {
          const dateDirPath = path.join(userDirPath, dateDir);
          
          try {
            const files = fs.readdirSync(dateDirPath);
            
            for (const file of files) {
              const filePath = path.join(dateDirPath, file);
              
              try {
                const stats = fs.statSync(filePath);
                const fileAge = now - stats.mtimeMs;
                
                // 如果文件超过最大保留时间，删除它
                if (fileAge > maxAge) {
                  const fileSize = stats.size;
                  fs.unlinkSync(filePath);
                  deleted++;
                  totalSize += fileSize;
                  const ageMinutes = (fileAge / 1000 / 60).toFixed(1);
                  console.log(`🗑️ [清理临时文件] 已删除过期文件: ${filePath} (${ageMinutes} 分钟前)`);
                }
              } catch (fileError) {
                errors++;
                console.warn(`⚠️ [清理临时文件] 处理文件失败: ${filePath} - ${fileError.message}`);
              }
            }
            
            // 如果日期目录为空，尝试删除目录
            try {
              const remainingFiles = fs.readdirSync(dateDirPath);
              if (remainingFiles.length === 0) {
                fs.rmdirSync(dateDirPath);
                console.log(`🗑️ [清理临时文件] 已删除空日期目录: ${dateDirPath}`);
              }
            } catch (dirError) {
              // 删除目录失败不影响主流程
            }
          } catch (dateDirReadError) {
            errors++;
            console.warn(`⚠️ [清理临时文件] 读取日期目录失败: ${dateDirPath} - ${dateDirReadError.message}`);
          }
        }
        
        // 如果用户目录为空，尝试删除用户目录
        try {
          const remainingDateDirs = fs.readdirSync(userDirPath);
          if (remainingDateDirs.length === 0) {
            fs.rmdirSync(userDirPath);
            console.log(`🗑️ [清理临时文件] 已删除空用户目录: ${userDirPath}`);
          }
        } catch (dirError) {
          // 删除目录失败不影响主流程
        }
      } catch (userDirReadError) {
        errors++;
        console.warn(`⚠️ [清理临时文件] 读取用户目录失败: ${userDirPath} - ${userDirReadError.message}`);
      }
    }
  } catch (error) {
    console.error(`❌ [清理临时文件] 清理过程出错:`, error);
    errors++;
  }
  
  const totalSizeMB = (totalSize / 1024 / 1024).toFixed(2);
  console.log(`✅ [清理临时文件] 清理完成: 删除 ${deleted} 个文件，释放 ${totalSizeMB} MB，错误 ${errors} 个`);
  
  return { deleted, errors, totalSize };
};

/**
 * 启动定期清理任务
 * @param {number} intervalHours - 清理间隔（小时），默认 0.25 小时（15分钟）
 * @param {number} maxAgeHours - 文件最大保留时间（小时），默认 0.25 小时（15分钟）
 * @returns {Object} 定时器对象，可用于停止清理任务
 */
const startCleanupTask = (intervalHours = 0.25, maxAgeHours = 0.25) => {
  const intervalMinutes = (intervalHours * 60).toFixed(0);
  const maxAgeMinutes = (maxAgeHours * 60).toFixed(0);
  console.log(`🕐 [清理临时文件] 启动定期清理任务: 每 ${intervalMinutes} 分钟清理一次，保留 ${maxAgeMinutes} 分钟内的文件`);
  
  // 立即执行一次清理
  cleanupTempFiles(maxAgeHours);
  
  // 设置定期清理
  const interval = setInterval(() => {
    cleanupTempFiles(maxAgeHours);
  }, intervalHours * 60 * 60 * 1000);
  
  return {
    interval,
    stop: () => {
      clearInterval(interval);
      console.log('🛑 [清理临时文件] 已停止定期清理任务');
    }
  };
};

module.exports = {
  cleanupTempFiles,
  startCleanupTask
};

