/**
 * 修复重复时间的订阅记录
 * 问题：多个订阅的开始时间和结束时间重复，没有正确累加
 * 解决：重新计算每个订阅的开始时间和结束时间，使其正确累加
 */

const mongoose = require('mongoose');
const Subscription = require('../models/Subscription');
const SubscriptionPlan = require('../models/SubscriptionPlan');
const User = require('../models/User');
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
async function fixDuplicateSubscriptions() {
  try {
    // 连接数据库
    await mongoose.connect(process.env.MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });
    console.log('✅ 数据库连接成功');

    // 查找所有用户
    const users = await User.find({ role: 'premium' });
    console.log(`\n📊 找到 ${users.length} 个高级会员用户`);

    for (const user of users) {
      console.log(`\n🔍 检查用户: ${user.username} (${user._id})`);

      // 查找该用户的所有订阅，按创建时间排序
      const subscriptions = await Subscription.find({
        user_id: user._id
      }).sort({ created_at: 1 });

      if (subscriptions.length === 0) {
        console.log('  ℹ️  该用户没有订阅记录');
        continue;
      }

      console.log(`  📋 找到 ${subscriptions.length} 条订阅记录`);

      // 显示当前订阅时间
      console.log('\n  当前订阅时间:');
      subscriptions.forEach((sub, index) => {
        console.log(`    ${index + 1}. ${sub.status.padEnd(10)} ${new Date(sub.start_date).toLocaleString('zh-CN')} - ${new Date(sub.end_date).toLocaleString('zh-CN')}`);
      });

      // 检查是否有重复时间
      const hasDuplicates = subscriptions.some((sub, index) => {
        if (index === 0) return false;
        const prevSub = subscriptions[index - 1];
        return sub.start_date.getTime() === prevSub.start_date.getTime() &&
               sub.end_date.getTime() === prevSub.end_date.getTime();
      });

      if (!hasDuplicates) {
        console.log('  ✅ 订阅时间正确，无需修复');
        continue;
      }

      console.log('\n  ⚠️  检测到重复时间，开始修复...');

      // 重新计算每个订阅的时间
      let currentEndDate = null;

      for (let i = 0; i < subscriptions.length; i++) {
        const subscription = subscriptions[i];
        const now = new Date();

        let newStartDate, newEndDate;

        if (i === 0) {
          // 第一个订阅保持原样（或从创建时间开始）
          newStartDate = subscription.start_date;
          newEndDate = subscription.end_date;
        } else {
          // 后续订阅从前一个订阅的结束时间开始
          newStartDate = new Date(currentEndDate);
          newEndDate = new Date(currentEndDate);
          
          // 根据套餐获取时长
          const plan = await SubscriptionPlan.findById(subscription.plan_id);
          const durationDays = plan ? plan.duration_days : 30;
          
          newEndDate.setDate(newEndDate.getDate() + durationDays);
        }

        // 更新订阅记录
        subscription.start_date = newStartDate;
        subscription.end_date = newEndDate;
        subscription.renewal_date = newEndDate;
        
        // 如果开始时间在未来，状态为 pending；否则根据结束时间判断
        if (newStartDate > now) {
          subscription.status = 'pending';
        } else if (newEndDate > now) {
          subscription.status = 'active';
        } else {
          subscription.status = 'expired';
        }

        await subscription.save();
        currentEndDate = newEndDate;

        console.log(`    ✅ 修复订阅 ${i + 1}: ${subscription.status.padEnd(10)} ${new Date(newStartDate).toLocaleString('zh-CN')} - ${new Date(newEndDate).toLocaleString('zh-CN')}`);
      }

      console.log('  ✅ 用户订阅记录修复完成');
    }

    console.log('\n✅ 所有用户订阅记录修复完成！');
    
  } catch (error) {
    console.error('❌ 修复失败:', error);
  } finally {
    await mongoose.connection.close();
    console.log('✅ 数据库连接已关闭');
  }
}

// 运行修复脚本
fixDuplicateSubscriptions();

