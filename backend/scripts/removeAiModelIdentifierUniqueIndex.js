/**
 * 删除 AiModel 集合中的 identifier_1 唯一索引
 * 允许同一模型创建多个实例（用于不同的配置、密钥等）
 */

const mongoose = require('mongoose');
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/naodongAI';

async function removeIdentifierUniqueIndex() {
  try {
    console.log('🔌 正在连接 MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✅ MongoDB 连接成功');

    const db = mongoose.connection.db;
    const collection = db.collection('aimodels');

    // 获取所有索引
    const indexes = await collection.indexes();
    console.log('📋 当前索引列表:');
    indexes.forEach(index => {
      console.log(`  - ${index.name}: ${JSON.stringify(index.key)}`);
    });

    // 检查是否存在 identifier_1 索引
    const identifierIndex = indexes.find(index => index.name === 'identifier_1');
    
    if (identifierIndex) {
      console.log('\n🔍 找到 identifier_1 索引:');
      console.log(`  名称: ${identifierIndex.name}`);
      console.log(`  键: ${JSON.stringify(identifierIndex.key)}`);
      console.log(`  唯一: ${identifierIndex.unique || false}`);
      
      // 删除索引
      console.log('\n🗑️  正在删除 identifier_1 唯一索引...');
      await collection.dropIndex('identifier_1');
      console.log('✅ identifier_1 索引已成功删除');
    } else {
      console.log('\n✅ identifier_1 索引不存在，无需删除');
    }

    // 验证索引已删除
    const updatedIndexes = await collection.indexes();
    console.log('\n📋 更新后的索引列表:');
    updatedIndexes.forEach(index => {
      console.log(`  - ${index.name}: ${JSON.stringify(index.key)}`);
    });

    const stillExists = updatedIndexes.find(index => index.name === 'identifier_1');
    if (stillExists) {
      console.error('\n❌ 警告：identifier_1 索引仍然存在！');
      process.exit(1);
    } else {
      console.log('\n✅ 验证通过：identifier_1 索引已成功删除');
    }

    await mongoose.connection.close();
    console.log('\n✅ 操作完成，MongoDB 连接已关闭');
    process.exit(0);
  } catch (error) {
    console.error('❌ 操作失败:', error);
    if (error.code === 27) {
      console.error('   索引不存在，可能已经被删除');
    }
    await mongoose.connection.close();
    process.exit(1);
  }
}

// 运行脚本
removeIdentifierUniqueIndex();

