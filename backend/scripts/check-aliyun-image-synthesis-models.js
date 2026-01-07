/**
 * 检查阿里云 image-synthesis 模型是否被错误配置为视频类型
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const AiModel = require('../models/AiModel');

async function checkModels() {
  try {
    // 连接数据库
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/naodong';
    await mongoose.connect(mongoUri);
    console.log('✅ 数据库连接成功\n');

    // 查找所有包含 image-synthesis 的模型
    const models = await AiModel.find({
      $or: [
        { 'api_config.endpoint': { $regex: 'image-synthesis', $options: 'i' } },
        { 'api_config.endpoint': { $regex: 'image2image', $options: 'i' } },
        { 'api_config.endpoint': { $regex: 'image-to-image', $options: 'i' } },
        { identifier: { $regex: 'image-synthesis', $options: 'i' } },
        { name: { $regex: 'image-synthesis', $options: 'i' } }
      ]
    });

    console.log(`🔍 找到 ${models.length} 个相关模型:\n`);

    if (models.length === 0) {
      console.log('未找到相关模型');
      return;
    }

    models.forEach((model, index) => {
      console.log(`${index + 1}. ${model.name} (${model.identifier})`);
      console.log(`   模型类型: ${model.model_type}`);
      console.log(`   API端点: ${model.api_config?.endpoint || '未配置'}`);
      console.log(`   厂商: ${model.vendor}`);
      
      // 检查是否被错误配置为视频类型
      if (model.model_type === 'video_generation') {
        console.log(`   ⚠️  警告: 此模型被配置为视频类型，但URL包含 image-synthesis，应该是图生图类型！`);
      } else if (model.model_type === 'image_to_image' || model.model_type === 'image_editing') {
        console.log(`   ✅ 模型类型正确`);
      } else {
        console.log(`   ⚠️  建议: URL包含 image-synthesis，建议使用 image_to_image 或 image_editing 类型`);
      }
      console.log('');
    });

    // 统计
    const videoTypeCount = models.filter(m => m.model_type === 'video_generation').length;
    if (videoTypeCount > 0) {
      console.log(`\n⚠️  发现 ${videoTypeCount} 个模型被错误配置为视频类型！`);
      console.log('建议将这些模型的 model_type 修改为 image_to_image 或 image_editing');
    }

  } catch (error) {
    console.error('❌ 检查失败:', error);
  } finally {
    await mongoose.disconnect();
    console.log('\n✅ 数据库连接已关闭');
  }
}

checkModels();

