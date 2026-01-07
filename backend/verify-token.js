#!/usr/bin/env node

/**
 * JWT 配置验证脚本
 * 用于验证 JWT_SECRET 和 JWT_REFRESH_SECRET 是否正确配置
 * 
 * 使用方法：
 *   node verify-token.js
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '.env') });
const jwt = require('jsonwebtoken');

console.log('\n==========================================');
console.log('🔐 JWT 配置验证工具');
console.log('==========================================\n');

// 颜色输出
const colors = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m'
};

const success = (msg) => console.log(`${colors.green}✅ ${msg}${colors.reset}`);
const error = (msg) => console.log(`${colors.red}❌ ${msg}${colors.reset}`);
const warning = (msg) => console.log(`${colors.yellow}⚠️  ${msg}${colors.reset}`);
const info = (msg) => console.log(`${colors.blue}ℹ️  ${msg}${colors.reset}`);

let hasError = false;

// 1. 检查环境变量是否存在
console.log('📋 步骤 1/5: 检查环境变量\n');

const JWT_SECRET = process.env.JWT_SECRET;
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET;

if (!JWT_SECRET) {
  error('JWT_SECRET 未配置');
  console.log('   请在 .env 文件中添加：JWT_SECRET=你的密钥\n');
  hasError = true;
} else {
  success(`JWT_SECRET: [已配置，长度：${JWT_SECRET.length}]`);
  if (JWT_SECRET.length < 32) {
    warning('密钥长度较短，建议至少 64 字符');
  }
}

if (!JWT_REFRESH_SECRET) {
  error('JWT_REFRESH_SECRET 未配置');
  console.log('   请在 .env 文件中添加：JWT_REFRESH_SECRET=你的密钥\n');
  hasError = true;
} else {
  success(`JWT_REFRESH_SECRET: [已配置，长度：${JWT_REFRESH_SECRET.length}]`);
  if (JWT_REFRESH_SECRET.length < 32) {
    warning('密钥长度较短，建议至少 64 字符');
  }
}

if (JWT_SECRET === JWT_REFRESH_SECRET) {
  warning('JWT_SECRET 和 JWT_REFRESH_SECRET 相同，建议使用不同密钥');
}

console.log('');

if (hasError) {
  console.log('\n==========================================');
  error('配置验证失败');
  console.log('==========================================\n');
  console.log('💡 快速生成密钥：\n');
  console.log('   node -e "console.log(\'JWT_SECRET=\' + require(\'crypto\').randomBytes(64).toString(\'hex\'))"');
  console.log('   node -e "console.log(\'JWT_REFRESH_SECRET=\' + require(\'crypto\').randomBytes(64).toString(\'hex\'))"\n');
  process.exit(1);
}

// 2. 测试 Access Token 生成
console.log('📋 步骤 2/5: 测试 Access Token 生成\n');

let testAccessToken;
const testUserId = '507f1f77bcf86cd799439011'; // 测试用的 MongoDB ObjectId
const testUserType = 'user';

try {
  testAccessToken = jwt.sign(
    { userId: testUserId, type: testUserType },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
  
  success('Access Token 生成成功');
  info(`Token 长度: ${testAccessToken.length}`);
  info(`Token 预览: ${testAccessToken.substring(0, 50)}...`);
  console.log('');
} catch (err) {
  error(`Access Token 生成失败: ${err.message}`);
  hasError = true;
}

// 3. 测试 Access Token 验证
console.log('📋 步骤 3/5: 测试 Access Token 验证\n');

try {
  const decoded = jwt.verify(testAccessToken, JWT_SECRET);
  
  if (decoded.userId === testUserId && decoded.type === testUserType) {
    success('Access Token 验证成功');
    info(`解码的用户ID: ${decoded.userId}`);
    info(`解码的用户类型: ${decoded.type}`);
  } else {
    error('Token 内容不匹配');
    hasError = true;
  }
  console.log('');
} catch (err) {
  error(`Access Token 验证失败: ${err.message}`);
  hasError = true;
}

// 4. 测试 Refresh Token 生成
console.log('📋 步骤 4/5: 测试 Refresh Token 生成\n');

let testRefreshToken;

try {
  testRefreshToken = jwt.sign(
    { userId: testUserId, type: testUserType },
    JWT_REFRESH_SECRET,
    { expiresIn: '30d' }
  );
  
  success('Refresh Token 生成成功');
  info(`Token 长度: ${testRefreshToken.length}`);
  info(`Token 预览: ${testRefreshToken.substring(0, 50)}...`);
  console.log('');
} catch (err) {
  error(`Refresh Token 生成失败: ${err.message}`);
  hasError = true;
}

// 5. 测试 Refresh Token 验证
console.log('📋 步骤 5/5: 测试 Refresh Token 验证\n');

try {
  const decoded = jwt.verify(testRefreshToken, JWT_REFRESH_SECRET);
  
  if (decoded.userId === testUserId && decoded.type === testUserType) {
    success('Refresh Token 验证成功');
    info(`解码的用户ID: ${decoded.userId}`);
    info(`解码的用户类型: ${decoded.type}`);
  } else {
    error('Refresh Token 内容不匹配');
    hasError = true;
  }
  console.log('');
} catch (err) {
  error(`Refresh Token 验证失败: ${err.message}`);
  hasError = true;
}

// 6. 测试错误密钥验证（应该失败）
console.log('📋 额外测试: 验证密钥隔离\n');

try {
  // 尝试用 JWT_SECRET 验证 Refresh Token（应该失败）
  jwt.verify(testRefreshToken, JWT_SECRET);
  error('安全问题：Refresh Token 可以用 Access Token 密钥验证');
  warning('这意味着 JWT_SECRET 和 JWT_REFRESH_SECRET 可能相同');
  hasError = true;
} catch (err) {
  success('密钥隔离正常：Refresh Token 无法用 Access Token 密钥验证');
}

try {
  // 尝试用 JWT_REFRESH_SECRET 验证 Access Token（应该失败）
  jwt.verify(testAccessToken, JWT_REFRESH_SECRET);
  error('安全问题：Access Token 可以用 Refresh Token 密钥验证');
  warning('这意味着 JWT_SECRET 和 JWT_REFRESH_SECRET 可能相同');
  hasError = true;
} catch (err) {
  success('密钥隔离正常：Access Token 无法用 Refresh Token 密钥验证');
}

console.log('');

// 最终结果
console.log('==========================================');
if (hasError) {
  error('配置验证失败');
  console.log('==========================================\n');
  console.log('请检查上述错误并修复后重试。\n');
  process.exit(1);
} else {
  success('所有测试通过！JWT 配置正确');
  console.log('==========================================\n');
  console.log('✨ JWT 配置已正确设置，可以正常使用。\n');
  
  console.log('📝 配置摘要：');
  console.log(`   - JWT_SECRET 长度: ${JWT_SECRET.length} 字符`);
  console.log(`   - JWT_REFRESH_SECRET 长度: ${JWT_REFRESH_SECRET.length} 字符`);
  console.log(`   - Access Token 有效期: ${process.env.JWT_ACCESS_EXPIRES_IN || '3h'} (默认: 3小时)`);
  console.log(`   - Refresh Token 有效期: ${process.env.JWT_REFRESH_EXPIRES_IN || '7d'} (默认: 7天)`);
  console.log(`   - Auto Login Token 有效期: ${process.env.JWT_AUTO_LOGIN_EXPIRES_IN || '7d'} (已废弃，仅用于兼容)`);
  console.log('');
  
  console.log('🔐 安全提示：');
  console.log('   - 不要将密钥提交到版本控制系统');
  console.log('   - 定期轮换密钥（建议每 3-6 个月）');
  console.log('   - 生产环境使用独立的密钥');
  console.log('   - 密钥长度建议至少 64 字符\n');
  
  process.exit(0);
}
