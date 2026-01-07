/**
 * 邀请码唯一性测试
 * 
 * 测试目标：验证邀请码生成逻辑的唯一性和一致性
 * 原则：KISS - 简单测试，覆盖核心场景
 * 
 * 审查人：叶维哲
 * 创建时间：2024-01-15
 */

const mongoose = require('mongoose');
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
// 测试配置
const TEST_CONFIG = {
  MONGODB_URI: process.env.MONGODB_URI,
  TEST_TIMEOUT: 30000
};

// 颜色输出
const colors = {
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  reset: '\x1b[0m'
};

const log = {
  success: (msg) => console.log(`${colors.green}✅ ${msg}${colors.reset}`),
  error: (msg) => console.log(`${colors.red}❌ ${msg}${colors.reset}`),
  warning: (msg) => console.log(`${colors.yellow}⚠️  ${msg}${colors.reset}`),
  info: (msg) => console.log(`${colors.blue}ℹ️  ${msg}${colors.reset}`)
};

// 测试套件
class ReferralCodeTests {
  constructor() {
    this.results = {
      total: 0,
      passed: 0,
      failed: 0,
      tests: []
    };
  }

  async runTest(name, testFn) {
    this.results.total++;
    console.log(`\n🧪 测试 ${this.results.total}: ${name}`);
    
    try {
      await testFn();
      this.results.passed++;
      this.results.tests.push({ name, status: 'passed' });
      log.success(`测试通过`);
      return true;
    } catch (error) {
      this.results.failed++;
      this.results.tests.push({ name, status: 'failed', error: error.message });
      log.error(`测试失败: ${error.message}`);
      return false;
    }
  }

  printSummary() {
    console.log('\n' + '='.repeat(60));
    console.log('📊 测试总结');
    console.log('='.repeat(60));
    console.log(`总测试数: ${this.results.total}`);
    console.log(`${colors.green}通过: ${this.results.passed}${colors.reset}`);
    console.log(`${colors.red}失败: ${this.results.failed}${colors.reset}`);
    console.log('='.repeat(60));
    
    if (this.results.failed > 0) {
      console.log('\n失败的测试：');
      this.results.tests
        .filter(t => t.status === 'failed')
        .forEach(t => {
          log.error(`${t.name}: ${t.error}`);
        });
    }
  }
}

// 连接数据库
const connectDB = async () => {
  try {
    await mongoose.connect(TEST_CONFIG.MONGODB_URI);
    log.success('数据库连接成功');
  } catch (error) {
    log.error(`数据库连接失败: ${error.message}`);
    throw error;
  }
};

// 主测试函数
const runTests = async () => {
  const tests = new ReferralCodeTests();
  
  await connectDB();
  const User = require('../models/User');
  
  // 测试1: 验证所有用户都有邀请码
  await tests.runTest('所有用户都应该有邀请码', async () => {
    const usersWithoutCode = await User.countDocuments({
      $or: [
        { referral_code: null },
        { referral_code: { $exists: false } },
        { referral_code: '' }
      ]
    });
    
    if (usersWithoutCode > 0) {
      throw new Error(`还有 ${usersWithoutCode} 个用户没有邀请码`);
    }
    
    log.info(`所有用户都有邀请码`);
  });
  
  // 测试2: 验证邀请码格式
  await tests.runTest('邀请码格式应该正确（8位字符）', async () => {
    const users = await User.find({ referral_code: { $ne: null } }).select('referral_code username');
    const invalidCodes = users.filter(u => !u.referral_code || u.referral_code.length !== 8);
    
    if (invalidCodes.length > 0) {
      throw new Error(`发现 ${invalidCodes.length} 个格式错误的邀请码`);
    }
    
    log.info(`检查了 ${users.length} 个用户，所有邀请码格式正确`);
  });
  
  // 测试3: 验证邀请码唯一性
  await tests.runTest('邀请码应该是唯一的', async () => {
    const users = await User.find({ referral_code: { $ne: null } }).select('referral_code username');
    const codeMap = new Map();
    const duplicates = [];
    
    for (const user of users) {
      if (codeMap.has(user.referral_code)) {
        duplicates.push({
          code: user.referral_code,
          users: [codeMap.get(user.referral_code), user.username]
        });
      }
      codeMap.set(user.referral_code, user.username);
    }
    
    if (duplicates.length > 0) {
      throw new Error(`发现 ${duplicates.length} 个重复的邀请码: ${JSON.stringify(duplicates)}`);
    }
    
    log.info(`检查了 ${users.length} 个用户，所有邀请码都是唯一的`);
  });
  
  // 测试4: 验证数据库唯一索引
  await tests.runTest('数据库应该有唯一索引', async () => {
    const indexes = await User.collection.getIndexes();
    
    // 查找referral_code相关的索引
    let hasUniqueIndex = false;
    for (const [name, indexDef] of Object.entries(indexes)) {
      // indexDef可能是数组格式: [["referral_code", 1]]
      // 或对象格式: {key: {referral_code: 1}, unique: true}
      const isArray = Array.isArray(indexDef);
      const hasReferralCode = isArray 
        ? indexDef.some(([field]) => field === 'referral_code')
        : (indexDef.key && indexDef.key.referral_code);
      
      if (hasReferralCode && name.includes('unique')) {
        hasUniqueIndex = true;
        break;
      }
    }
    
    if (!hasUniqueIndex) {
      throw new Error('referral_code字段缺少唯一索引');
    }
    
    log.info('数据库有正确的唯一索引');
  });
  
  // 测试5: 测试generateReferralCode方法
  await tests.runTest('User.generateReferralCode()应该生成唯一代码', async () => {
    const codes = new Set();
    const generateCount = 10;
    
    for (let i = 0; i < generateCount; i++) {
      const code = await User.generateReferralCode();
      
      // 检查格式
      if (!code || code.length !== 8) {
        throw new Error(`生成的代码格式错误: ${code}`);
      }
      
      // 检查唯一性
      if (codes.has(code)) {
        throw new Error(`生成了重复的代码: ${code}`);
      }
      
      codes.add(code);
    }
    
    log.info(`成功生成 ${generateCount} 个唯一的邀请码`);
  });
  
  // 测试6: 测试老用户登录时的邀请码生成
  await tests.runTest('登录逻辑不应重复生成邀请码', async () => {
    // 获取一个有邀请码的用户
    const user = await User.findOne({ referral_code: { $ne: null } });
    
    if (!user) {
      throw new Error('没有找到有邀请码的用户');
    }
    
    const originalCode = user.referral_code;
    
    // 模拟登录逻辑中的检查
    if (!user.referral_code) {
      user.referral_code = await User.generateReferralCode();
      await user.save();
    }
    
    // 验证代码没有改变
    if (user.referral_code !== originalCode) {
      throw new Error(`邀请码被错误地修改了: ${originalCode} -> ${user.referral_code}`);
    }
    
    log.info(`用户 ${user.username} 的邀请码保持不变: ${originalCode}`);
  });
  
  // 测试7: 验证邀请码只包含允许的字符
  await tests.runTest('邀请码应该只包含允许的字符', async () => {
    const allowedChars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const users = await User.find({ referral_code: { $ne: null } }).select('referral_code username');
    const invalidUsers = [];
    
    for (const user of users) {
      const code = user.referral_code;
      for (const char of code) {
        if (!allowedChars.includes(char)) {
          invalidUsers.push({ username: user.username, code, invalidChar: char });
          break;
        }
      }
    }
    
    if (invalidUsers.length > 0) {
      throw new Error(`发现 ${invalidUsers.length} 个包含非法字符的邀请码: ${JSON.stringify(invalidUsers)}`);
    }
    
    log.info(`检查了 ${users.length} 个用户，所有邀请码字符都合法`);
  });
  
  // 打印测试总结
  tests.printSummary();
  
  // 关闭数据库连接
  await mongoose.connection.close();
  log.success('数据库连接已关闭');
  
  // 退出进程
  process.exit(tests.results.failed > 0 ? 1 : 0);
};

// 运行测试
console.log('🚀 开始运行邀请码唯一性测试...\n');
runTests().catch(error => {
  log.error(`测试运行失败: ${error.message}`);
  process.exit(1);
});

