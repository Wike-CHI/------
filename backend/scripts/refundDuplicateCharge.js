const mongoose = require('mongoose');
const path = require('path');
const User = require('../models/User');
const CreditRecord = require('../models/CreditRecord');

// 加载环境变量
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });

/**
 * 退回因重复扣减而多扣的积分
 */
async function refundDuplicateCharge(username, amount, reason) {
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
    console.log('  - 当前积分余额:', user.credits_balance);
    console.log('');

    // 退回积分
    const balanceBefore = user.credits_balance;
    const updatedUser = await User.findByIdAndUpdate(
      user._id,
      {
        $inc: { credits_balance: amount }
      },
      { new: true }
    );

    // 创建积分记录
    await CreditRecord.create({
      user_id: user._id,
      type: 'bonus',
      amount: amount,
      balance_before: balanceBefore,
      balance_after: updatedUser.credits_balance,
      description: reason || '系统补偿：修复重复扣减问题',
      metadata: {
        admin_operation: {
          operation_type: 'add',
          reason: 'duplicate_charge_fix'
        }
      }
    });

    console.log('✅ 积分已退回：');
    console.log(`  - 退回数量: +${amount} 积分`);
    console.log(`  - 退回前余额: ${balanceBefore}`);
    console.log(`  - 退回后余额: ${updatedUser.credits_balance}`);
    console.log('');

    mongoose.disconnect();
  } catch (error) {
    console.error('❌ 错误:', error.message);
    mongoose.disconnect();
  }
}

// 获取命令行参数
const username = process.argv[2];
const amount = parseInt(process.argv[3]);
const reason = process.argv[4];

if (!username || !amount) {
  console.log('❌ 缺少参数');
  console.log('用法: node refundDuplicateCharge.js <用户名> <积分数量> [原因]');
  console.log('示例: node refundDuplicateCharge.js OUSE 10 "修复scene-change重复扣减"');
  process.exit(1);
}

refundDuplicateCharge(username, amount, reason);

