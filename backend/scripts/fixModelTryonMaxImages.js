/**
 * 修复模特试衣 max_images 配置
 * 
 * 执行方式：node backend/scripts/fixModelTryonMaxImages.js
 */

const mongoose = require('mongoose');
const path = require('path');
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });

const AITool = require('../models/AiTool');

async function fix() {
  try {
    console.log('连接数据库...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ 数据库连接成功');
    
    console.log('\n更新模特试衣 max_images 配置...');
    const result = await AITool.findOneAndUpdate(
      { identifier: 'model-tryon' },
      { 
        $set: { 
          'config.workflow.max_images': 3 
        } 
      },
      { new: true }
    );
    
    if (result) {
      console.log('✅ 更新成功:', result.identifier);
      console.log('   - max_images:', result.config.workflow.max_images);
      console.log('   - workflow:', JSON.stringify(result.config.workflow, null, 2));
    } else {
      console.log('❌ 未找到 model-tryon 工具');
    }
    
    await mongoose.connection.close();
    console.log('\n✅ 完成');
    process.exit(0);
  } catch (error) {
    console.error('❌ 错误:', error.message);
    await mongoose.connection.close();
    process.exit(1);
  }
}

fix();

