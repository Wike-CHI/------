// 测试阿里云短信服务
// 使用方法: node scripts/testSMS.js <手机号>
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const smsService = require('../services/smsService');

const phone = process.argv[2] || '13165862311';

async function testSMS() {
  console.log('🧪 开始测试阿里云短信服务...\n');
  console.log(`📱 测试手机号: ${phone}\n`);

  // 1. 生成验证码
  console.log('1️⃣ 生成验证码...');
  const code = smsService.generateCode();
  console.log(`✅ 验证码: ${code}\n`);

  // 2. 存储验证码到 Redis
  console.log('2️⃣ 存储验证码到 Redis...');
  const storeResult = await smsService.storeCode(phone, code);
  if (storeResult) {
    console.log('✅ 验证码已存储到 Redis（5分钟过期）\n');
  } else {
    console.log('⚠️ 验证码存储失败（可能是 Redis 未连接）\n');
  }

  // 3. 发送短信
  console.log('3️⃣ 发送短信...');
  const sendResult = await smsService.sendCode(phone, code);
  
  if (sendResult.success) {
    console.log(`✅ ${sendResult.message}\n`);
  } else {
    console.log(`❌ 发送失败: ${sendResult.message}`);
    if (sendResult.code) {
      console.log(`   错误代码: ${sendResult.code}\n`);
    }
  }

  // 4. 验证验证码（模拟）
  console.log('4️⃣ 验证验证码...');
  const verifyResult = await smsService.verifyCode(phone, code);
  if (verifyResult.valid) {
    console.log(`✅ ${verifyResult.message}\n`);
  } else {
    console.log(`❌ ${verifyResult.message}\n`);
  }

  // 5. 再次验证（应该失败，因为已使用）
  console.log('5️⃣ 再次验证验证码（应该失败）...');
  const verifyResult2 = await smsService.verifyCode(phone, code);
  if (verifyResult2.valid) {
    console.log(`⚠️ 验证码仍有效（不应该发生）\n`);
  } else {
    console.log(`✅ ${verifyResult2.message}（符合预期）\n`);
  }

  console.log('🎉 测试完成！');
  process.exit(0);
}

testSMS().catch((error) => {
  console.error('❌ 测试失败:', error);
  process.exit(1);
});

