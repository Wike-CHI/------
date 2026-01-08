/**
 * 检查微信登录 AppID 配置
 * 正确的 AppID: wxaad6d835d5d6bb02
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
console.log('\n🔍 检查微信登录 AppID 配置...\n');

const CORRECT_APP_ID = 'wxaad6d835d5d6bb02';

// 检查微信公众号登录配置（公众号内登录）
const WECHAT_MP_APP_ID = process.env.WECHAT_MP_APP_ID;
const WECHAT_MP_APP_SECRET = process.env.WECHAT_MP_APP_SECRET;

console.log('📋 配置检查结果:\n');

// 检查微信公众号登录
console.log('微信公众号登录（公众号内登录）:');
console.log(`   WECHAT_MP_APP_ID: ${WECHAT_MP_APP_ID || '❌ 未配置'}`);
if (WECHAT_MP_APP_ID) {
  if (WECHAT_MP_APP_ID === CORRECT_APP_ID) {
    console.log('   ✅ AppID 正确');
  } else {
    console.log(`   ⚠️  AppID 不正确，当前值: ${WECHAT_MP_APP_ID}`);
    console.log(`   ✅ 正确值应该是: ${CORRECT_APP_ID}`);
  }
}
console.log(`   WECHAT_MP_APP_SECRET: ${WECHAT_MP_APP_SECRET ? '已配置' : '❌ 未配置'}`);
console.log('');

// 总结
console.log('📝 配置说明:\n');
console.log('正确的 AppID 应该是: wxaad6d835d5d6bb02\n');

if (WECHAT_MP_APP_ID === CORRECT_APP_ID) {
  console.log('✅ 微信登录 AppID 配置正确！\n');
  process.exit(0);
} else {
  console.log('⚠️  发现配置问题，请检查以下配置:\n');
  
  if (WECHAT_MP_APP_ID !== CORRECT_APP_ID) {
    console.log('请在 kairos-backend/.env 文件中设置:');
    console.log(`WECHAT_MP_APP_ID=${CORRECT_APP_ID}`);
    console.log('');
  }
  
  process.exit(1);
}

