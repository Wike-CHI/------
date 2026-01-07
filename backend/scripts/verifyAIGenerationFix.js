/**
 * 验证AIGeneration修复结果
 * 
 * 审查人: 叶维哲
 * 日期: 2025-01-15
 * 
 * 功能:
 * 1. 检查TTL索引是否已删除
 * 2. 检查expires_at字段是否已更新
 * 3. 统计数据一致性验证
 */

const mongoose = require('mongoose');
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });

const AIGeneration = require('../models/AIGeneration');
const AITool = require('../models/AiTool');
const CreditRecord = require('../models/CreditRecord');

async function verifyFix() {
  try {
    console.log('🔍 验证AIGeneration修复结果\n');
    
    // 连接数据库
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ 数据库连接成功\n');
    
    const db = mongoose.connection.db;
    const collection = db.collection('aigenerations');
    
    // 1. 检查TTL索引
    console.log('📋 检查TTL索引:');
    const indexes = await collection.indexes();
    const ttlIndex = indexes.find(idx => idx.name === 'expires_at_1');
    
    if (ttlIndex) {
      console.log('❌ TTL索引仍然存在！');
      console.log('   请运行修复脚本: node backend/scripts/fixAIGenerationTTL.js');
    } else {
      console.log('✅ TTL索引已删除');
    }
    console.log('');
    
    // 2. 检查expires_at字段
    console.log('📋 检查expires_at字段:');
    const recordsWithExpiry = await collection.countDocuments({
      expires_at: { $ne: null }
    });
    const totalRecords = await collection.countDocuments();
    
    console.log(`  总记录数: ${totalRecords}`);
    console.log(`  有expires_at的记录: ${recordsWithExpiry}`);
    
    if (recordsWithExpiry > 0) {
      console.log(`⚠️  仍有 ${recordsWithExpiry} 条记录有expires_at字段`);
    } else {
      console.log('✅ 所有记录的expires_at字段已清理');
    }
    console.log('');
    
    // 3. 统计数据一致性验证
    console.log('📊 数据一致性验证:\n');
    
    // 3.1 AIGeneration统计
    console.log('AIGeneration统计:');
    const generationStats = await AIGeneration.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          total_credits: { $sum: '$credits_used' }
        }
      }
    ]);
    
    let totalGenerations = 0;
    let totalCreditsInGeneration = 0;
    generationStats.forEach(stat => {
      console.log(`  ${stat._id}: ${stat.count}条, 积分: ${Math.abs(stat.total_credits)}`);
      totalGenerations += stat.count;
      totalCreditsInGeneration += Math.abs(stat.total_credits);
    });
    console.log(`  总计: ${totalGenerations}条, 积分: ${totalCreditsInGeneration}\n`);
    
    // 3.2 CreditRecord统计
    console.log('CreditRecord统计 (consumption类型):');
    const creditStats = await CreditRecord.aggregate([
      {
        $match: { type: 'consumption' }
      },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          total_credits: { $sum: { $abs: '$amount' } }
        }
      }
    ]);
    
    const creditConsumptionCount = creditStats[0]?.count || 0;
    const creditConsumptionTotal = creditStats[0]?.total_credits || 0;
    console.log(`  消费记录: ${creditConsumptionCount}条, 积分: ${creditConsumptionTotal}\n`);
    
    // 3.3 AITool统计
    console.log('AITool使用次数统计:');
    const tools = await AITool.find({}, { identifier: 1, name: 1, usage_count: 1 });
    let totalToolUsage = 0;
    tools.forEach(tool => {
      console.log(`  ${tool.name} (${tool.identifier}): ${tool.usage_count}次`);
      totalToolUsage += tool.usage_count;
    });
    console.log(`  总计: ${totalToolUsage}次\n`);
    
    // 4. 数据一致性分析
    console.log('📈 数据一致性分析:');
    
    if (totalGenerations === 0 && creditConsumptionCount > 0) {
      console.log('⚠️  警告: AIGeneration记录为空，但有消费记录');
      console.log('   这可能是因为记录已被TTL删除');
      console.log('   修复后的记录将从现在开始累积');
    } else if (totalGenerations > 0 && totalGenerations !== creditConsumptionCount) {
      console.log('⚠️  警告: AIGeneration记录数与消费记录数不一致');
      console.log(`   AIGeneration: ${totalGenerations}条`);
      console.log(`   CreditRecord: ${creditConsumptionCount}条`);
      console.log('   差异: ', Math.abs(totalGenerations - creditConsumptionCount));
    } else if (totalGenerations > 0) {
      console.log('✅ AIGeneration记录数与消费记录数一致');
    }
    
    if (totalToolUsage > totalGenerations && totalGenerations > 0) {
      console.log('⚠️  注意: 工具使用次数大于AIGeneration记录数');
      console.log('   这是正常的，因为工具统计包含历史数据');
    }
    console.log('');
    
    // 5. 最近记录检查
    console.log('📅 最近的AIGeneration记录:');
    const recentRecords = await AIGeneration.find()
      .sort({ created_at: -1 })
      .limit(5)
      .select('tool_key status credits_used created_at expires_at');
    
    if (recentRecords.length > 0) {
      recentRecords.forEach((record, index) => {
        console.log(`  ${index + 1}. ${record.tool_key} | ${record.status} | ${record.credits_used}积分 | ${record.created_at.toISOString()} | expires_at: ${record.expires_at || 'null'}`);
      });
    } else {
      console.log('  暂无记录');
    }
    console.log('');
    
    // 6. 总结
    console.log('✅ 验证完成！\n');
    
    if (!ttlIndex && recordsWithExpiry === 0) {
      console.log('🎉 修复已成功应用：');
      console.log('  ✅ TTL索引已删除');
      console.log('  ✅ expires_at字段已清理');
      console.log('  ✅ 记录将永久保存，不会自动删除');
    } else {
      console.log('⚠️  修复尚未完全应用：');
      if (ttlIndex) {
        console.log('  ❌ TTL索引仍然存在');
      }
      if (recordsWithExpiry > 0) {
        console.log('  ⚠️  部分记录仍有expires_at字段');
      }
      console.log('\n请运行修复脚本: node backend/scripts/fixAIGenerationTTL.js');
    }
    
  } catch (error) {
    console.error('❌ 验证失败:', error);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log('\n🔌 数据库连接已关闭');
    process.exit(0);
  }
}

// 执行验证
verifyFix();

