// 检查并修复 Redis 只读模式问题
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const { createRedisClient, healthCheck } = require('../config/redis');

async function checkRedisMode() {
  console.log('='.repeat(60));
  console.log('🔍 Redis 连接状态检查');
  console.log('='.repeat(60));
  console.log();

  try {
    const client = await createRedisClient();
    if (!client) {
      console.log('❌ 无法创建 Redis 客户端');
      process.exit(1);
    }

    // 等待连接就绪
    await new Promise(resolve => setTimeout(resolve, 1000));

    const health = await healthCheck();
    console.log('📊 连接状态:', health.status);
    console.log('✅ 连接状态:', health.connected ? '已连接' : '未连接');
    console.log();

    if (!health.connected) {
      console.log('❌ Redis 未连接');
      process.exit(1);
    }

    // 测试写入操作
    console.log('🧪 测试写入操作...');
    try {
      await client.setEx('test:write', 10, 'test-value');
      const value = await client.get('test:write');
      if (value === 'test-value') {
        console.log('✅ 写入测试成功');
        await client.del('test:write');
      } else {
        console.log('⚠️ 写入测试异常：值不匹配');
      }
    } catch (error) {
      if (error.message && error.message.includes('READONLY')) {
        console.log('❌ Redis 处于只读模式');
        console.log();
        console.log('💡 解决方案:');
        console.log('1. 检查 Redis 配置，确认不是连接到只读副本');
        console.log('2. 检查 REDIS_URL 环境变量，确保连接到主节点');
        console.log('3. 如果使用 Redis 集群，确保连接到可写节点');
        console.log('4. 检查 Redis 服务器配置，确认允许写入');
      } else {
        console.log('❌ 写入测试失败:', error.message);
      }
    }

    console.log();
    console.log('='.repeat(60));
    process.exit(0);
  } catch (error) {
    console.error('❌ 检查失败:', error.message);
    process.exit(1);
  }
}

checkRedisMode();

