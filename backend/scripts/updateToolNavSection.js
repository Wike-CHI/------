/**
 * 更新工具的nav_section字段
 * 将AI视频工具迁移至视频素材工具管理
 * 将电商海报工具迁移至商品素材工具管理
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });

const mongoose = require('mongoose');
const AITool = require('../models/AiTool');

// 工具导航分类映射
const TOOL_NAV_SECTION_MAP = {
  // 视频素材工具
  'ai-video': 'video',
  
  // 商品素材工具
  'dshb': 'material', // 电商海报
  
  // 服装板块工具（默认，其他工具保持为product）
  // 所有其他工具默认保持为'product'
};

async function updateToolNavSection() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ 数据库连接成功\n');

    console.log('================================================================================');
    console.log('📊 更新工具导航分类');
    console.log('================================================================================\n');

    // 更新指定工具的nav_section
    for (const [identifier, navSection] of Object.entries(TOOL_NAV_SECTION_MAP)) {
      const result = await AITool.updateOne(
        { identifier: identifier },
        { $set: { nav_section: navSection } }
      );

      if (result.matchedCount > 0) {
        console.log(`✅ 更新工具 "${identifier}" 的 nav_section 为 "${navSection}"`);
        if (result.modifiedCount > 0) {
          console.log(`   已修改`);
        } else {
          console.log(`   (值未变化)`);
        }
      } else {
        console.log(`⚠️  工具 "${identifier}" 不存在，跳过`);
      }
    }

    // 确保所有其他工具都有nav_section字段（默认为'product'）
    const result = await AITool.updateMany(
      { nav_section: { $exists: false } },
      { $set: { nav_section: 'product' } }
    );

    if (result.modifiedCount > 0) {
      console.log(`\n✅ 为 ${result.modifiedCount} 个工具设置了默认 nav_section: 'product'`);
    }

    // 显示所有工具的nav_section
    console.log('\n📋 所有工具的导航分类：\n');
    const allTools = await AITool.find({}).select('identifier name nav_section').lean();
    
    const groupedBySection = {};
    allTools.forEach(tool => {
      const section = tool.nav_section || 'product';
      if (!groupedBySection[section]) {
        groupedBySection[section] = [];
      }
      groupedBySection[section].push(tool);
    });

    Object.entries(groupedBySection).forEach(([section, tools]) => {
      console.log(`${section.toUpperCase()}:`);
      tools.forEach(tool => {
        console.log(`  - ${tool.identifier} (${tool.name})`);
      });
      console.log('');
    });

    console.log('================================================================================');
    console.log('✅ 更新完成');
    console.log('================================================================================\n');

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ 更新失败:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
}

updateToolNavSection();

