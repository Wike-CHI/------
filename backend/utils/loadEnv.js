/**
 * 统一的环境变量加载工具
 * 确保无论从哪个目录运行，都能正确加载项目根目录的 .env 文件
 */

const path = require('path');
const fs = require('fs');

/**
 * 获取项目根目录的绝对路径
 * 从当前文件所在位置向上查找，直到找到包含 package.json 的目录
 */
function getProjectRoot() {
  let currentDir = __dirname;
  
  // 如果从 utils 目录调用，向上两级到项目根目录
  if (path.basename(currentDir) === 'utils') {
    return path.resolve(currentDir, '..');
  }
  
  // 如果从 scripts 目录调用，向上一级到项目根目录
  if (path.basename(currentDir) === 'scripts') {
    return path.resolve(currentDir, '..');
  }
  
  // 如果从 config 目录调用，向上一级到项目根目录
  if (path.basename(currentDir) === 'config') {
    return path.resolve(currentDir, '..');
  }
  
  // 如果从根目录调用（如 server.js）
  if (fs.existsSync(path.resolve(currentDir, 'package.json'))) {
    return currentDir;
  }
  
  // 默认向上查找，直到找到包含 package.json 的目录
  let dir = currentDir;
  while (dir !== path.dirname(dir)) {
    if (fs.existsSync(path.resolve(dir, 'package.json'))) {
      return dir;
    }
    dir = path.dirname(dir);
  }
  
  // 如果都找不到，返回当前目录的父目录（适用于 scripts 目录）
  return path.resolve(currentDir, '..');
}

/**
 * 加载项目根目录的 .env 文件
 * 使用绝对路径，确保无论从哪个目录运行都能正确加载
 */
function loadEnv() {
  const projectRoot = getProjectRoot();
  const envPath = path.resolve(projectRoot, '.env');
  
  // 检查 .env 文件是否存在
  if (!fs.existsSync(envPath)) {
    console.warn(`⚠️  警告：未找到 .env 文件，路径：${envPath}`);
    console.warn(`⚠️  当前工作目录：${process.cwd()}`);
    console.warn(`⚠️  项目根目录：${projectRoot}`);
  }
  
  // 使用绝对路径加载 .env 文件
  require('dotenv').config({ path: envPath });
  
  return envPath;
}

module.exports = { loadEnv, getProjectRoot };

