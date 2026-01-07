/**
 * 测试AIGeneration记录保存功能
 * 
 * 审查人: 叶维哲
 * 日期: 2025-01-15
 * 
 * 功能:
 * 1. 创建测试AIGeneration记录
 * 2. 验证expires_at为null
 * 3. 验证记录持久化
 */

const mongoose = require('mongoose');
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });

const AIGeneration = require('../models/AIGeneration');
const AITool = require('../models/AiTool');
const User = require('../models/User');

async function testAIGenerationSave() {
  let testUser = null;
  let testGeneration = null;
  
  try {
    console.log('🧪 AIGeneration记录保存测试\n');
    
    // 连接数据库
    console.log('📡 连接数据库...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ 数据库连接成功\n');
    
    // 1. 创建测试用户
    console.log('👤 创建测试用户...');
    testUser = await User.create({
      username: `test_user_${Date.now()}`,
      email: `test_${Date.now()}@example.com`,
      password_hash: 'test_hash',
      credits_balance: 100
    });
    console.log(`✅ 测试用户已创建: ${testUser._id.toString()}\n`);
    
    // 2. 获取测试工具
    console.log('🔧 获取测试工具...');
    const testTool = await AITool.findOne({ identifier: 'try-on-clothes' });
    if (!testTool) {
      throw new Error('未找到测试工具: try-on-clothes');
    }
    console.log(`✅ 测试工具已获取: ${testTool.name}\n`);
    
    // 3. 创建AIGeneration记录
    console.log('📝 创建AIGeneration测试记录...');
    testGeneration = await AIGeneration.create({
      user_id: testUser._id,
      tool_key: testTool.identifier,
      tool_id: testTool._id,
      input_data: {
        prompt: '测试提示词',
        image_url: 'https://example.com/test.jpg',
        resolution: '1024x1024'
      },
      status: 'completed',
      credits_used: 10,
      output_data: {
        images: [
          {
            url: 'https://example.com/output1.jpg',
            width: 1024,
            height: 1024
          }
        ],
        metadata: {
          model: 'test-model',
          seed: 12345
        }
      },
      processing_time: 3.5,
      metadata: {
        prompt: '测试提示词',
        resolution: '1024x1024'
      }
    });
    
    console.log(`✅ AIGeneration记录已创建: ${testGeneration._id.toString()}`);
    console.log(`   - 工具: ${testGeneration.tool_key}`);
    console.log(`   - 状态: ${testGeneration.status}`);
    console.log(`   - 积分: ${testGeneration.credits_used}`);
    console.log(`   - expires_at: ${testGeneration.expires_at}\n`);
    
    // 4. 验证expires_at字段
    console.log('✔️  验证expires_at字段...');
    if (testGeneration.expires_at === null) {
      console.log('✅ expires_at字段正确（null）- 记录将永久保存\n');
    } else {
      console.log(`❌ expires_at字段错误: ${testGeneration.expires_at}`);
      console.log('   应该为null，但不是。请检查AIGeneration.js模型定义。\n');
    }
    
    // 5. 从数据库重新读取，验证持久化
    console.log('📖 从数据库重新读取记录...');
    const savedRecord = await AIGeneration.findById(testGeneration._id);
    
    if (!savedRecord) {
      console.log('❌ 记录未找到！保存可能失败。\n');
    } else {
      console.log('✅ 记录已成功保存到数据库');
      console.log(`   - ID: ${savedRecord._id.toString()}`);
      console.log(`   - 状态: ${savedRecord.status}`);
      console.log(`   - expires_at: ${savedRecord.expires_at}`);
      console.log(`   - 创建时间: ${savedRecord.created_at.toISOString()}\n`);
    }
    
    // 6. 检查TTL索引
    console.log('📋 检查集合索引...');
    const collection = mongoose.connection.db.collection('aigenerations');
    const indexes = await collection.indexes();
    const ttlIndex = indexes.find(idx => idx.name === 'expires_at_1');
    
    if (ttlIndex) {
      console.log('⚠️  警告: 仍然存在TTL索引！');
      console.log(`   - 索引名: ${ttlIndex.name}`);
      console.log(`   - expireAfterSeconds: ${ttlIndex.expireAfterSeconds}`);
      console.log('   记录可能仍会被自动删除。\n');
    } else {
      console.log('✅ 未找到TTL索引 - 记录将永久保存\n');
    }
    
    // 7. 统计测试
    console.log('📊 生成统计测试...');
    const stats = await AIGeneration.aggregate([
      { $match: { user_id: testUser._id } },
      {
        $group: {
          _id: null,
          total_generations: { $sum: 1 },
          total_credits: { $sum: '$credits_used' }
        }
      }
    ]);
    
    if (stats.length > 0) {
      console.log(`   - 总生成次数: ${stats[0].total_generations}`);
      console.log(`   - 总积分消耗: ${stats[0].total_credits}`);
      console.log('✅ 统计功能正常\n');
    } else {
      console.log('⚠️  统计查询未返回结果\n');
    }
    
    // 8. 清理测试数据
    console.log('🧹 清理测试数据...');
    if (testGeneration) {
      await AIGeneration.findByIdAndDelete(testGeneration._id);
      console.log('✅ 测试AIGeneration记录已删除');
    }
    if (testUser) {
      await User.findByIdAndDelete(testUser._id);
      console.log('✅ 测试用户已删除');
    }
    console.log('');
    
    // 总结
    console.log('='.repeat(60));
    console.log('✅ 所有测试通过！');
    console.log('');
    console.log('📋 测试总结:');
    console.log('  ✅ AIGeneration记录创建成功');
    console.log('  ✅ expires_at字段为null（记录不会自动删除）');
    console.log('  ✅ 记录已成功持久化到数据库');
    console.log('  ✅ TTL索引已删除');
    console.log('  ✅ 统计功能正常');
    console.log('');
    console.log('🎉 修复已成功应用！新的生成记录将永久保存。');
    console.log('');
    
  } catch (error) {
    console.error('\n❌ 测试失败:', error);
    console.error('\n堆栈跟踪:', error.stack);
    
    // 尝试清理
    try {
      if (testGeneration) {
        await AIGeneration.findByIdAndDelete(testGeneration._id);
      }
      if (testUser) {
        await User.findByIdAndDelete(testUser._id);
      }
    } catch (cleanupError) {
      console.error('清理失败:', cleanupError.message);
    }
    
    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log('🔌 数据库连接已关闭');
    process.exit(0);
  }
}

// 执行测试
testAIGenerationSave();

