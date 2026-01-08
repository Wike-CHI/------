/**
 * 验证微信配置是否正确
 * 按照用户提供的正确配置进行验证
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
console.log('\n🔍 验证微信配置...\n');

// 用户提供的正确配置
const CORRECT_CONFIG = {
  WECHAT_MP_APP_ID: 'wxaad6d835d5d6bb02',
  WECHAT_MP_APP_SECRET: 'f25692b0ed6d2c0449a34e89290aa651',
  WECHAT_MP_TOKEN: '3f2a8b9c1d4e5f6a7b8c9d0e1f2a3b4c',
  WECHAT_MP_ENCODING_AES_KEY: 'V2OZHfkzF0wsCxkNsl1OEMMtgmQWA3118bp0iBIjzIT',
  WECHAT_REDIRECT_URI: 'https://kairos.xingjuai.icu/api/wechat-mp/message'
};

console.log('📋 配置验证结果:\n');

let allCorrect = true;

// 验证每个配置项
Object.entries(CORRECT_CONFIG).forEach(([key, correctValue]) => {
  const currentValue = process.env[key];
  const isConfigured = currentValue && currentValue.trim() !== '';
  const isCorrect = currentValue === correctValue;
  
  if (isConfigured && isCorrect) {
    console.log(`✅ ${key}: 配置正确`);
  } else if (isConfigured && !isCorrect) {
    console.log(`❌ ${key}: 配置不正确`);
    console.log(`   当前值: ${currentValue}`);
    console.log(`   正确值: ${correctValue}`);
    allCorrect = false;
  } else {
    console.log(`❌ ${key}: 未配置`);
    console.log(`   正确值: ${correctValue}`);
    allCorrect = false;
  }
});

console.log('\n📝 正确的配置应该是:\n');
Object.entries(CORRECT_CONFIG).forEach(([key, value]) => {
  console.log(`${key}=${value}`);
});

console.log('\n');

if (allCorrect) {
  console.log('✅ 所有微信配置都正确！\n');
  process.exit(0);
} else {
  console.log('❌ 配置不正确，请检查上述提示\n');
  process.exit(1);
}

