// 更新 Redis URI 到云服务器
const fs = require('fs');
const path = require('path');

const envPath = path.join(__dirname, '.env');
const cloudRedisUrl = 'redis://47.111.164.122:6379';

console.log('=== 更新 Redis URI 配置 ===\n');

if (!fs.existsSync(envPath)) {
  console.log('创建 .env 文件...');
  fs.writeFileSync(envPath, `REDIS_URL=${cloudRedisUrl}\n`, 'utf8');
  console.log('✅ .env 文件已创建');
} else {
  console.log('读取现有 .env 文件...');
  let content = fs.readFileSync(envPath, 'utf8');
  
  // 检查是否已有 REDIS_URL
  if (content.includes('REDIS_URL=')) {
    // 更新现有的 REDIS_URL
    content = content.replace(/REDIS_URL=.*/g, `REDIS_URL=${cloudRedisUrl}`);
    console.log('✅ 已更新 REDIS_URL');
  } else {
    // 添加新的 REDIS_URL
    content = content.trim() + `\nREDIS_URL=${cloudRedisUrl}\n`;
    console.log('✅ 已添加 REDIS_URL');
  }
  
  fs.writeFileSync(envPath, content, 'utf8');
}

console.log(`\n配置已更新为: ${cloudRedisUrl}`);
console.log('\n⚠️  请重启后端服务以使配置生效！');
console.log('   运行: npm start');

