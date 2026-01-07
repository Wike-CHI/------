// 检查Redis环境变量配置
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '.env') });
const path = require('path');
const fs = require('fs');

console.log('=== Redis 环境变量检查 ===\n');

// 检查 .env 文件是否存在
const envPath = path.join(__dirname, '.env');
const envExists = fs.existsSync(envPath);
console.log(`.env 文件存在: ${envExists ? '✅' : '❌'}`);

if (envExists) {
  const envContent = fs.readFileSync(envPath, 'utf8');
  const hasRedisUrl = envContent.includes('REDIS_URL');
  const hasRedisPassword = envContent.includes('REDIS_PASSWORD');
  
  console.log(`包含 REDIS_URL: ${hasRedisUrl ? '✅' : '❌'}`);
  console.log(`包含 REDIS_PASSWORD: ${hasRedisPassword ? '✅' : '❌'}`);
  
  if (hasRedisUrl) {
    const lines = envContent.split('\n');
    const redisUrlLine = lines.find(line => line.trim().startsWith('REDIS_URL'));
    if (redisUrlLine) {
      console.log(`REDIS_URL 配置: ${redisUrlLine.trim()}`);
    }
  }
}

console.log('\n当前环境变量值:');
console.log(`REDIS_URL: ${process.env.REDIS_URL || '❌ 未设置（将使用默认值: redis://localhost:6379）'}`);
console.log(`REDIS_PASSWORD: ${process.env.REDIS_PASSWORD ? '✅ 已设置' : '❌ 未设置'}`);

if (process.env.REDIS_URL) {
  const url = process.env.REDIS_URL;
  if (url.includes('47.111.164.122')) {
    console.log('\n✅ 已配置为云服务器 Redis');
  } else if (url.includes('localhost') || url.includes('127.0.0.1')) {
    console.log('\n⚠️  当前配置为本地 Redis');
  } else {
    console.log('\n❓ 未知的 Redis 配置');
  }
} else {
  console.log('\n❌ REDIS_URL 未设置，将使用默认值: redis://localhost:6379');
}

