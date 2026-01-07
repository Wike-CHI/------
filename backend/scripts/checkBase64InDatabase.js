/**
 * 检查数据库中是否存在base64图片数据
 * 使用方法: node scripts/checkBase64InDatabase.js
 */

const mongoose = require('mongoose');
const AIGeneration = require('../models/AIGeneration');
require('dotenv').config();

const checkBase64InDatabase = async () => {
  try {
    // 连接数据库
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/naodong';
    await mongoose.connect(mongoUri);
    console.log('✅ 数据库连接成功');

    // 查询所有生成记录
    const generations = await AIGeneration.find({}).lean();
    console.log(`📊 总共有 ${generations.length} 条生成记录`);

    let base64Count = 0;
    let fileUrlCount = 0;
    const base64Records = [];

    // 检查每条记录
    for (const gen of generations) {
      const images = gen.output_data?.images || [];
      
      for (const img of images) {
        const publicUrl = img.public_url || img.url || '';
        
        if (publicUrl.startsWith('data:image')) {
          base64Count++;
          base64Records.push({
            generationId: gen._id.toString(),
            userId: gen.user_id?.toString() || 'unknown',
            toolKey: gen.tool_key,
            createdAt: gen.created_at,
            publicUrl: publicUrl.substring(0, 100) + '...' // 只显示前100个字符
          });
        } else if (publicUrl.startsWith('/') || publicUrl.startsWith('http')) {
          fileUrlCount++;
        }
      }
    }

    console.log('\n📈 统计结果:');
    console.log(`  - Base64图片数量: ${base64Count}`);
    console.log(`  - 文件URL数量: ${fileUrlCount}`);
    console.log(`  - 包含Base64的记录数: ${base64Records.length}`);

    if (base64Count > 0) {
      console.log('\n⚠️  发现Base64数据，前10条记录:');
      base64Records.slice(0, 10).forEach((record, index) => {
        console.log(`  ${index + 1}. 记录ID: ${record.generationId}`);
        console.log(`     用户ID: ${record.userId}`);
        console.log(`     工具: ${record.toolKey}`);
        console.log(`     创建时间: ${record.createdAt}`);
        console.log(`     Base64预览: ${record.publicUrl}`);
        console.log('');
      });
    } else {
      console.log('\n✅ 未发现Base64数据，所有图片都是文件URL格式');
    }

    await mongoose.disconnect();
    console.log('\n✅ 检查完成');
  } catch (error) {
    console.error('❌ 检查失败:', error);
    process.exit(1);
  }
};

checkBase64InDatabase();

