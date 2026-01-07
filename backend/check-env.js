// 检查环境变量配置
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '.env') });
const path = require('path');
const fs = require('fs');

console.log('=== 环境变量检查 ===\n');

// 检查 .env 文件是否存在
const envPath = path.join(__dirname, '.env');
const envExists = fs.existsSync(envPath);
console.log(`.env 文件存在: ${envExists ? '✅' : '❌'}`);

if (envExists) {
  const envContent = fs.readFileSync(envPath, 'utf8');
  const hasMongoUri = envContent.includes('MONGODB_URI');
  console.log(`包含 MONGODB_URI: ${hasMongoUri ? '✅' : '❌'}`);
  
  if (hasMongoUri) {
    const lines = envContent.split('\n');
    const mongoLine = lines.find(line => line.trim().startsWith('MONGODB_URI'));
    if (mongoLine) {
      console.log(`MONGODB_URI 配置: ${mongoLine.trim()}`);
    }
  }
}

console.log('\n当前环境变量值:');
console.log(`MONGODB_URI: ${process.env.MONGODB_URI || '❌ 未设置'}`);

if (process.env.MONGODB_URI) {
  const uri = process.env.MONGODB_URI;
  if (uri.includes('47.111.164.122')) {
    console.log('\n✅ 已配置为云服务器 MongoDB');
  } else if (uri.includes('localhost') || uri.includes('127.0.0.1')) {
    console.log('\n⚠️  当前配置为本地 MongoDB');
  } else {
    console.log('\n❓ 未知的 MongoDB 配置');
  }
} else {
  console.log('\n❌ MONGODB_URI 未设置，将使用默认值: mongodb://localhost:27017/naodongai');
}

