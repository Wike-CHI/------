/**
 * 修复占位图 URL 脚本
 * 将数据库中所有包含 admin.kairos.xingjuai.icu 的占位图 URL 转换为相对路径
 *
 * 使用方法：
 * node scripts/fixPlaceholderImageUrls.js
 */

const mongoose = require('mongoose');
const AITool = require('../models/AiTool');
require('dotenv').config();

async function fixPlaceholderImageUrls() {
  try {
    // 连接数据库
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/kairos';
    await mongoose.connect(mongoUri);
    console.log('✅ 数据库连接成功');

    // 查找所有包含 admin.kairos.xingjuai.icu 的占位图 URL
    const tools = await AITool.find({
      'config.placeholder_image_url': { $regex: /admin\.kairos\.xingjuai\.icu/i }
    });

    console.log(`📋 找到 ${tools.length} 个工具包含 admin.kairos.xingjuai.icu 的占位图 URL`);

    let fixedCount = 0;
    let errorCount = 0;

    for (const tool of tools) {
      try {
        const oldUrl = tool.config?.placeholder_image_url || '';
        
        if (oldUrl.includes('admin.kairos.xingjuai.icu')) {
          // 提取路径部分
          let newUrl = oldUrl;
          try {
            const urlObj = new URL(oldUrl);
            newUrl = urlObj.pathname; // 提取路径，如 /uploads/images/xxx.png
          } catch (e) {
            // 如果 URL 解析失败，尝试手动提取路径
            const match = oldUrl.match(/admin\.kairos\.xingjuai\.icu([^\s"']+)/i);
            if (match) {
              newUrl = match[1];
            } else {
              console.warn(`⚠️ 无法解析 URL: ${oldUrl}，跳过`);
              errorCount++;
              continue;
            }
          }

          // 更新工具配置
          if (!tool.config) {
            tool.config = {};
          }
          tool.config.placeholder_image_url = newUrl;

          await tool.save();
          console.log(`✅ 工具 "${tool.name}" (${tool.identifier}): ${oldUrl} -> ${newUrl}`);
          fixedCount++;
        }
      } catch (error) {
        console.error(`❌ 修复工具 "${tool.name}" (${tool.identifier}) 失败:`, error.message);
        errorCount++;
      }
    }

    console.log('\n📊 修复完成:');
    console.log(`   ✅ 成功修复: ${fixedCount} 个`);
    console.log(`   ❌ 修复失败: ${errorCount} 个`);
    console.log(`   📋 总计: ${tools.length} 个`);

  } catch (error) {
    console.error('❌ 脚本执行失败:', error);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log('✅ 数据库连接已关闭');
  }
}

// 执行脚本
if (require.main === module) {
  fixPlaceholderImageUrls()
    .then(() => {
      console.log('✅ 脚本执行完成');
      process.exit(0);
    })
    .catch((error) => {
      console.error('❌ 脚本执行失败:', error);
      process.exit(1);
    });
}

module.exports = { fixPlaceholderImageUrls };

