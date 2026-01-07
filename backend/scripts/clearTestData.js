/**
 * 清空测试数据脚本
 * 清空以下测试数据：
 * 1. 积分记录（CreditRecord）
 * 2. 用户积分记录（UserCredit）
 * 3. 支付订单（PaymentOrder）
 * 4. AI工具使用次数（AITool.usage_count）
 * 5. 订阅使用统计（Subscription.usage_stats）
 * 6. AI生成记录（AIGeneration）
 * 7. 用户积分余额重置为0
 * 
 * 使用方法：
 * node scripts/clearTestData.js
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const CreditRecord = require('../models/CreditRecord');
const UserCredit = require('../models/UserCredit');
const PaymentOrder = require('../models/PaymentOrder');
const AITool = require('../models/AiTool');
const Subscription = require('../models/Subscription');
const AIGeneration = require('../models/AIGeneration');
const User = require('../models/User');

// 连接数据库
const connectDB = async () => {
  try {
    const mongoURI = process.env.MONGODB_URI || 'mongodb://localhost:27017/naodong';
    await mongoose.connect(mongoURI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log('✅ MongoDB 连接成功');
  } catch (error) {
    console.error('❌ MongoDB 连接失败:', error);
    process.exit(1);
  }
};

// 清空测试数据
const clearTestData = async () => {
  try {
    // 安全确认
    const readline = require('readline');
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });

    const answer = await new Promise((resolve) => {
      rl.question('\n⚠️  警告：此操作将清空所有测试数据，包括：\n' +
        '   - 所有积分记录\n' +
        '   - 所有用户积分记录\n' +
        '   - 所有支付订单\n' +
        '   - 所有AI工具使用统计\n' +
        '   - 所有订阅使用统计\n' +
        '   - 所有AI生成记录\n' +
        '   - 所有用户积分余额将重置为0\n\n' +
        '⚠️  此操作不可恢复！\n\n' +
        '请输入 "YES" 确认清空测试数据: ', (answer) => {
        rl.close();
        resolve(answer);
      });
    });

    if (answer !== 'YES') {
      console.log('❌ 操作已取消');
      return;
    }

    console.log('\n🧹 开始清空测试数据...\n');

    // 1. 清空积分记录（CreditRecord）
    console.log('1️⃣  清空积分记录（CreditRecord）...');
    const creditRecordsResult = await CreditRecord.deleteMany({});
    console.log(`   ✅ 已删除 ${creditRecordsResult.deletedCount} 条积分记录`);

    // 2. 清空用户积分记录（UserCredit）
    console.log('2️⃣  清空用户积分记录（UserCredit）...');
    const userCreditsResult = await UserCredit.deleteMany({});
    console.log(`   ✅ 已删除 ${userCreditsResult.deletedCount} 条用户积分记录`);

    // 3. 清空支付订单（PaymentOrder）
    console.log('3️⃣  清空支付订单（PaymentOrder）...');
    const paymentOrdersResult = await PaymentOrder.deleteMany({});
    console.log(`   ✅ 已删除 ${paymentOrdersResult.deletedCount} 条支付订单`);

    // 4. 重置AI工具使用次数
    console.log('4️⃣  重置AI工具使用次数（AITool.usage_count）...');
    const toolsResult = await AITool.updateMany(
      {},
      {
        $set: {
          usage_count: 0,
          success_rate: 0,
          average_processing_time: 0
        }
      }
    );
    console.log(`   ✅ 已重置 ${toolsResult.modifiedCount} 个工具的使用统计`);

    // 5. 重置订阅使用统计
    console.log('5️⃣  重置订阅使用统计（Subscription.usage_stats）...');
    const subscriptionsResult = await Subscription.updateMany(
      {},
      {
        $set: {
          'usage_stats.total_generations': 0,
          'usage_stats.total_processing_time': 0,
          'usage_stats.favorite_tools': [],
          credits_used: 0
        }
      }
    );
    console.log(`   ✅ 已重置 ${subscriptionsResult.modifiedCount} 个订阅的使用统计`);

    // 6. 清空AI生成记录（AIGeneration）
    console.log('6️⃣  清空AI生成记录（AIGeneration）...');
    const generationsResult = await AIGeneration.deleteMany({});
    console.log(`   ✅ 已删除 ${generationsResult.deletedCount} 条AI生成记录`);

    // 7. 重置用户积分余额为0
    console.log('7️⃣  重置用户积分余额为0...');
    const usersResult = await User.updateMany(
      {},
      {
        $set: {
          credits_balance: 0
        }
      }
    );
    console.log(`   ✅ 已重置 ${usersResult.modifiedCount} 个用户的积分余额为0`);

    console.log('\n✅ 所有测试数据已清空完成！\n');

    // 打印汇总信息
    console.log('📊 清空汇总：');
    console.log(`   - 积分记录：${creditRecordsResult.deletedCount} 条`);
    console.log(`   - 用户积分记录：${userCreditsResult.deletedCount} 条`);
    console.log(`   - 支付订单：${paymentOrdersResult.deletedCount} 条`);
    console.log(`   - AI工具统计重置：${toolsResult.modifiedCount} 个`);
    console.log(`   - 订阅统计重置：${subscriptionsResult.modifiedCount} 个`);
    console.log(`   - AI生成记录：${generationsResult.deletedCount} 条`);
    console.log(`   - 用户积分余额重置：${usersResult.modifiedCount} 个`);
    console.log('');

  } catch (error) {
    console.error('❌ 清空测试数据失败:', error);
    throw error;
  }
};

// 主函数
const main = async () => {
  try {
    await connectDB();
    await clearTestData();
    await mongoose.connection.close();
    console.log('✅ 数据库连接已关闭');
    process.exit(0);
  } catch (error) {
    console.error('❌ 脚本执行失败:', error);
    await mongoose.connection.close();
    process.exit(1);
  }
};

// 执行主函数
main();

