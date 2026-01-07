// 更新 MongoDB URI 到云服务器
const fs = require('fs');
const path = require('path');

const envPath = path.join(__dirname, '.env');
const cloudUri = 'mongodb://admin:admin123@47.111.164.122:27017/naodongAI?authSource=admin';

console.log('=== 更新 MongoDB URI 配置 ===\n');

if (!fs.existsSync(envPath)) {
  console.log('创建 .env 文件...');
  fs.writeFileSync(envPath, `MONGODB_URI=${cloudUri}\n`, 'utf8');
  console.log('✅ .env 文件已创建');
} else {
  console.log('读取现有 .env 文件...');
  let content = fs.readFileSync(envPath, 'utf8');
  
  // 检查是否已有 MONGODB_URI
  if (content.includes('MONGODB_URI=')) {
    // 更新现有的 MONGODB_URI
    content = content.replace(/MONGODB_URI=.*/g, `MONGODB_URI=${cloudUri}`);
    console.log('✅ 已更新 MONGODB_URI');
  } else {
    // 添加新的 MONGODB_URI
    content = content.trim() + `\nMONGODB_URI=${cloudUri}\n`;
    console.log('✅ 已添加 MONGODB_URI');
  }
  
  fs.writeFileSync(envPath, content, 'utf8');
}

console.log(`\n配置已更新为: ${cloudUri}`);
console.log('\n⚠️  请重启后端服务以使配置生效！');
console.log('   运行: npm start');

