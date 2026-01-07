/**
 * 为referral_code字段创建唯一索引
 * 
 * 用途：确保邀请码在数据库层面的唯一性
 * 原则：KISS - 直接创建索引，简单明了
 * 
 * 审查人：叶维哲
 * 创建时间：2024-01-15
 */

const mongoose = require('mongoose');
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ MongoDB连接成功');
  } catch (error) {
    console.error('❌ MongoDB连接失败:', error);
    process.exit(1);
  }
};

const main = async () => {
  await connectDB();
  
  const User = require('../models/User');
  
  console.log('\n🔍 检查现有索引...');
  const existingIndexes = await User.collection.getIndexes();
  console.log('现有索引:', Object.keys(existingIndexes));
  
  // 删除旧的referral_code索引（如果存在）
  const referralCodeIndexes = Object.entries(existingIndexes)
    .filter(([name, index]) => index.key && index.key.referral_code);
  
  for (const [name, index] of referralCodeIndexes) {
    if (index.unique) {
      console.log(`\n✅ 已存在唯一索引: ${name}`);
      console.log('   无需重新创建');
      process.exit(0);
    } else {
      console.log(`\n⚠️  发现非唯一索引: ${name}，准备删除...`);
      try {
        await User.collection.dropIndex(name);
        console.log(`✅ 已删除索引: ${name}`);
      } catch (error) {
        console.log(`⚠️  删除索引失败: ${error.message}`);
      }
    }
  }
  
  // 创建新的唯一索引
  console.log('\n🚀 开始创建唯一索引...');
  try {
    await User.collection.createIndex(
      { referral_code: 1 },
      { 
        unique: true, 
        sparse: true,  // 允许null值，只对非null值保证唯一
        name: 'referral_code_unique'
      }
    );
    console.log('✅ 唯一索引创建成功！');
  } catch (error) {
    console.error('❌ 创建索引失败:', error.message);
    
    // 如果是重复键错误，说明数据中有重复
    if (error.code === 11000) {
      console.error('\n⚠️  数据中存在重复的邀请码，无法创建唯一索引');
      console.error('   请先运行检查脚本找出重复项');
    }
    process.exit(1);
  }
  
  // 验证索引
  console.log('\n🔍 验证索引...');
  const updatedIndexes = await User.collection.getIndexes();
  const hasUniqueIndex = Object.values(updatedIndexes).some(index => 
    index.key && index.key.referral_code && index.unique
  );
  
  if (hasUniqueIndex) {
    console.log('✅ 索引验证通过！');
    console.log('\n📋 当前所有索引:');
    Object.entries(updatedIndexes).forEach(([name, index]) => {
      console.log(`   - ${name}: ${JSON.stringify(index.key)} ${index.unique ? '(唯一)' : ''}`);
    });
  } else {
    console.error('❌ 索引验证失败！');
    process.exit(1);
  }
  
  console.log('\n✅ 脚本执行完成！');
  process.exit(0);
};

// 执行
main().catch(error => {
  console.error('❌ 脚本执行失败:', error);
  process.exit(1);
});

