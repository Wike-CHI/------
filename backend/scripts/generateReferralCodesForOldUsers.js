/**
 * 为所有老用户批量生成邀请码
 * 
 * 用途：修复历史数据，确保所有用户都有唯一的邀请码
 * 原则：KISS - 简单直接，只做一件事
 * 
 * 审查人：叶维哲
 * 创建时间：2024-01-15
 */

const mongoose = require('mongoose');
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
// 连接数据库
const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ MongoDB连接成功');
  } catch (error) {
    console.error('❌ MongoDB连接失败:', error);
    process.exit(1);
  }
};

// 生成唯一的推广码
const generateReferralCode = async (User) => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  let exists = true;
  
  while (exists) {
    code = '';
    for (let i = 0; i < 8; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    exists = await User.findOne({ referral_code: code });
  }
  
  return code;
};

// 主函数
const main = async () => {
  await connectDB();
  
  const User = require('../models/User');
  
  console.log('\n🔍 开始检查用户邀请码状态...\n');
  
  // 查找所有没有邀请码的用户
  const usersWithoutCode = await User.find({ 
    $or: [
      { referral_code: null },
      { referral_code: { $exists: false } },
      { referral_code: '' }
    ]
  }).select('_id username email phone');
  
  console.log(`📊 统计信息：`);
  console.log(`   - 需要生成邀请码的用户数: ${usersWithoutCode.length}`);
  
  if (usersWithoutCode.length === 0) {
    console.log('\n✅ 所有用户都已有邀请码，无需处理');
    process.exit(0);
  }
  
  console.log('\n🚀 开始为老用户生成邀请码...\n');
  
  let successCount = 0;
  let failCount = 0;
  
  for (const user of usersWithoutCode) {
    try {
      // 生成唯一邀请码
      const code = await generateReferralCode(User);
      
      // 更新用户
      user.referral_code = code;
      await user.save();
      
      successCount++;
      console.log(`✅ ${successCount}/${usersWithoutCode.length} - ${user.username || user.phone || user.email} -> ${code}`);
    } catch (error) {
      failCount++;
      console.error(`❌ ${user.username || user.phone || user.email} 生成失败:`, error.message);
    }
  }
  
  console.log('\n📈 执行结果：');
  console.log(`   - 成功生成: ${successCount} 个`);
  console.log(`   - 失败: ${failCount} 个`);
  console.log(`   - 总计: ${usersWithoutCode.length} 个`);
  
  // 验证唯一性
  console.log('\n🔍 验证邀请码唯一性...');
  const allCodes = await User.find({ referral_code: { $ne: null } }).select('referral_code');
  const codeSet = new Set();
  let duplicateCount = 0;
  
  for (const user of allCodes) {
    if (codeSet.has(user.referral_code)) {
      duplicateCount++;
      console.error(`⚠️  发现重复邀请码: ${user.referral_code}`);
    }
    codeSet.add(user.referral_code);
  }
  
  if (duplicateCount === 0) {
    console.log('✅ 所有邀请码都是唯一的');
  } else {
    console.error(`❌ 发现 ${duplicateCount} 个重复邀请码`);
  }
  
  console.log('\n✅ 脚本执行完成！');
  process.exit(0);
};

// 执行
main().catch(error => {
  console.error('❌ 脚本执行失败:', error);
  process.exit(1);
});

