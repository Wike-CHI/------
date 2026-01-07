/**
 * 定期清理旧的AIGeneration记录
 * 
 * 审查人: 叶维哲
 * 日期: 2025-11-15
 * 
 * 功能:
 * 1. 清理超过指定天数的AIGeneration记录
 * 2. 可选：只清理图片数据，保留统计字段
 * 3. 生成清理报告
 * 
 * 使用方法:
 * node backend/scripts/cleanOldGenerations.js --days 7
 * node backend/scripts/cleanOldGenerations.js --days 7 --keep-stats
 */

const mongoose = require('mongoose');
const fs = require('fs').promises;
const path = require('path');
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });

const AIGeneration = require('../models/AIGeneration');

// 解析命令行参数
const args = process.argv.slice(2);
const daysIndex = args.indexOf('--days');
const keepStats = args.includes('--keep-stats');
// 默认清理7天前的记录（客户生成的图片保存7天）
const DAYS = daysIndex !== -1 && args[daysIndex + 1] ? parseInt(args[daysIndex + 1]) : 7;

async function cleanOldGenerations() {
  try {
    console.log('🧹 AIGeneration记录清理任务\n');
    console.log(`📅 清理时间阈值: ${DAYS}天前`);
    console.log(`📊 保留统计数据: ${keepStats ? '是' : '否'}\n`);
    
    // 连接数据库
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ 数据库连接成功\n');
    
    // 计算时间阈值
    const thresholdDate = new Date(Date.now() - DAYS * 24 * 60 * 60 * 1000);
    console.log(`🕒 将清理 ${thresholdDate.toISOString()} 之前的记录\n`);
    
    // 统计待清理记录
    const query = { created_at: { $lt: thresholdDate } };
    const countToDelete = await AIGeneration.countDocuments(query);
    
    if (countToDelete === 0) {
      console.log('ℹ️  没有需要清理的记录');
      await mongoose.disconnect();
      process.exit(0);
    }
    
    console.log(`📊 找到 ${countToDelete} 条待清理记录\n`);
    
    // 按状态统计
    const statsByStatus = await AIGeneration.aggregate([
      { $match: query },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          total_credits: { $sum: '$credits_used' }
        }
      }
    ]);
    
    console.log('📋 待清理记录统计:');
    statsByStatus.forEach(stat => {
      console.log(`  ${stat._id}: ${stat.count}条, 积分: ${stat.total_credits}`);
    });
    console.log('');
    
    // 获取待删除的记录，用于删除图片文件
    const recordsToDelete = await AIGeneration.find(query).select('_id output_data created_at');
    
    // 1. 先删除图片文件
    let deletedFilesCount = 0;
    // 使用环境变量 GENERATED_DIR 配置路径（最灵活），如果没有设置则根据 NODE_ENV 自动判断
    const generatedDir = process.env.GENERATED_DIR || 
      (process.env.NODE_ENV === 'production' 
        ? '/www/wwwroot/naodong-backend/generated'
        : path.join(__dirname, '..', 'generated'));
    
    console.log(`📁 图片存储目录: ${generatedDir}`);
    
    for (const record of recordsToDelete) {
      try {
        const images = record.output_data?.images || [];
        for (const image of images) {
          // 处理不同的图片路径格式
          let filePath = null;
          
          if (image.file_path) {
            // 如果是绝对路径，直接使用
            if (path.isAbsolute(image.file_path)) {
              filePath = image.file_path;
            } else {
              // 如果是相对路径，需要构建完整路径
              filePath = path.join(generatedDir, image.file_path.replace(/^\/generated\//, ''));
            }
          } else if (image.file_name) {
            // 如果只有文件名，从generated目录查找
            filePath = path.join(generatedDir, image.file_name);
          } else if (image.public_url && image.public_url.startsWith('/generated/')) {
            // 如果只有public_url，提取相对路径（包含日期目录，如：20251128/xxx.png）
            const relativePath = image.public_url.replace(/^\/generated\//, '');
            filePath = path.join(generatedDir, relativePath);
          }
          
          if (filePath) {
            try {
              await fs.access(filePath);
              await fs.unlink(filePath);
              deletedFilesCount++;
              console.log(`✅ 已删除图片文件: ${filePath}`);
            } catch (unlinkError) {
              if (unlinkError.code !== 'ENOENT') {
                console.warn(`⚠️ 删除图片文件失败: ${filePath} - ${unlinkError.message}`);
              }
              // 文件不存在，忽略错误
            }
          }
        }
      } catch (error) {
        console.warn(`⚠️ 处理记录 ${record._id} 的图片时出错:`, error.message);
      }
    }
    
    console.log(`✅ 已删除 ${deletedFilesCount} 个图片文件\n`);
    
    // 2. 删除或清理数据库记录
    let result;
    if (keepStats) {
      // 只清理output_data中的图片数据，保留统计字段
      console.log('🗑️  清理图片数据...');
      result = await AIGeneration.updateMany(
        {
          ...query,
          'output_data.images': { $exists: true }
        },
        {
          $unset: { 
            'output_data.images': '',
            'output_data': ''
          }
        }
      );
      console.log(`✅ 已清理 ${result.modifiedCount} 条记录的图片数据\n`);
    } else {
      // 完全删除记录
      console.log('🗑️  删除记录...');
      result = await AIGeneration.deleteMany(query);
      console.log(`✅ 已删除 ${result.deletedCount} 条记录\n`);
    }
    
    // 验证清理结果
    console.log('✔️  验证清理结果:');
    const remainingCount = await AIGeneration.countDocuments();
    console.log(`📊 剩余记录数: ${remainingCount}`);
    
    const oldestRecord = await AIGeneration.findOne()
      .sort({ created_at: 1 })
      .select('created_at');
    
    if (oldestRecord) {
      console.log(`📅 最早记录时间: ${oldestRecord.created_at.toISOString()}`);
    }
    
    console.log('\n✅ 清理完成！');
    
  } catch (error) {
    console.error('❌ 清理失败:', error);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log('\n🔌 数据库连接已关闭');
    process.exit(0);
  }
}

// 执行清理
cleanOldGenerations();

