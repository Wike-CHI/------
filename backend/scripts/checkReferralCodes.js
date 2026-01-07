/**
 * 检查数据库中的邀请码存储情况
 * 
 * 审查人：叶维哲
 * 
 * 功能：
 * 1. 统计有邀请码的用户数量
 * 2. 统计没有邀请码的用户数量
 * 3. 检查邀请码唯一性
 * 4. 显示示例邀请码
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const User = require('../models/User');

async function checkReferralCodes() {
  try {
    // 连接数据库
    console.log('连接数据库...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ 数据库连接成功\n');

    // 1. 统计总用户数
    const totalUsers = await User.countDocuments();
    console.log(`📊 总用户数: ${totalUsers}`);

    // 2. 统计有邀请码的用户
    const usersWithCode = await User.countDocuments({ 
      referral_code: { $exists: true, $ne: null } 
    });
    console.log(`✅ 有邀请码的用户: ${usersWithCode}`);

    // 3. 统计没有邀请码的用户
    const usersWithoutCode = await User.countDocuments({ 
      $or: [
        { referral_code: { $exists: false } },
        { referral_code: null }
      ]
    });
    console.log(`⚠️  没有邀请码的用户: ${usersWithoutCode}\n`);

    // 4. 检查邀请码唯一性
    const duplicates = await User.aggregate([
      {
        $match: {
          referral_code: { $exists: true, $ne: null }
        }
      },
      {
        $group: {
          _id: '$referral_code',
          count: { $sum: 1 },
          users: { $push: { id: '$_id', username: '$username' } }
        }
      },
      {
        $match: {
          count: { $gt: 1 }
        }
      }
    ]);

    if (duplicates.length > 0) {
      console.log(`❌ 发现重复的邀请码: ${duplicates.length}`);
      duplicates.forEach(dup => {
        console.log(`   - 邀请码 "${dup._id}" 被 ${dup.count} 个用户使用:`);
        dup.users.forEach(u => {
          console.log(`     * ${u.username} (${u.id})`);
        });
      });
    } else {
      console.log('✅ 所有邀请码都是唯一的');
    }

    // 5. 显示最近10个邀请码示例
    console.log('\n📝 最近生成的10个邀请码示例:');
    const recentCodes = await User.find({ 
      referral_code: { $exists: true, $ne: null } 
    })
      .select('username referral_code created_at')
      .sort({ created_at: -1 })
      .limit(10);

    if (recentCodes.length > 0) {
      recentCodes.forEach((user, index) => {
        console.log(`   ${index + 1}. ${user.username.padEnd(20)} -> ${user.referral_code}`);
      });
    } else {
      console.log('   暂无邀请码');
    }

    // 6. 统计推广数据
    console.log('\n📈 推广统计:');
    const usersWithReferrals = await User.countDocuments({
      'referral_stats.total_referrals': { $gt: 0 }
    });
    console.log(`   有推广记录的用户: ${usersWithReferrals}`);

    const topReferrers = await User.find({
      'referral_stats.total_referrals': { $gt: 0 }
    })
      .select('username referral_code referral_stats')
      .sort({ 'referral_stats.total_referrals': -1 })
      .limit(5);

    if (topReferrers.length > 0) {
      console.log('\n   推广前5名:');
      topReferrers.forEach((user, index) => {
        console.log(`   ${index + 1}. ${user.username.padEnd(20)} - 推荐: ${user.referral_stats.total_referrals}人, 收益: ${user.referral_stats.total_earnings}积分`);
      });
    }

    // 7. 检查被推荐用户
    const referredUsers = await User.countDocuments({
      referred_by: { $exists: true, $ne: null }
    });
    console.log(`\n👥 被推荐的用户数: ${referredUsers}`);

    // 8. 数据完整性检查
    console.log('\n🔍 数据完整性检查:');
    
    // 检查邀请码格式
    const invalidCodes = await User.find({
      referral_code: {
        $exists: true,
        $ne: null,
        $not: /^[A-Z0-9]{8}$/  // 应该是8位字母数字组合
      }
    }).select('username referral_code');

    if (invalidCodes.length > 0) {
      console.log(`   ⚠️  格式不正确的邀请码: ${invalidCodes.length}`);
      invalidCodes.forEach(user => {
        console.log(`      - ${user.username}: ${user.referral_code}`);
      });
    } else {
      console.log('   ✅ 所有邀请码格式正确');
    }

    // 9. 建议
    console.log('\n💡 建议:');
    if (usersWithoutCode > 0) {
      console.log(`   - 有 ${usersWithoutCode} 个用户还没有邀请码`);
      console.log('   - 这些用户首次访问"邀请有礼"功能时会自动生成');
    }
    if (duplicates.length > 0) {
      console.log('   - ❌ 发现重复邀请码，需要修复数据');
    }

  } catch (error) {
    console.error('❌ 检查失败:', error);
  } finally {
    await mongoose.connection.close();
    console.log('\n数据库连接已关闭');
  }
}

// 运行检查
checkReferralCodes();

