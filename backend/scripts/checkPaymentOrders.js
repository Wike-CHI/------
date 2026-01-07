const mongoose = require('mongoose');
const PaymentOrder = require('../models/PaymentOrder');
const User = require('../models/User');
const Subscription = require('../models/Subscription');
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
async function checkPaymentOrders() {
  try {
    // 连接数据库
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ 数据库连接成功');

    // 查询最近10个订单
    const orders = await PaymentOrder.find()
      .sort({ created_at: -1 })
      .limit(10)
      .lean();

    console.log('\n📋 最近10个支付订单：\n');
    
    for (const order of orders) {
      console.log('==========================================');
      console.log(`订单号: ${order.order_no}`);
      console.log(`产品类型: ${order.product_type}`);
      console.log(`产品ID: ${order.product_id}`);
      console.log(`用户ID: ${order.user_id}`);
      console.log(`金额: ${order.amount} ${order.currency}`);
      console.log(`支付状态: ${order.payment_status}`);
      console.log(`支付宝交易号: ${order.alipay_trade_no || '无'}`);
      console.log(`创建时间: ${order.created_at}`);
      console.log(`支付时间: ${order.paid_at || '未支付'}`);
      
      // 如果订单已支付，检查用户状态
      if (order.payment_status === 'paid') {
        const user = await User.findById(order.user_id).select('username role credits_balance');
        console.log(`用户: ${user?.username} | 角色: ${user?.role} | 积分: ${user?.credits_balance}`);
        
        if (order.product_type === 'subscription') {
          const subscription = await Subscription.findOne({ 
            user_id: order.user_id,
            transaction_id: order.alipay_trade_no || order.order_no 
          });
          console.log(`订阅状态: ${subscription ? '已创建' : '❌ 未创建'}`);
          if (subscription) {
            console.log(`  - 订阅ID: ${subscription._id}`);
            console.log(`  - 状态: ${subscription.status}`);
            console.log(`  - 结束日期: ${subscription.end_date}`);
          }
        }
      }
      console.log('');
    }

    // 查询待支付订单
    const pendingOrders = await PaymentOrder.find({ 
      payment_status: 'pending',
      created_at: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } // 最近24小时
    }).sort({ created_at: -1 });

    console.log(`\n⏳ 最近24小时待支付订单数: ${pendingOrders.length}`);
    if (pendingOrders.length > 0) {
      console.log('\n详细信息：');
      for (const order of pendingOrders) {
        console.log(`  - 订单号: ${order.order_no}`);
        console.log(`    产品类型: ${order.product_type}`);
        console.log(`    金额: ${order.amount}`);
        console.log(`    创建时间: ${order.created_at}`);
      }
    }

    mongoose.disconnect();
    console.log('\n✅ 检查完成');
    
  } catch (error) {
    console.error('❌ 错误:', error);
    mongoose.disconnect();
    process.exit(1);
  }
}

checkPaymentOrders();

