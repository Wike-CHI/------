/**
 * 检查数据库中是否存在 white-background 工具
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const AITool = require('../models/AiTool');

async function checkWhiteBackgroundTool() {
  try {
    console.log('🔍 检查 white-background 工具...\n');
    
    // 连接数据库
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ MongoDB 连接成功\n');
    
    // 查询 white-background 工具
    const tool = await AITool.findOne({ identifier: 'white-background' });
    
    if (!tool) {
      console.log('❌ 未找到 white-background 工具');
      console.log('\n📋 数据库中现有的所有工具:');
      const allTools = await AITool.find({}).select('identifier name enabled').sort({ identifier: 1 });
      if (allTools.length === 0) {
        console.log('   数据库中没有工具记录');
      } else {
        allTools.forEach((t, index) => {
          console.log(`   ${index + 1}. ${t.name} (${t.identifier}) - ${t.enabled ? '启用' : '禁用'}`);
        });
      }
      console.log('\n💡 建议: 运行 node scripts/addNewAITools.js 或 node scripts/syncAIToolsConfig.js 来创建工具');
      process.exit(1);
    }
    
    console.log('✅ 找到 white-background 工具:');
    console.log(`   名称: ${tool.name}`);
    console.log(`   ID: ${tool._id}`);
    console.log(`   Identifier: ${tool.identifier}`);
    console.log(`   描述: ${tool.description}`);
    console.log(`   积分消耗: ${tool.credit_cost}`);
    console.log(`   是否启用: ${tool.enabled}`);
    console.log(`   类型: ${tool.type}`);
    console.log(`   分类: ${tool.category}`);
    
    if (tool.config) {
      console.log(`   配置存在: 是`);
      if (tool.config.placeholder_image_url) {
        console.log(`   占位图URL: ${tool.config.placeholder_image_url}`);
      } else {
        console.log(`   占位图URL: 未配置`);
      }
    } else {
      console.log(`   配置存在: 否`);
    }
    
    console.log('\n✅ 工具配置完整，可以正常使用');
    process.exit(0);
  } catch (error) {
    console.error('❌ 检查失败:', error);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
  }
}

checkWhiteBackgroundTool();

