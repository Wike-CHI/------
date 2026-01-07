/**
 * 修复AIGeneration TTL问题脚本
 * 
 * 审查人: 叶维哲
 * 日期: 2025-01-15
 * 
 * 功能:
 * 1. 删除aigenerations集合的TTL索引
 * 2. 更新现有记录的expires_at字段为null
 * 3. 验证修复结果
 */

const mongoose = require('mongoose');
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });

async function fixAIGenerationTTL() {
  try {
    console.log('🔧 开始修复AIGeneration TTL问题...\n');
    
    // 连接数据库
    console.log('📡 连接数据库...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ 数据库连接成功\n');
    
    const db = mongoose.connection.db;
    const collection = db.collection('aigenerations');
    
    // 1. 检查当前索引
    console.log('📋 检查当前索引:');
    const indexes = await collection.indexes();
    const ttlIndex = indexes.find(idx => idx.name === 'expires_at_1');
    
    if (ttlIndex) {
      console.log('  找到TTL索引:', ttlIndex);
      console.log('  expireAfterSeconds:', ttlIndex.expireAfterSeconds);
    } else {
      console.log('  未找到TTL索引');
    }
    console.log('');
    
    // 2. 删除TTL索引
    if (ttlIndex) {
      console.log('🗑️  删除TTL索引...');
      try {
        await collection.dropIndex('expires_at_1');
        console.log('✅ TTL索引已删除\n');
      } catch (error) {
        if (error.codeName === 'IndexNotFound') {
          console.log('ℹ️  索引不存在，跳过删除\n');
        } else {
          throw error;
        }
      }
    }
    
    // 3. 更新现有记录的expires_at字段
    console.log('📝 更新现有记录的expires_at字段...');
    const updateResult = await collection.updateMany(
      { expires_at: { $exists: true, $ne: null } },
      { $set: { expires_at: null } }
    );
    console.log(`✅ 已更新 ${updateResult.modifiedCount} 条记录\n`);
    
    // 4. 验证修复结果
    console.log('✔️  验证修复结果:');
    const updatedIndexes = await collection.indexes();
    const stillHasTTL = updatedIndexes.find(idx => idx.name === 'expires_at_1');
    
    if (stillHasTTL) {
      console.log('❌ TTL索引仍然存在！修复失败');
    } else {
      console.log('✅ TTL索引已成功删除');
    }
    
    const recordsWithExpiry = await collection.countDocuments({
      expires_at: { $ne: null }
    });
    console.log(`📊 仍有expires_at字段的记录数: ${recordsWithExpiry}`);
    
    const totalRecords = await collection.countDocuments();
    console.log(`📊 AIGeneration记录总数: ${totalRecords}`);
    
    console.log('\n✅ 修复完成！');
    console.log('\n📋 后续步骤:');
    console.log('1. 修改 backend/models/AIGeneration.js 文件:');
    console.log('   - 将 expires_at 的 default 改为 null');
    console.log('   - 注释或删除 TTL 索引定义');
    console.log('2. 重启后端服务: pm2 restart backend');
    console.log('3. 测试生成图片功能，验证记录是否正常保存');
    
  } catch (error) {
    console.error('❌ 修复失败:', error);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log('\n🔌 数据库连接已关闭');
    process.exit(0);
  }
}

// 执行修复
fixAIGenerationTTL();

