/**
 * 验证工具配置脚本
 * 检查工具配置是否正确
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const AITool = require('../models/AiTool');

async function verifyConfig() {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/naodongai');
    console.log('✅ MongoDB 连接成功');

    const tool = await AITool.findOne({ identifier: 'white-background' });
    if (tool) {
      console.log('\n📋 白底图配置验证:');
      console.log('   名称:', tool.name);
      console.log('   描述:', tool.description);
      console.log('   积分:', tool.credit_cost);
      console.log('   提示词长度:', tool.prompt_template ? tool.prompt_template.length : 0);
      console.log('   提示词前100字符:', tool.prompt_template ? tool.prompt_template.substring(0, 100) + '...' : '未配置');
      console.log('   负向提示词:', tool.negative_prompt || '未配置');
    } else {
      console.log('❌ 未找到白底图工具');
    }

    const allTools = await AITool.find({}).sort({ created_at: -1 });
    console.log(`\n📊 工具总数: ${allTools.length}`);
    console.log('\n工具列表:');
    allTools.forEach(t => {
      console.log(`   - ${t.name} (${t.identifier}) - 积分: ${t.credit_cost}, 提示词: ${t.prompt_template ? '已配置' : '未配置'}`);
    });

  } catch (error) {
    console.error('❌ 验证失败:', error);
  } finally {
    await mongoose.connection.close();
  }
}

verifyConfig();

