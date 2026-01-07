const mongoose = require('mongoose');
const path = require('path');
const User = require('../models/User');
const Subscription = require('../models/Subscription');
const SubscriptionPlan = require('../models/SubscriptionPlan');
const PaymentOrder = require('../models/PaymentOrder');
const CreditRecord = require('../models/CreditRecord');

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });

async function verifyUserSubscription(username) {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ 数据库连接成功\n');

    // 查询用户
    const user = await User.findOne({ username }).select('username role credits_balance created_at');
    if (!user) {
      console.log('❌ 用户不存在:', username);
      mongoose.disconnect();
      return;
    }

    console.log('👤 用户信息：');
    console.log('  - 用户名:', user.username);
    console.log('  - 角色:', user.role);
    console.log('  - 积分余额:', user.credits_balance);
    console.log('  - 注册时间:', user.created_at);
    console.log('');

    // 查询活跃订阅
    const activeSubscriptions = await Subscription.find({
      user_id: user._id,
      status: 'active',
      end_date: { $gt: new Date() }
    })
      .populate('plan_id', 'name duration_days benefits')
      .sort({ created_at: -1 });

    console.log(`📋 活跃订阅数: ${activeSubscriptions.length}\n`);

    if (activeSubscriptions.length > 0) {
      for (const sub of activeSubscriptions) {
        console.log('==========================================');
        console.log('订阅ID:', sub._id);
        console.log('套餐:', sub.plan_id?.name || '未知');
        const durationText = sub.plan_id?.duration_days >= 365 
          ? `${Math.floor(sub.plan_id.duration_days / 365)}年` 
          : sub.plan_id?.duration_days >= 30 
          ? `${Math.floor(sub.plan_id.duration_days / 30)}个月` 
          : `${sub.plan_id?.duration_days}天`;
        console.log('时长:', durationText);
        console.log('每月积分:', sub.plan_id?.benefits?.monthly_credits || 0);
        console.log('状态:', sub.status);
        console.log('开始日期:', sub.start_date);
        console.log('结束日期:', sub.end_date);
        console.log('支付金额:', sub.amount_paid, sub.currency);
        console.log('授予积分:', sub.credits_granted);
        console.log('已使用积分:', sub.credits_used);
        console.log('');
      }
    }

    // 查询最近支付订单
    const recentOrders = await PaymentOrder.find({
      user_id: user._id,
      payment_status: 'paid'
    })
      .sort({ paid_at: -1 })
      .limit(5);

    console.log(`💳 最近5个已支付订单：\n`);

    for (const order of recentOrders) {
      console.log('==========================================');
      console.log('订单号:', order.order_no);
      console.log('产品类型:', order.product_type);
      console.log('金额:', order.amount, order.currency);
      console.log('支付宝交易号:', order.alipay_trade_no);
      console.log('支付时间:', order.paid_at);
      console.log('');
    }

    // 查询积分记录
    const creditRecords = await CreditRecord.find({ user_id: user._id })
      .sort({ created_at: -1 })
      .limit(10)
      .lean();

    console.log('\n💰 最近10条积分记录：\n');
    if (creditRecords.length === 0) {
      console.log('❌ 暂无积分记录\n');
    } else {
      for (const record of creditRecords) {
        console.log('==========================================');
        console.log('类型:', record.type);
        console.log('金额:', record.amount > 0 ? `+${record.amount}` : record.amount);
        console.log('描述:', record.description);
        console.log('余额变化:', `${record.balance_before} → ${record.balance_after}`);
        console.log('时间:', record.created_at);
        if (record.metadata?.order_no) {
          console.log('关联订单:', record.metadata.order_no);
        }
        console.log('');
      }
    }

    mongoose.disconnect();
    console.log('✅ 验证完成');
    
  } catch (error) {
    console.error('❌ 错误:', error);
    mongoose.disconnect();
    process.exit(1);
  }
}

// 从命令行参数获取用户名
const username = process.argv[2];
if (!username) {
  console.log('用法: node verifyUserSubscription.js <用户名>');
  console.log('示例: node verifyUserSubscription.js OUSE');
  process.exit(1);
}

verifyUserSubscription(username);

