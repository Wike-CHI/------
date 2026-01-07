/**
 * 确保nav_section索引存在
 * 用于在现有数据库中创建或验证nav_section字段的索引
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });

const mongoose = require('mongoose');
const AITool = require('../models/AiTool');

async function ensureNavSectionIndex() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ 数据库连接成功\n');

    console.log('================================================================================');
    console.log('📊 确保nav_section索引存在');
    console.log('================================================================================\n');

    // 获取集合
    const collection = mongoose.connection.db.collection('aitools');
    
    // 检查现有索引
    const existingIndexes = await collection.indexes();
    console.log('📋 现有索引：');
    existingIndexes.forEach(index => {
      console.log(`  - ${index.name}: ${JSON.stringify(index.key)}`);
    });
    console.log('');

    // 检查nav_section索引是否存在
    const navSectionIndexExists = existingIndexes.some(
      index => index.key && index.key.nav_section !== undefined
    );

    if (navSectionIndexExists) {
      console.log('✅ nav_section索引已存在');
    } else {
      console.log('⚠️  nav_section索引不存在，正在创建...');
      
      // 创建索引
      try {
        await collection.createIndex({ nav_section: 1 });
        console.log('✅ nav_section索引创建成功');
      } catch (error) {
        if (error.code === 85) {
          // 索引已存在但名称不同，尝试删除后重新创建
          console.log('⚠️  检测到索引冲突，尝试修复...');
          // 查找并删除冲突的索引
          const conflictingIndex = existingIndexes.find(
            index => index.key && index.key.nav_section !== undefined
          );
          if (conflictingIndex) {
            await collection.dropIndex(conflictingIndex.name);
            await collection.createIndex({ nav_section: 1 });
            console.log('✅ nav_section索引修复成功');
          }
        } else {
          throw error;
        }
      }
    }

    // 验证索引
    console.log('\n📋 验证索引：');
    const indexesAfter = await collection.indexes();
    const navSectionIndex = indexesAfter.find(
      index => index.key && index.key.nav_section !== undefined
    );
    
    if (navSectionIndex) {
      console.log(`✅ nav_section索引验证成功:`);
      console.log(`   名称: ${navSectionIndex.name}`);
      console.log(`   键: ${JSON.stringify(navSectionIndex.key)}`);
      console.log(`   唯一: ${navSectionIndex.unique || false}`);
      console.log(`   稀疏: ${navSectionIndex.sparse || false}`);
    } else {
      console.log('❌ nav_section索引验证失败');
    }

    // 检查数据完整性
    console.log('\n📊 数据完整性检查：');
    const toolsWithoutNavSection = await AITool.countDocuments({
      $or: [
        { nav_section: { $exists: false } },
        { nav_section: null },
        { nav_section: '' }
      ]
    });
    
    if (toolsWithoutNavSection > 0) {
      console.log(`⚠️  发现 ${toolsWithoutNavSection} 个工具缺少nav_section字段`);
      console.log('   建议运行: node scripts/updateToolNavSection.js');
    } else {
      console.log('✅ 所有工具都有nav_section字段');
    }

    // 统计各分类的工具数量
    console.log('\n📊 各分类工具统计：');
    const stats = await AITool.aggregate([
      {
        $group: {
          _id: { $ifNull: ['$nav_section', 'product'] },
          count: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]);
    
    stats.forEach(stat => {
      console.log(`  ${stat._id}: ${stat.count} 个工具`);
    });

    console.log('\n================================================================================');
    console.log('✅ 索引检查完成');
    console.log('================================================================================\n');

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ 索引检查失败:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
}

ensureNavSectionIndex();

