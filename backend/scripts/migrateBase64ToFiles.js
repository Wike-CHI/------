/**
 * 迁移数据库中的base64图片到文件系统
 * 使用方法: node scripts/migrateBase64ToFiles.js [--dry-run]
 * 
 * 注意：此脚本会：
 * 1. 查找所有包含base64图片的记录
 * 2. 将base64解码并保存为文件
 * 3. 更新数据库中的public_url为文件URL
 * 
 * 使用 --dry-run 参数可以预览将要执行的操作，不会实际修改数据库
 */

const mongoose = require('mongoose');
const AIGeneration = require('../models/AIGeneration');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
require('dotenv').config();

// 导入base64处理函数（从aiGenerationService.js中提取）
const isBase64ImageUrl = (url) => {
  if (!url || typeof url !== 'string') return false;
  const base64ImageRegex = /^data:image\/[a-zA-Z0-9]+;base64,/;
  return base64ImageRegex.test(url);
};

const cleanBase64Data = (base64Data) => {
  if (!base64Data || typeof base64Data !== 'string') {
    throw new Error('Base64数据为空或类型错误');
  }
  return base64Data
    .replace(/\s/g, '')
    .replace(/\r/g, '')
    .replace(/\n/g, '');
};

const parseBase64ImageUrl = (base64Url) => {
  if (!isBase64ImageUrl(base64Url)) {
    return { mimeType: null, base64Data: null, error: '不是有效的Base64图片URL格式' };
  }
  
  const parts = base64Url.split(',');
  if (parts.length !== 2) {
    return { mimeType: null, base64Data: null, error: 'Base64 URL格式错误：缺少数据部分' };
  }
  
  const header = parts[0];
  const base64Data = parts[1];
  
  const mimeMatch = /^data:image\/([a-zA-Z0-9]+);base64$/i.exec(header);
  if (!mimeMatch) {
    return { mimeType: null, base64Data: null, error: '无法从Base64 URL中提取MIME类型' };
  }
  
  const mimeType = `image/${mimeMatch[1].toLowerCase()}`;
  
  let cleanedData;
  try {
    cleanedData = cleanBase64Data(base64Data);
  } catch (error) {
    return { mimeType: null, base64Data: null, error: `Base64数据清洗失败: ${error.message}` };
  }
  
  return { mimeType, base64Data: cleanedData };
};

const saveBase64ToFile = (base64Data, mimeType) => {
  // 验证base64格式
  const base64Regex = /^[A-Za-z0-9+/]*={0,2}$/;
  if (!base64Regex.test(base64Data)) {
    throw new Error('Base64数据格式无效');
  }
  
  // 转换为Buffer
  const buffer = Buffer.from(base64Data, 'base64');
  if (!buffer || buffer.length === 0) {
    throw new Error('Base64转换后的Buffer为空');
  }
  
  // 确定扩展名
  let extension = 'png';
  if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') {
    extension = 'jpg';
  } else if (mimeType === 'image/png') {
    extension = 'png';
  } else if (mimeType === 'image/gif') {
    extension = 'gif';
  } else if (mimeType === 'image/webp') {
    extension = 'webp';
  }
  
  // 生成文件名
  const now = new Date();
  const dateDir = now.toISOString().slice(0, 10).replace(/-/g, '');
  const timestamp = now.getTime();
  const uuid = uuidv4().replace(/-/g, '').slice(0, 12);
  const fileName = `${timestamp}_${uuid}.${extension}`;
  
  // 构建输出目录
  const baseDir = process.env.GENERATED_DIR || 
    (process.env.NODE_ENV === 'production'
      ? '/www/wwwroot/naodong-backend/generated'
      : path.join(__dirname, '..', 'generated'));
  const dateDirPath = path.join(baseDir, dateDir);
  
  // 确保目录存在
  if (!fs.existsSync(dateDirPath)) {
    fs.mkdirSync(dateDirPath, { recursive: true });
  }
  
  // 构建完整文件路径
  const outputPath = path.join(dateDirPath, fileName);
  
  // 写入文件
  fs.writeFileSync(outputPath, buffer);
  
  // 返回相对路径
  return {
    filePath: outputPath,
    fileName: fileName,
    publicUrl: `/generated/${dateDir}/${fileName}`
  };
};

const migrateBase64ToFiles = async (dryRun = false) => {
  try {
    // 连接数据库
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/naodong';
    await mongoose.connect(mongoUri);
    console.log('✅ 数据库连接成功');

    if (dryRun) {
      console.log('🔍 [预览模式] 不会实际修改数据库');
    } else {
      console.log('⚠️  [执行模式] 将实际修改数据库');
    }

    // 查询所有生成记录
    const generations = await AIGeneration.find({}).lean();
    console.log(`📊 总共有 ${generations.length} 条生成记录`);

    let migratedCount = 0;
    let errorCount = 0;
    const errors = [];

    // 处理每条记录
    for (const gen of generations) {
      const images = gen.output_data?.images || [];
      let hasChanges = false;
      const updatedImages = [];

      for (const img of images) {
        const publicUrl = img.public_url || img.url || '';
        
        if (isBase64ImageUrl(publicUrl) || publicUrl.startsWith('data:image')) {
          try {
            // 解析base64
            const parseResult = parseBase64ImageUrl(publicUrl);
            if (parseResult.error) {
              throw new Error(parseResult.error);
            }

            // 保存为文件
            const saved = saveBase64ToFile(parseResult.base64Data, parseResult.mimeType);
            
            // 更新图片对象
            updatedImages.push({
              ...img,
              public_url: saved.publicUrl,
              url: saved.publicUrl,
              file_path: saved.filePath,
              file_name: saved.fileName
            });
            
            hasChanges = true;
            migratedCount++;
            
            console.log(`✅ [${dryRun ? '预览' : '迁移'}] 记录 ${gen._id}: ${publicUrl.substring(0, 50)}... -> ${saved.publicUrl}`);
          } catch (error) {
            errorCount++;
            errors.push({
              generationId: gen._id.toString(),
              error: error.message,
              publicUrl: publicUrl.substring(0, 100) + '...'
            });
            console.error(`❌ [错误] 记录 ${gen._id}: ${error.message}`);
            
            // 如果迁移失败，保留原始数据
            updatedImages.push(img);
          }
        } else {
          // 不是base64，保持不变
          updatedImages.push(img);
        }
      }

      // 如果有更改，更新数据库
      if (hasChanges && !dryRun) {
        await AIGeneration.updateOne(
          { _id: gen._id },
          { 
            $set: { 
              'output_data.images': updatedImages 
            } 
          }
        );
      }
    }

    console.log('\n📈 迁移统计:');
    console.log(`  - 成功迁移: ${migratedCount} 张图片`);
    console.log(`  - 失败数量: ${errorCount} 张图片`);

    if (errors.length > 0) {
      console.log('\n❌ 失败记录:');
      errors.slice(0, 10).forEach((err, index) => {
        console.log(`  ${index + 1}. 记录ID: ${err.generationId}`);
        console.log(`     错误: ${err.error}`);
        console.log(`     Base64预览: ${err.publicUrl}`);
        console.log('');
      });
    }

    await mongoose.disconnect();
    console.log('\n✅ 迁移完成');
  } catch (error) {
    console.error('❌ 迁移失败:', error);
    process.exit(1);
  }
};

// 解析命令行参数
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');

migrateBase64ToFiles(dryRun);

