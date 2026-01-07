// 详细测试阿里云短信服务
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const smsService = require('../services/smsService');

const phone = process.argv[2] || '13165862311';

async function testSMSDetailed() {
  console.log('='.repeat(50));
  console.log('🧪 阿里云短信服务详细测试');
  console.log('='.repeat(50));
  console.log();

  // 检查配置状态
  console.log('📋 配置检查:');
  console.log(`  AccessKeyId: ${process.env.ALIBABA_ACCESS_KEY_ID ? '✅ 已配置' : '❌ 未配置'}`);
  console.log(`  AccessKeySecret: ${process.env.ALIBABA_ACCESS_KEY_SECRET ? '✅ 已配置' : '❌ 未配置'}`);
  console.log(`  SignName: ${process.env.ALIBABA_SMS_SIGN_NAME || '❌ 未配置'}`);
  console.log(`  TemplateCode: ${process.env.ALIBABA_SMS_TEMPLATE_CODE || '❌ 未配置'}`);
  console.log(`  SDK状态: ${smsService.client ? '✅ 已初始化（真实模式）' : '⚠️ 未初始化（模拟模式）'}`);
  console.log();

  if (!smsService.client) {
    console.log('⚠️ 警告: SMS SDK 未初始化，将使用模拟模式');
    console.log('   请检查环境变量配置\n');
  }

  // 生成验证码
  console.log('1️⃣ 生成验证码...');
  const code = smsService.generateCode();
  console.log(`   ✅ 验证码: ${code}\n`);

  // 发送短信
  console.log('2️⃣ 发送短信到手机号:', phone);
  console.log('   正在发送...\n');
  
  const sendResult = await smsService.sendCode(phone, code);
  
  if (sendResult.success) {
    if (sendResult.message.includes('模拟模式')) {
      console.log('   ⚠️ 模拟模式:', sendResult.message);
      console.log('   📝 提示: 这是模拟发送，不会真实发送短信');
    } else {
      console.log('   ✅', sendResult.message);
      console.log('   📱 短信已真实发送到手机号:', phone);
      console.log('   🔑 验证码:', code);
    }
  } else {
    console.log('   ❌ 发送失败:', sendResult.message);
    if (sendResult.code) {
      console.log('   📋 错误代码:', sendResult.code);
    }
  }
  console.log();

  // 测试验证码存储（如果 Redis 可用）
  console.log('3️⃣ 测试验证码存储...');
  const storeResult = await smsService.storeCode(phone, code);
  if (storeResult) {
    console.log('   ✅ 验证码已存储到 Redis');
    
    // 验证验证码
    const verifyResult = await smsService.verifyCode(phone, code);
    if (verifyResult.valid) {
      console.log('   ✅ 验证码验证成功:', verifyResult.message);
    } else {
      console.log('   ❌ 验证码验证失败:', verifyResult.message);
    }
  } else {
    console.log('   ⚠️ Redis 未连接，无法存储验证码');
    console.log('   📝 提示: 这不会影响短信发送，但会影响验证码验证功能');
  }
  console.log();

  console.log('='.repeat(50));
  console.log('🎉 测试完成！');
  console.log('='.repeat(50));
  
  process.exit(0);
}

testSMSDetailed().catch((error) => {
  console.error('❌ 测试失败:', error);
  process.exit(1);
});

