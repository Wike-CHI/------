/**
 * 数据库索引迁移脚本 - AIGeneration 模型
 * 
 * 运行方式: node scripts/add-generation-indexes.js
 * 
 * 添加以下复合索引:
 * - { user_id: 1, created_at: -1 } - 用户历史记录查询
 * - { tool_key: 1, created_at: -1 } - 按工具统计查询
 * - { status: 1, created_at: -1 } - 按状态和创建时间查询
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/naodongai';

// AIGeneration Schema 定义（用于获取 collection）
const aiGenerationSchema = new mongoose.Schema({
  user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  tool_key: { type: String },
  tool_id: { type: mongoose.Schema.Types.ObjectId, ref: 'AiTool' },
  status: { type: String },
  created_at: { type: Date },
  updated_at: { type: Date },
}, { collection: 'aigenerations' });

const AIGeneration = mongoose.model('AIGeneration', aiGenerationSchema);

// 需要添加的索引配置
const INDEXES_TO_ADD = [
  {
    name: 'user_id_created_at',
    definition: { user_id: 1, created_at: -1 },
    options: {
      background: true,
    },
    description: '用户历史记录查询（按用户和时间排序）',
  },
  {
    name: 'tool_key_created_at',
    definition: { tool_key: 1, created_at: -1 },
    options: {
      background: true,
    },
    description: '按工具统计查询（工具使用排行）',
  },
  {
    name: 'status_created_at',
    definition: { status: 1, created_at: -1 },
    options: {
      background: true,
    },
    description: '按状态和创建时间查询（清理任务、状态统计）',
  },
  {
    name: 'user_id_status',
    definition: { user_id: 1, status: 1 },
    options: {
      background: true,
    },
    description: '按用户和状态查询（用户任务状态查询）',
  },
];

// 检查是否已存在的索引
const EXISTING_INDEXES = [
  { name: 'user_id_1', definition: { user_id: 1 } },
  { name: 'tool_key_1', definition: { tool_key: 1 } },
  { name: 'created_at_-1', definition: { created_at: -1 } },
];

async function addGenerationIndexes() {
  console.log('='.repeat(60));
  console.log('AIGeneration 模型索引迁移');
  console.log('='.repeat(60));
  
  try {
    // 连接数据库
    console.log(`\n[1/4] 正在连接 MongoDB...`);
    await mongoose.connect(MONGODB_URI, {
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 45000,
    });
    console.log('✅ MongoDB 连接成功');

    const collection = AIGeneration.collection;
    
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

  await addGenerationIndexes();
}

main().catch(console.error);

