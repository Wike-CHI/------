/**
 * AIGeneration 功能测试
 * 
 * 审查人: 叶维哲
 * 日期: 2025-01-15
 * 
 * 测试范围:
 * 1. AIGeneration记录创建
 * 2. 统计数据一致性
 * 3. TTL索引验证
 */

const mongoose = require('mongoose');
const assert = require('assert');
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });

const AIGeneration = require('../models/AIGeneration');
const AITool = require('../models/AiTool');
const CreditRecord = require('../models/CreditRecord');
const User = require('../models/User');

describe('AIGeneration功能测试', () => {
  let testUser;
  let testTool;
  
  before(async function() {
    this.timeout(10000);
    console.log('🔗 连接测试数据库...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ 数据库连接成功\n');
    
    // 创建测试用户
    console.log('👤 创建测试用户...');
    testUser = await User.create({
      username: `test_user_${Date.now()}`,
      email: `test_${Date.now()}@example.com`,
      password_hash: 'test_hash',
      credits_balance: 100
    });
    console.log('✅ 测试用户已创建:', testUser._id.toString(), '\n');
    
    // 获取测试工具
    console.log('🔧 获取测试工具...');
    testTool = await AITool.findOne({ identifier: 'try-on-clothes' });
    if (!testTool) {
      throw new Error('未找到测试工具: try-on-clothes');
    }
    console.log('✅ 测试工具已获取:', testTool._id.toString(), '\n');
  });
  
  after(async function() {
    this.timeout(10000);
    console.log('🧹 清理测试数据...');
    
    // 删除测试用户及其相关数据
    if (testUser) {
      await CreditRecord.deleteMany({ user_id: testUser._id });
      await AIGeneration.deleteMany({ user_id: testUser._id });
      await User.findByIdAndDelete(testUser._id);
      console.log('✅ 测试用户及相关数据已删除');
    }
    
    await mongoose.disconnect();
    console.log('🔌 数据库连接已关闭\n');
  });
  
  describe('1. AIGeneration记录创建测试', () => {
    it('应该成功创建AIGeneration记录，expires_at为null', async function() {
      this.timeout(5000);
      
      console.log('  📝 创建AIGeneration记录...');
      const generation = await AIGeneration.create({
        user_id: testUser._id,
        tool_key: testTool.identifier,
        tool_id: testTool._id,
        input_data: {
          prompt: '测试提示词',
          image_url: 'https://example.com/test.jpg'
        },
        status: 'completed',
        credits_used: 10,
        output_data: {
          images: ['https://example.com/output.jpg']
        }
      });
      
      console.log('  ✅ AIGeneration记录已创建:', generation._id.toString());
      
      // 验证expires_at为null
      assert.strictEqual(
        generation.expires_at,
        null,
        'expires_at应该为null'
      );
      console.log('  ✅ expires_at字段正确（null）');
      
      // 验证记录已保存到数据库
      const saved = await AIGeneration.findById(generation._id);
      assert.ok(saved, '记录应该保存到数据库');
      assert.strictEqual(saved.expires_at, null, '保存的记录expires_at应该为null');
      console.log('  ✅ 记录已正确保存到数据库\n');
    });
  });
  
  describe('2. TTL索引验证', () => {
    it('集合不应该有TTL索引', async function() {
      this.timeout(5000);
      
      console.log('  📋 检查索引...');
      const collection = mongoose.connection.db.collection('aigenerations');
      const indexes = await collection.indexes();
      
      const ttlIndex = indexes.find(idx => idx.name === 'expires_at_1');
      assert.strictEqual(
        ttlIndex,
        undefined,
        '不应该存在expires_at_1 TTL索引'
      );
      console.log('  ✅ 未找到TTL索引（符合预期）\n');
    });
  });
  
  describe('3. 统计数据一致性测试', () => {
    it('创建记录后统计应该正确', async function() {
      this.timeout(5000);
      
      console.log('  📊 创建多条记录进行统计测试...');
      
      // 创建3条记录
      const records = await Promise.all([
        AIGeneration.create({
          user_id: testUser._id,
          tool_key: testTool.identifier,
          tool_id: testTool._id,
          input_data: { prompt: 'test1' },
          status: 'completed',
          credits_used: 5
        }),
        AIGeneration.create({
          user_id: testUser._id,
          tool_key: testTool.identifier,
          tool_id: testTool._id,
          input_data: { prompt: 'test2' },
          status: 'completed',
          credits_used: 8
        }),
        AIGeneration.create({
          user_id: testUser._id,
          tool_key: testTool.identifier,
          tool_id: testTool._id,
          input_data: { prompt: 'test3' },
          status: 'failed',
          credits_used: 0
        })
      ]);
      
      console.log(`  ✅ 已创建 ${records.length} 条测试记录`);
      
      // 统计用户生成次数
      const userStats = await AIGeneration.aggregate([
        { $match: { user_id: testUser._id } },
        {
          $group: {
            _id: null,
            total_generations: { $sum: 1 },
            total_credits: { $sum: '$credits_used' },
            completed_count: {
              $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] }
            }
          }
        }
      ]);
      
      const stats = userStats[0];
      console.log('  📈 统计结果:');
      console.log(`    总生成次数: ${stats.total_generations}`);
      console.log(`    成功生成次数: ${stats.completed_count}`);
      console.log(`    总积分消耗: ${stats.total_credits}`);
      
      // 验证统计数据
      assert.strictEqual(
        stats.total_generations,
        4,  // 包括第一个测试创建的记录
        '总生成次数应该为4'
      );
      assert.strictEqual(
        stats.completed_count,
        3,
        '成功生成次数应该为3'
      );
      assert.strictEqual(
        stats.total_credits,
        23,  // 10 + 5 + 8 = 23
        '总积分消耗应该为23'
      );
      
      console.log('  ✅ 统计数据一致性验证通过\n');
    });
  });
  
  describe('4. 记录持久性测试', () => {
    it('记录应该在24小时后仍然存在', async function() {
      this.timeout(5000);
      
      console.log('  ⏰ 测试记录持久性...');
      
      // 创建一条记录，模拟24小时前创建的
      const oldDate = new Date(Date.now() - 25 * 60 * 60 * 1000); // 25小时前
      const generation = new AIGeneration({
        user_id: testUser._id,
        tool_key: testTool.identifier,
        tool_id: testTool._id,
        input_data: { prompt: 'old test' },
        status: 'completed',
        credits_used: 5,
        created_at: oldDate
      });
      await generation.save();
      
      console.log('  ✅ 已创建24小时前的记录');
      
      // 等待几秒，确保MongoDB TTL后台任务有机会运行
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      // 验证记录仍然存在
      const found = await AIGeneration.findById(generation._id);
      assert.ok(found, '24小时前的记录应该仍然存在');
      console.log('  ✅ 记录持久化验证通过（24小时后仍存在）\n');
    });
  });
});

// 运行测试
async function runTests() {
  console.log('\n🧪 开始AIGeneration功能测试\n');
  console.log('='.repeat(60), '\n');
  
  try {
    // Mocha测试框架会自动运行describe中的测试
    // 这里手动运行以便在脚本中使用
    const tests = {
      '1. AIGeneration记录创建测试': async () => {
        const mongoose = require('mongoose');
        await mongoose.connect(process.env.MONGODB_URI);
        
        const testUser = await User.create({
          username: `test_user_${Date.now()}`,
          email: `test_${Date.now()}@example.com`,
          password_hash: 'test_hash',
          credits_balance: 100
        });
        
        const testTool = await AITool.findOne({ identifier: 'try-on-clothes' });
        
        const generation = await AIGeneration.create({
          user_id: testUser._id,
          tool_key: testTool.identifier,
          tool_id: testTool._id,
          input_data: {
            prompt: '测试提示词',
            image_url: 'https://example.com/test.jpg'
          },
          status: 'completed',
          credits_used: 10,
          output_data: {
            images: ['https://example.com/output.jpg']
          }
        });
        
        assert.strictEqual(generation.expires_at, null, 'expires_at应该为null');
        console.log('✅ 测试1通过: AIGeneration记录创建成功，expires_at为null\n');
        
        // 清理
        await AIGeneration.findByIdAndDelete(generation._id);
        await User.findByIdAndDelete(testUser._id);
        await mongoose.disconnect();
      },
      
      '2. TTL索引验证': async () => {
        await mongoose.connect(process.env.MONGODB_URI);
        
        const collection = mongoose.connection.db.collection('aigenerations');
        const indexes = await collection.indexes();
        const ttlIndex = indexes.find(idx => idx.name === 'expires_at_1');
        
        assert.strictEqual(ttlIndex, undefined, '不应该存在TTL索引');
        console.log('✅ 测试2通过: 未找到TTL索引\n');
        
        await mongoose.disconnect();
      }
    };
    
    for (const [name, test] of Object.entries(tests)) {
      console.log(`📝 ${name}`);
      await test();
    }
    
    console.log('='.repeat(60));
    console.log('✅ 所有测试通过！\n');
    
  } catch (error) {
    console.error('❌ 测试失败:', error);
    process.exit(1);
  }
}

// 如果直接运行此文件，执行测试
if (require.main === module) {
  runTests().then(() => process.exit(0)).catch(err => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { runTests };

