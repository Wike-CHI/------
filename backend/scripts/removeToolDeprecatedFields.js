/**
 * 删除工具模型中废弃字段的数据
 * 删除字段：
 * - api_endpoint
 * - api_key_id
 * - model_version
 * 
 * 使用方法：
 * node scripts/removeToolDeprecatedFields.js
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const AITool = require('../models/AiTool');

async function removeDeprecatedFields() {
  try {
    // 连接数据库
    const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI;
    if (!mongoUri) {
      throw new Error('MONGODB_URI 环境变量未设置');
    }

    await mongoose.connect(mongoUri, {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });

    console.log('✅ 数据库连接成功');

    // 查询所有工具
    const tools = await AITool.find({}).lean();
    console.log(`📊 找到 ${tools.length} 个工具`);

    // 统计需要删除的字段
    let hasApiEndpoint = 0;
    let hasApiKeyId = 0;
    let hasModelVersion = 0;

    tools.forEach(tool => {
      if (tool.api_endpoint) hasApiEndpoint++;
      if (tool.api_key_id) hasApiKeyId++;
      if (tool.model_version) hasModelVersion++;
    });

    console.log('\n📈 字段统计:');
    console.log(`   - api_endpoint: ${hasApiEndpoint} 个工具有此字段`);
    console.log(`   - api_key_id: ${hasApiKeyId} 个工具有此字段`);
    console.log(`   - model_version: ${hasModelVersion} 个工具有此字段`);

    if (hasApiEndpoint === 0 && hasApiKeyId === 0 && hasModelVersion === 0) {
      console.log('\n✅ 所有工具都没有这些废弃字段，无需删除');
      await mongoose.disconnect();
      return;
    }

    // 确认删除
    console.log('\n⚠️  准备删除以下字段:');
    if (hasApiEndpoint > 0) console.log(`   - api_endpoint (${hasApiEndpoint} 个工具)`);
    if (hasApiKeyId > 0) console.log(`   - api_key_id (${hasApiKeyId} 个工具)`);
    if (hasModelVersion > 0) console.log(`   - model_version (${hasModelVersion} 个工具)`);

    // 执行删除操作（使用 $unset 删除字段）
    // 注意：$unset 的值可以是任意值（包括空字符串），MongoDB 会删除该字段
    const updateResult = await AITool.updateMany(
      {},
      {
        $unset: {
          api_endpoint: 1,
          api_key_id: 1,
          model_version: 1
        }
      }
    );

    console.log('\n✅ 删除操作完成:');
    console.log(`   - 匹配文档数: ${updateResult.matchedCount}`);
    console.log(`   - 修改文档数: ${updateResult.modifiedCount}`);

    // 等待一下确保操作完成
    await new Promise(resolve => setTimeout(resolve, 500));

    // 验证删除结果（直接查询字段是否存在）
    const toolsAfter = await AITool.find({}).select('identifier api_endpoint api_key_id model_version').lean();
    let stillHasApiEndpoint = 0;
    let stillHasApiKeyId = 0;
    let stillHasModelVersion = 0;

    toolsAfter.forEach(tool => {
      if (tool.api_endpoint) stillHasApiEndpoint++;
      if (tool.api_key_id) stillHasApiKeyId++;
      if (tool.model_version) stillHasModelVersion++;
    });

    console.log('\n🔍 验证结果:');
    if (stillHasApiEndpoint > 0) {
      console.log(`   ⚠️  仍有 ${stillHasApiEndpoint} 个工具包含 api_endpoint 字段`);
      // 显示哪些工具仍有此字段
      const toolsWithEndpoint = toolsAfter.filter(t => t.api_endpoint);
      toolsWithEndpoint.forEach(t => {
        console.log(`      - ${t.identifier}: ${t.api_endpoint}`);
      });
    } else {
      console.log(`   ✅ api_endpoint 字段已完全删除`);
    }

    if (stillHasApiKeyId > 0) {
      console.log(`   ⚠️  仍有 ${stillHasApiKeyId} 个工具包含 api_key_id 字段`);
      // 显示哪些工具仍有此字段
      const toolsWithKeyId = toolsAfter.filter(t => t.api_key_id);
      toolsWithKeyId.forEach(t => {
        console.log(`      - ${t.identifier}: ${t.api_key_id}`);
      });
    } else {
      console.log(`   ✅ api_key_id 字段已完全删除`);
    }

    if (stillHasModelVersion > 0) {
      console.log(`   ⚠️  仍有 ${stillHasModelVersion} 个工具包含 model_version 字段`);
      // 显示哪些工具仍有此字段
      const toolsWithVersion = toolsAfter.filter(t => t.model_version);
      toolsWithVersion.forEach(t => {
        console.log(`      - ${t.identifier}: ${t.model_version}`);
      });
    } else {
      console.log(`   ✅ model_version 字段已完全删除`);
    }

    // 如果还有字段未删除，尝试使用更强制的方法
    if (stillHasApiEndpoint > 0 || stillHasApiKeyId > 0 || stillHasModelVersion > 0) {
      console.log('\n🔄 尝试使用更强制的方法删除...');
      
      // 逐个工具删除字段
      for (const tool of toolsAfter) {
        const updateData = {};
        if (tool.api_endpoint) updateData.api_endpoint = undefined;
        if (tool.api_key_id) updateData.api_key_id = undefined;
        if (tool.model_version) updateData.model_version = undefined;
        
        if (Object.keys(updateData).length > 0) {
          await AITool.findByIdAndUpdate(tool._id, { $unset: updateData });
        }
      }
      
      console.log('✅ 强制删除完成，请重新运行脚本验证');
    }

    console.log('\n✅ 迁移完成！');

  } catch (error) {
    console.error('❌ 迁移失败:', error);
    throw error;
  } finally {
    await mongoose.disconnect();
    console.log('✅ 数据库连接已关闭');
  }
}

// 运行迁移
if (require.main === module) {
  removeDeprecatedFields()
    .then(() => {
      console.log('\n✅ 脚本执行成功');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\n❌ 脚本执行失败:', error);
      process.exit(1);
    });
}

module.exports = removeDeprecatedFields;

