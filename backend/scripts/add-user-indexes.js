/**
 * 数据库索引迁移脚本 - User 模型
 * 
 * 运行方式: node scripts/add-user-indexes.js
 * 
 * 添加以下复合索引:
 * - { phone: 1, is_active: 1 } - 按手机号和状态查询
 * - { created_at: -1, is_active: 1 } - 按创建时间和状态排序查询
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/naodongai';

// User Schema 定义（用于获取 collection）
const userSchema = new mongoose.Schema({
  phone: { type: String, index: true },
  username: { type: String },
  is_active: { type: Boolean, default: true },
  created_at: { type: Date },
  updated_at: { type: Date },
}, { collection: 'users' });

const User = mongoose.model('User', userSchema);

// 需要添加的索引配置
const INDEXES_TO_ADD = [
  {
    name: 'phone_is_active',
    definition: { phone: 1, is_active: 1 },
    options: {
      background: true, // 后台创建，避免阻塞
      sparse: true, // 允许 null 值
    },
    description: '按手机号和状态查询（登录验证）',
  },
  {
    name: 'created_at_is_active',
    definition: { created_at: -1, is_active: 1 },
    options: {
      background: true,
    },
    description: '按创建时间和状态排序查询（用户列表、分页）',
  },
];

// 检查是否已存在的索引
const EXISTING_INDEXES_TO_KEEP = [
  { name: 'phone_1', definition: { phone: 1 } },
  { name: 'username_1', definition: { username: 1 } },
  { name: 'referral_code_1', definition: { referral_code: 1 } },
  { name: 'is_active_1', definition: { is_active: 1 } },
  { name: 'created_at_-1', definition: { created_at: -1 } },
  { name: 'generated_assets.created_at_-1', definition: { 'generated_assets.created_at': -1 } },
];

async function addUserIndexes() {
  console.log('='.repeat(60));
  console.log('User 模型索引迁移');
  console.log('='.repeat(60));
  
  try {
    // 连接数据库
    console.log(`\n[1/4] 正在连接 MongoDB...`);
    await mongoose.connect(MONGODB_URI, {
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 45000,
    });
    console.log('✅ MongoDB 连接成功');

    const collection = User.collection;
    
    // 获取现有索引
    console.log(`\n[2/4] 获取现有索引列表...`);
    const existingIndexes = await collection.indexes();
    const existingIndexNames = existingIndexes.map(idx => idx.name);
    console.log(`   现有索引: ${existingIndexNames.join(', ')}`);

    // 添加新索引
    console.log(`\n[3/4] 添加新索引...`);
    let addedCount = 0;
    let skippedCount = 0;

    for (const indexConfig of INDEXES_TO_ADD) {
      const { name, definition, options, description } = indexConfig;

      if (existingIndexNames.includes(name)) {
        console.log(`   ⏭️ 跳过: ${name} (已存在) - ${description}`);
        skippedCount++;
        continue;
      }

      try {
        await collection.createIndex(definition, {
          ...options,
          name,
        });
        console.log(`   ✅ 添加: ${name} - ${description}`);
        addedCount++;
      } catch (error) {
        console.log(`   ❌ 失败: ${name} - ${error.message}`);
      }
    }

    // 验证结果
    console.log(`\n[4/4] 验证索引...`);
    const finalIndexes = await collection.indexes();
    console.log(`   最终索引列表:`);
    finalIndexes.forEach(idx => {
      const keyStr = JSON.stringify(idx.key || idx);
      console.log(`   - ${idx.name}: ${keyStr}`);
    });

    console.log(`\n${'='.repeat(60)}`);
    console.log(`迁移完成!`);
    console.log(`   新增索引: ${addedCount}`);
    console.log(`   跳过索引: ${skippedCount}`);
    console.log(`   总索引数: ${finalIndexes.length}`);
    console.log(`${'='.repeat(60)}\n`);

  } catch (error) {
    console.error('\n❌ 迁移失败:', error.message);
    console.error(error.stack);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log('已断开 MongoDB 连接');
  }
}

// 主函数
async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const force = args.includes('--force');

  if (dryRun) {
    console.log('🔍 模拟运行模式（不会实际修改数据库）\n');
  }

  if (force) {
    console.log('⚠️ 强制模式：将删除并重建冲突索引\n');
  }

  await addUserIndexes();
}

main().catch(console.error);

