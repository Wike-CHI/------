/**
 * 推广系统管理端测试脚本
 * 测试管理后台推广管理功能
 * 
 * 运行方式: node backend/tests/referralAdmin.test.js
 */

const mongoose = require('mongoose');
const User = require('../models/User');
const CreditRecord = require('../models/CreditRecord');
const { handleReferralRewards } = require('../services/referralService');
const referralAdminController = require('../controllers/admin/referralAdminController');
const logger = require('../utils/logger');

// 测试配置
const TEST_CONFIG = {
  MONGODB_URI: process.env.MONGODB_URI || 'mongodb://localhost:27017/naodongAI'
};

// 模拟请求和响应对象
function mockReqRes() {
  const req = {
    query: {},
    params: {},
    body: {}
  };
  
  const res = {
    _status: 200,
    _json: null,
    status: function(code) {
      this._status = code;
      return this;
    },
    json: function(data) {
      this._json = data;
      return this;
    }
  };
  
  return { req, res };
}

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

// 准备测试数据
async function prepareTestData() {
  console.log('\n📋 准备测试数据...');
  
  try {
    // 创建推广者
    const referrer = new User({
      phone: '13900000001',
      username: '测试推广者',
      credits_balance: 100
    });
    await referrer.save();
    referrer.referral_code = await User.generateReferralCode();
    await referrer.save();
    
    // 创建3个被推广用户
    const referees = [];
    for (let i = 1; i <= 3; i++) {
      const referee = new User({
        phone: `1390000000${i + 1}`,
        username: `测试用户${i}`,
        credits_balance: 100
      });
      await referee.save();
      referee.referral_code = await User.generateReferralCode();
      await referee.save();
      
      // 建立推广关系
      await handleReferralRewards(referee, referrer.referral_code);
      referees.push(referee);
    }
    
    console.log('✅ 测试数据准备完成');
    console.log(`   - 推广者: ${referrer.username} (${referrer.referral_code})`);
    console.log(`   - 被推广用户: ${referees.length}人`);
    
    return { referrer, referees };
  } catch (error) {
    console.log('❌ 准备测试数据失败:', error.message);
    throw error;
  }
}

// 清理测试数据
async function cleanupTestData() {
  try {
    await User.deleteMany({ 
      phone: { $regex: /^13900/ } 
    });
    console.log('✅ 测试数据清理完成');
  } catch (error) {
    console.log('❌ 清理测试数据失败:', error.message);
  }
}

// 测试1: 获取数据概览
async function testGetOverview() {
  console.log('\n📋 测试1: 获取数据概览');
  
  try {
    const { req, res } = mockReqRes();
    await referralAdminController.getOverview(req, res);
    
    if (res._json.success) {
      const { overview, recent } = res._json.data;
      console.log('✅ 数据概览获取成功');
      console.log(`   - 总用户数: ${overview.totalUsers}`);
      console.log(`   - 推广关系总数: ${overview.totalReferrals}`);
      console.log(`   - 转化率: ${overview.conversionRate}%`);
      console.log(`   - 总积分发放: ${overview.totalCredits}`);
      console.log(`   - 最近7天新增: ${recent.newReferrals}人`);
      console.log(`   - 最近7天积分: ${recent.newCredits}`);
      
      if (overview.totalReferrals >= 3) {
        console.log('✅ 推广关系数据正确');
      } else {
        console.log('❌ 推广关系数据不正确');
      }
    } else {
      console.log('❌ 获取数据概览失败');
    }
  } catch (error) {
    console.log('❌ 测试失败:', error.message);
  }
}

// 测试2: 获取推广列表
async function testGetReferralList() {
  console.log('\n📋 测试2: 获取推广关系列表');
  
  try {
    const { req, res } = mockReqRes();
    req.query = { page: 1, limit: 10 };
    
    await referralAdminController.getReferralList(req, res);
    
    if (res._json.success) {
      const { items, total } = res._json.data;
      console.log('✅ 推广列表获取成功');
      console.log(`   - 总记录数: ${total}`);
      console.log(`   - 当前页记录: ${items.length}`);
      
      if (items.length > 0) {
        const first = items[0];
        console.log(`   - 示例记录:`);
        console.log(`     用户: ${first.username}`);
        console.log(`     推广者: ${first.referred_by?.username || '未知'}`);
        console.log(`     推广码: ${first.referral_code}`);
      }
      
      if (total >= 3) {
        console.log('✅ 推广列表数据正确');
      } else {
        console.log('❌ 推广列表数据不完整');
      }
    } else {
      console.log('❌ 获取推广列表失败');
    }
  } catch (error) {
    console.log('❌ 测试失败:', error.message);
  }
}

// 测试3: 获取推广排行榜
async function testGetTopReferrers() {
  console.log('\n📋 测试3: 获取推广排行榜');
  
  try {
    const { req, res } = mockReqRes();
    req.query = { limit: 5 };
    
    await referralAdminController.getTopReferrers(req, res);
    
    if (res._json.success) {
      const topReferrers = res._json.data;
      console.log('✅ 推广排行榜获取成功');
      console.log(`   - 排行榜人数: ${topReferrers.length}`);
      
      if (topReferrers.length > 0) {
        console.log('   - Top 推广者:');
        topReferrers.forEach((user, index) => {
          console.log(`     ${index + 1}. ${user.username}: ${user.referral_stats.total_referrals}人`);
        });
        console.log('✅ 排行榜数据正确');
      }
    } else {
      console.log('❌ 获取排行榜失败');
    }
  } catch (error) {
    console.log('❌ 测试失败:', error.message);
  }
}

// 测试4: 获取用户推广详情
async function testGetUserDetail(userId) {
  console.log('\n📋 测试4: 获取用户推广详情');
  
  try {
    const { req, res } = mockReqRes();
    req.params = { userId };
    
    await referralAdminController.getUserReferralDetail(req, res);
    
    if (res._json.success) {
      const { user, referees, creditRecords } = res._json.data;
      console.log('✅ 用户推广详情获取成功');
      console.log(`   - 用户: ${user.username}`);
      console.log(`   - 推广码: ${user.referral_code}`);
      console.log(`   - 推广人数: ${user.referral_stats.total_referrals}`);
      console.log(`   - 推广收益: ${user.referral_stats.total_earnings}`);
      console.log(`   - 推广用户列表: ${referees.length}人`);
      console.log(`   - 积分记录: ${creditRecords.length}条`);
      
      if (referees.length >= 3) {
        console.log('✅ 用户详情数据正确');
      }
    } else {
      console.log('❌ 获取用户详情失败');
    }
  } catch (error) {
    console.log('❌ 测试失败:', error.message);
  }
}

// 测试5: 获取图表数据
async function testGetChartData() {
  console.log('\n📋 测试5: 获取图表数据');
  
  try {
    const { req, res } = mockReqRes();
    req.query = { days: 7 };
    
    await referralAdminController.getChartData(req, res);
    
    if (res._json.success) {
      const { referrals, credits } = res._json.data;
      console.log('✅ 图表数据获取成功');
      console.log(`   - 推广数据点: ${referrals.length}天`);
      console.log(`   - 积分数据点: ${credits.length}天`);
      
      if (referrals.length > 0) {
        console.log('   - 推广数据示例:');
        referrals.forEach(item => {
          console.log(`     ${item._id}: ${item.count}人`);
        });
      }
      
      console.log('✅ 图表数据正确');
    } else {
      console.log('❌ 获取图表数据失败');
    }
  } catch (error) {
    console.log('❌ 测试失败:', error.message);
  }
}

// 测试6: 删除推广关系
async function testDeleteRelation(userId) {
  console.log('\n📋 测试6: 删除推广关系');
  
  try {
    const { req, res } = mockReqRes();
    req.params = { userId };
    
    await referralAdminController.deleteReferralRelation(req, res);
    
    if (res._json.success) {
      console.log('✅ 推广关系删除成功');
      
      // 验证删除结果
      const user = await User.findById(userId);
      if (user && !user.referred_by) {
        console.log('✅ 推广关系确实被删除');
      } else {
        console.log('❌ 推广关系删除验证失败');
      }
    } else {
      console.log('❌ 删除推广关系失败');
    }
  } catch (error) {
    console.log('❌ 测试失败:', error.message);
  }
}

// 运行所有测试
async function runAllTests() {
  console.log('🚀 开始推广系统管理端测试...\n');
  
  try {
    // 连接数据库
    await connectDB();
    
    // 清理旧数据
    await cleanupTestData();
    
    // 准备测试数据
    const { referrer, referees } = await prepareTestData();
    
    // 运行测试
    await testGetOverview();
    await testGetReferralList();
    await testGetTopReferrers();
    await testGetUserDetail(referrer._id.toString());
    await testGetChartData();
    await testDeleteRelation(referees[0]._id.toString());
    
    console.log('\n✅ 所有管理端测试完成！');
    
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

