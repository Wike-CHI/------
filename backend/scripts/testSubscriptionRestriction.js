const mongoose = require('mongoose');
const path = require('path');
const User = require('../models/User');
const Subscription = require('../models/Subscription');

// 加载环境变量
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });

/**
 * 测试订阅限制逻辑
 */
async function testSubscriptionRestriction(username) {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ 数据库连接成功\n');

    // 查询用户
    const user = await User.findOne({ username });
    if (!user) {
      console.log('❌ 用户不存在:', username);
      mongoose.disconnect();
      return;
    }

    console.log('👤 用户信息：');
    console.log('  - 用户名:', user.username);
    console.log('  - 用户ID:', user._id);
    console.log('  - 角色:', user.role);
    console.log('  - 积分余额:', user.credits_balance);
    console.log('');

    // 查询活跃订阅
    const activeSubscription = await Subscription.findOne({
      user_id: user._id,
      status: 'active',
      end_date: { $gt: new Date() }
    });

    console.log('📋 订阅状态检查：');
    if (activeSubscription) {
      console.log('  ✅ 有活跃订阅');
      console.log('  - 订阅ID:', activeSubscription._id);
      console.log('  - 结束日期:', activeSubscription.end_date);
      console.log('  - 状态:', activeSubscription.status);
      console.log('');
      console.log('🚫 结论: 该用户不能再次订阅，直到当前订阅过期');
    } else {
      console.log('  ❌ 无活跃订阅');
      console.log('');
      console.log('✅ 结论: 该用户可以订阅套餐');
    }

    console.log('\n==========================================');
    console.log('🔍 验证逻辑：');
    console.log(`  - 用户角色为 premium: ${user.role === 'premium' ? '✅ 是' : '❌ 否'}`);
    console.log(`  - 有活跃订阅: ${activeSubscription ? '✅ 是' : '❌ 否'}`);
    console.log(`  - 是否可以订阅: ${!activeSubscription ? '✅ 可以' : '🚫 不可以'}`);
    console.log('==========================================\n');

    mongoose.disconnect();
  } catch (error) {
    console.error('❌ 错误:', error.message);
    mongoose.disconnect();
  }
}

// 获取命令行参数
const username = process.argv[2] || 'OUSE';
testSubscriptionRestriction(username);

