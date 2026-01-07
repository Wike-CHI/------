// 测试 Redis 连接和短信验证码存储
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const { createRedisClient, healthCheck } = require('../config/redis');
const smsService = require('../services/smsService');
const CacheManager = require('../utils/cacheManager');

const phone = process.argv[2] || '13165862311';

async function testRedisSMS() {
  console.log('='.repeat(60));
  console.log('🧪 Redis + SMS 完整测试');
  console.log('='.repeat(60));
  console.log();

  // 1. 测试 Redis 连接
  console.log('1️⃣ 测试 Redis 连接...');
  try {
    const client = await createRedisClient();
    if (client) {
      const health = await healthCheck();
      if (health.connected) {
        console.log('   ✅ Redis 连接成功');
        console.log(`   📊 状态: ${health.status}`);
        console.log(`   🕐 时间: ${health.timestamp}\n`);
      } else {
        console.log('   ❌ Redis 连接失败');
        console.log(`   📊 状态: ${health.status}`);
        if (health.error) {
          console.log(`   ⚠️ 错误: ${health.error}\n`);
        }
        return;
      }
    } else {
      console.log('   ❌ 无法创建 Redis 客户端\n');
      return;
    }
  } catch (error) {
    console.log('   ❌ Redis 连接异常:', error.message, '\n');
    return;
  }

  // 2. 测试验证码存储
  console.log('2️⃣ 测试验证码存储到 Redis...');
  const code = smsService.generateCode();
  console.log(`   🔑 生成的验证码: ${code}`);
  
  const storeResult = await smsService.storeCode(phone, code);
  if (storeResult) {
    console.log('   ✅ 验证码已存储到 Redis\n');
  } else {
    console.log('   ❌ 验证码存储失败\n');
    return;
  }

  // 3. 测试验证码读取
  console.log('3️⃣ 测试从 Redis 读取验证码...');
  const storedCode = await smsService.getCode(phone);
  if (storedCode === code) {
    console.log(`   ✅ 验证码读取成功: ${storedCode}\n`);
  } else {
    console.log(`   ❌ 验证码读取失败: 期望 ${code}, 实际 ${storedCode}\n`);
    return;
  }

  // 4. 测试验证码验证
  console.log('4️⃣ 测试验证码验证...');
  const verifyResult = await smsService.verifyCode(phone, code);
  if (verifyResult.valid) {
    console.log(`   ✅ ${verifyResult.message}\n`);
  } else {
    console.log(`   ❌ ${verifyResult.message}\n`);
    return;
  }

  // 5. 测试验证码一次性使用（再次验证应该失败）
  console.log('5️⃣ 测试验证码一次性使用（再次验证应该失败）...');
  const verifyResult2 = await smsService.verifyCode(phone, code);
  if (!verifyResult2.valid) {
    console.log(`   ✅ ${verifyResult2.message}（符合预期）\n`);
  } else {
    console.log(`   ⚠️ 验证码仍有效（不应该发生）\n`);
  }

  // 6. 测试发送短信（可选，避免重复发送）
  console.log('6️⃣ 测试短信发送（跳过，避免重复发送）...');
  console.log('   ℹ️ 如需测试发送，请单独运行: node scripts/testSMSDetailed.js\n');

  console.log('='.repeat(60));
  console.log('🎉 Redis + SMS 测试完成！');
  console.log('='.repeat(60));
  
  process.exit(0);
}

testRedisSMS().catch((error) => {
  console.error('❌ 测试失败:', error);
  process.exit(1);
});

