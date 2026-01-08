/**
 * 检查微信二维码创建配置
 * 验证 .env 文件中的微信登录配置是否正确
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
console.log('\n🔍 检查微信二维码创建配置...\n');

// 正确的微信公众号 AppID
const CORRECT_MP_APP_ID = 'wxaad6d835d5d6bb02';

// 获取环境变量
const WECHAT_REDIRECT_URI = process.env.WECHAT_REDIRECT_URI;

const WECHAT_MP_APP_ID = process.env.WECHAT_MP_APP_ID; // 微信公众号 AppID
const WECHAT_MP_APP_SECRET = process.env.WECHAT_MP_APP_SECRET;

console.log('📋 二维码创建相关配置:\n');

// 检查微信公众号配置（公众号网页授权）
console.log('微信公众号配置（公众号网页授权）:');
console.log(`   WECHAT_MP_APP_ID: ${WECHAT_MP_APP_ID || '❌ 未配置'}`);
if (WECHAT_MP_APP_ID) {
  if (WECHAT_MP_APP_ID === CORRECT_MP_APP_ID) {
    console.log('   ✅ AppID 正确');
  } else {
    console.log(`   ⚠️  AppID 不正确，当前值: ${WECHAT_MP_APP_ID}`);
    console.log(`   ✅ 正确值应该是: ${CORRECT_MP_APP_ID}`);
  }
}
console.log(`   WECHAT_MP_APP_SECRET: ${WECHAT_MP_APP_SECRET ? '✅ 已配置' : '❌ 未配置'}`);
console.log(`   WECHAT_REDIRECT_URI: ${WECHAT_REDIRECT_URI || '❌ 未配置（将使用默认值）'}`);
if (WECHAT_REDIRECT_URI) {
  if (WECHAT_REDIRECT_URI.includes('localhost')) {
    console.log('   ℹ️  使用本地开发环境回调地址');
  } else if (WECHAT_REDIRECT_URI.includes('https://')) {
    console.log('   ✅ 使用 HTTPS 生产环境回调地址');
  } else {
    console.log('   ⚠️  回调地址应该使用 HTTPS（生产环境）');
  }
}
console.log('');

// 二维码创建逻辑检查
console.log('📱 二维码创建逻辑:\n');
console.log('二维码创建使用的配置:');
console.log(`   - AppID: ${WECHAT_MP_APP_ID || '未配置（将导致创建失败）'}`);
console.log(`   - Redirect URI: ${WECHAT_REDIRECT_URI || 'https://kairos.xingjuai.icu/api/wechat-mp/message（默认值）'}`);
console.log('');

// 验证二维码 URL 格式（公众号网页授权）
if (WECHAT_MP_APP_ID && WECHAT_REDIRECT_URI) {
  const testUrl = `https://open.weixin.qq.com/connect/oauth2/authorize?appid=${WECHAT_MP_APP_ID}&redirect_uri=${encodeURIComponent(WECHAT_REDIRECT_URI)}&response_type=code&scope=snsapi_userinfo&state=test#wechat_redirect`;
  console.log('✅ 二维码 URL 格式正确');
  console.log(`   示例 URL: ${testUrl.substring(0, 100)}...`);
} else {
  console.log('❌ 二维码创建配置不完整');
  if (!WECHAT_MP_APP_ID) {
    console.log('   - 缺少 WECHAT_MP_APP_ID');
  }
  if (!WECHAT_MP_APP_SECRET) {
    console.log('   - 缺少 WECHAT_MP_APP_SECRET');
  }
  if (!WECHAT_REDIRECT_URI) {
    console.log('   - 缺少 WECHAT_REDIRECT_URI（将使用默认值）');
  }
}
console.log('');

// 总结
console.log('📝 配置说明:\n');
console.log('二维码创建需要以下配置:');
console.log('1. WECHAT_MP_APP_ID - 微信公众号的 AppID（用于公众号网页授权）');
console.log('2. WECHAT_MP_APP_SECRET - 微信公众号的 AppSecret');
console.log('3. WECHAT_REDIRECT_URI - 回调地址（生产环境应使用 HTTPS，默认: https://kairos.xingjuai.icu/api/wechat-mp/message）');
console.log('');

// 检查配置完整性
const isComplete = WECHAT_MP_APP_ID && WECHAT_MP_APP_SECRET;
if (isComplete) {
  console.log('✅ 二维码创建配置完整\n');
  process.exit(0);
} else {
  console.log('❌ 二维码创建配置不完整，请检查上述配置\n');
  process.exit(1);
}

