/**
 * 检查微信登录配置是否完整
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '.env') });

console.log('\n🔍 检查微信登录配置...\n');

const requiredEnvVars = [
  'WECHAT_MP_APP_ID',
  'WECHAT_MP_APP_SECRET',
  'WECHAT_MP_TOKEN',
  'WECHAT_MP_ENCODING_AES_KEY'
];

let allConfigured = true;

// 期望的配置值
const expectedConfig = {
  WECHAT_MP_APP_ID: 'wxaad6d835d5d6bb02',
  WECHAT_MP_APP_SECRET: 'f25692b0ed6d2c0449a34e89290aa651',
  WECHAT_MP_TOKEN: '3f2a8b9c1d4e5f6a7b8c9d0e1f2a3b4c',
  WECHAT_MP_ENCODING_AES_KEY: 'V2OZHfkzF0wsCxkNsl1OEMMtgmQWA3118bp0iBIjzIT'
};

console.log('📋 配置检查结果:\n');

requiredEnvVars.forEach(varName => {
  const value = process.env[varName];
  const expected = expectedConfig[varName];
  const isConfigured = value && value.trim() !== '';
  const isCorrect = value === expected;
  
  if (isConfigured && isCorrect) {
    console.log(`✅ ${varName}: 已配置且正确`);
  } else if (isConfigured && !isCorrect) {
    console.log(`⚠️  ${varName}: 已配置但值不匹配`);
    console.log(`   当前值: ${value ? value.substring(0, 20) + '...' : '空'}`);
    console.log(`   期望值: ${expected ? expected.substring(0, 20) + '...' : '空'}`);
    allConfigured = false;
  } else {
    console.log(`❌ ${varName}: 未配置`);
    console.log(`   请在 .env 文件中添加: ${varName}=${expected}`);
    allConfigured = false;
  }
});

console.log('\n📝 配置说明:\n');
console.log('请在 kairos-backend/.env 文件中添加以下配置:');
console.log('');
requiredEnvVars.forEach(varName => {
  console.log(`${varName}=${expectedConfig[varName]}`);
});

console.log('\n📡 服务器URL配置:\n');
console.log('微信公众号后台服务器URL应设置为:');
console.log('https://kairos.xingjuai.icu/api/wechat-mp/message');
console.log('');

if (allConfigured) {
  console.log('✅ 所有配置已正确设置！\n');
  console.log('📋 下一步:');
  console.log('1. 确保微信公众号后台已配置服务器URL和Token');
  console.log('2. 确保Redis服务正常运行（登录状态存储在Redis中）');
  console.log('3. 重启后端服务使配置生效');
  console.log('4. 测试微信登录功能\n');
  process.exit(0);
} else {
  console.log('❌ 配置不完整，请根据上述提示配置环境变量\n');
  process.exit(1);
}

