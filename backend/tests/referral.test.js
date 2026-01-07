/**
 * 推广系统测试脚本
 * 测试推广码生成、验证和奖励发放功能
 * 
 * 运行方式: node backend/tests/referral.test.js
 */

const mongoose = require('mongoose');
const User = require('../models/User');
const CreditRecord = require('../models/CreditRecord');
const { handleReferralRewards } = require('../services/referralService');
const logger = require('../utils/logger');

// 测试配置
const TEST_CONFIG = {
  MONGODB_URI: process.env.MONGODB_URI || 'mongodb://localhost:27017/naodongAI',
  TEST_PHONE_1: '13800000001',
  TEST_PHONE_2: '13800000002'
};

// 连接数据库
async function connectDB() {
  try {
    await mongoose.connect(TEST_CONFIG.MONGODB_URI);
    logger.info('✅ 测试数据库连接成功');
  } catch (error) {
    logger.error('❌ 数据库连接失败:', error);
    process.exit(1);
  }
}

// 清理测试数据
async function cleanupTestData() {
  try {
    await User.deleteMany({ 
      phone: { $in: [TEST_CONFIG.TEST_PHONE_1, TEST_CONFIG.TEST_PHONE_2] } 
    });
    logger.info('✅ 测试数据清理完成');
  } catch (error) {
    logger.error('❌ 清理测试数据失败:', error);
  }
}

// 测试1: 推广码生成
async function testReferralCodeGeneration() {
  console.log('\n📋 测试1: 推广码生成');
  
  try {
    // 创建测试用户
    const user = new User({
      phone: TEST_CONFIG.TEST_PHONE_1,
      username: '测试用户1',
      credits_balance: 100
    });
    
    await user.save();
    
    // 生成推广码
    user.referral_code = await User.generateReferralCode();
    await user.save();
    
    console.log('✅ 推广码生成成功:', user.referral_code);
    console.log('   - 推广码长度:', user.referral_code.length);
    console.log('   - 推广码格式:', /^[A-Z0-9]{8}$/.test(user.referral_code) ? '正确' : '错误');
    
    return user;
  } catch (error) {
    console.log('❌ 推广码生成失败:', error.message);
    throw error;
  }
}

// 测试2: 推广码唯一性
async function testReferralCodeUniqueness() {
  console.log('\n📋 测试2: 推广码唯一性');
  
  try {
    const codes = new Set();
    const testCount = 10;
    
    for (let i = 0; i < testCount; i++) {
      const code = await User.generateReferralCode();
      codes.add(code);
    }
    
    if (codes.size === testCount) {
      console.log(`✅ 生成${testCount}个推广码，全部唯一`);
    } else {
      console.log(`❌ 推广码唯一性测试失败: ${testCount}个中有${testCount - codes.size}个重复`);
    }
  } catch (error) {
    console.log('❌ 推广码唯一性测试失败:', error.message);
    throw error;
  }
}

// 测试3: 推广关系建立和奖励发放
async function testReferralRewards(referrer) {
  console.log('\n📋 测试3: 推广关系建立和奖励发放');
  
  try {
    // 创建新用户（被推广者）
    const newUser = new User({
      phone: TEST_CONFIG.TEST_PHONE_2,
      username: '测试用户2',
      credits_balance: 100
    });
    
    await newUser.save();
    
    // 生成推广码
    newUser.referral_code = await User.generateReferralCode();
    await newUser.save();
    
    // 记录初始积分
    const referrerBalanceBefore = referrer.credits_balance;
    const newUserBalanceBefore = newUser.credits_balance;
    
    console.log('   初始状态:');
    console.log(`   - 推广者积分: ${referrerBalanceBefore}`);
    console.log(`   - 新用户积分: ${newUserBalanceBefore}`);
    
    // 处理推广奖励
    await handleReferralRewards(newUser, referrer.referral_code);
    
    // 重新加载用户数据
    const updatedReferrer = await User.findById(referrer._id);
    const updatedNewUser = await User.findById(newUser._id);
    
    // 更新引用
    Object.assign(referrer, updatedReferrer.toObject());
    Object.assign(newUser, updatedNewUser.toObject());
    
    console.log('\n   奖励发放后:');
    console.log(`   - 推广者积分: ${referrer.credits_balance} (增加: ${referrer.credits_balance - referrerBalanceBefore})`);
    console.log(`   - 新用户积分: ${newUser.credits_balance} (增加: ${newUser.credits_balance - newUserBalanceBefore})`);
    console.log(`   - 推广关系: ${newUser.referred_by ? '已建立' : '未建立'}`);
    console.log(`   - 推广统计: 总推广${referrer.referral_stats.total_referrals}人, 总收益${referrer.referral_stats.total_earnings}积分`);
    
    // 验证结果
    const referrerGained = referrer.credits_balance - referrerBalanceBefore;
    const newUserGained = newUser.credits_balance - newUserBalanceBefore;
    
    if (referrerGained === 50 && newUserGained === 50) {
      console.log('\n✅ 推广奖励发放正确');
    } else {
      console.log(`\n❌ 推广奖励金额错误: 推广者应得50，实得${referrerGained}; 新用户应得50，实得${newUserGained}`);
    }
    
    if (newUser.referred_by && newUser.referred_by.equals(referrer._id)) {
      console.log('✅ 推广关系建立正确');
    } else {
      console.log('❌ 推广关系建立失败');
    }
    
    return newUser;
  } catch (error) {
    console.log('❌ 推广奖励测试失败:', error.message);
    throw error;
  }
}

// 测试4: 积分记录验证
async function testCreditRecords(referrer, referee) {
  console.log('\n📋 测试4: 积分记录验证');
  
  try {
    // 查询推广者的积分记录
    const referrerRecords = await CreditRecord.find({
      user_id: referrer._id,
      description: { $regex: /推广奖励/ }
    });
    
    // 查询新用户的积分记录
    const refereeRecords = await CreditRecord.find({
      user_id: referee._id,
      description: { $regex: /注册奖励/ }
    });
    
    console.log(`   推广者积分记录: ${referrerRecords.length}条`);
    if (referrerRecords.length > 0) {
      console.log(`   - 描述: ${referrerRecords[0].description}`);
      console.log(`   - 金额: ${referrerRecords[0].amount}`);
      console.log(`   - 类型: ${referrerRecords[0].type}`);
    }
    
    console.log(`\n   新用户积分记录: ${refereeRecords.length}条`);
    if (refereeRecords.length > 0) {
      console.log(`   - 描述: ${refereeRecords[0].description}`);
      console.log(`   - 金额: ${refereeRecords[0].amount}`);
      console.log(`   - 类型: ${refereeRecords[0].type}`);
    }
    
    if (referrerRecords.length > 0 && refereeRecords.length > 0) {
      console.log('\n✅ 积分记录生成正确');
    } else {
      console.log('\n❌ 积分记录缺失');
    }
  } catch (error) {
    console.log('❌ 积分记录验证失败:', error.message);
    throw error;
  }
}

// 测试5: 无效推广码处理
async function testInvalidReferralCode() {
  console.log('\n📋 测试5: 无效推广码处理');
  
  try {
    const user = new User({
      phone: '13800000003',
      username: '测试用户3',
      credits_balance: 100
    });
    
    await user.save();
    
    const balanceBefore = user.credits_balance;
    
    // 使用无效推广码
    await handleReferralRewards(user, 'INVALID123');
    
    // 重新加载用户数据
    const updatedUser = await User.findById(user._id);
    Object.assign(user, updatedUser.toObject());
    
    if (user.credits_balance === balanceBefore && !user.referred_by) {
      console.log('✅ 无效推广码处理正确（积分未变化，关系未建立）');
    } else {
      console.log('❌ 无效推广码处理错误');
    }
    
    // 清理测试用户
    await User.deleteOne({ _id: user._id });
  } catch (error) {
    console.log('❌ 无效推广码测试失败:', error.message);
    throw error;
  }
}

// 运行所有测试
async function runAllTests() {
  console.log('🚀 开始推广系统测试...\n');
  
  try {
    // 连接数据库
    await connectDB();
    
    // 清理旧的测试数据
    await cleanupTestData();
    
    // 运行测试
    const referrer = await testReferralCodeGeneration();
    await testReferralCodeUniqueness();
    const referee = await testReferralRewards(referrer);
    await testCreditRecords(referrer, referee);
    await testInvalidReferralCode();
    
    console.log('\n✅ 所有测试完成！');
    
    // 清理测试数据
    await cleanupTestData();
    
  } catch (error) {
    console.log('\n❌ 测试过程中出现错误:', error);
  } finally {
    // 断开数据库连接
    await mongoose.disconnect();
    console.log('\n👋 测试结束，数据库已断开');
    process.exit(0);
  }
}

// 执行测试
if (require.main === module) {
  runAllTests();
}

module.exports = { runAllTests };

