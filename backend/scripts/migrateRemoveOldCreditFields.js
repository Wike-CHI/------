/**
 * 数据库迁移脚本：删除旧的积分相关字段
 * 
 * 此脚本将：
 * 1. 删除 UserCredit 集合中的旧字段：credit_type, status, subscription_type
 * 2. 确保所有记录都有新字段：credit_source, credit_status, points
 * 
 * 运行方式：
 * node scripts/migrateRemoveOldCreditFields.js
 */

const mongoose = require('mongoose');
const UserCredit = require('../models/UserCredit');
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
async function migrateRemoveOldCreditFields() {
  try {
    // 连接数据库
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/naodong';
    await mongoose.connect(mongoUri, {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });
    console.log('✅ 数据库连接成功');

    // 1. 首先确保所有记录都有新字段（数据迁移）
    console.log('\n📋 步骤1: 确保所有记录都有新字段...');
    
    // 使用原生 MongoDB 查询，避免 Mongoose 验证问题
    const db = mongoose.connection.db;
    const collection = db.collection('usercredits');
    
    // 查找所有缺少新字段的记录
    const creditsWithoutNewFields = await collection.find({
      $or: [
        { credit_source: { $exists: false } },
        { credit_source: null },
        { credit_status: { $exists: false } },
        { credit_status: null },
        { points: { $exists: false } },
        { points: null }
      ]
    }).toArray();
    
    let migratedCount = 0;
    
    for (const credit of creditsWithoutNewFields) {
      const updateData = {};
      
      // 迁移 credit_source
      if (!credit.credit_source || credit.credit_source === null) {
        if (credit.credit_type === 'subscription') {
          updateData.credit_source = 'subscription';
        } else {
          updateData.credit_source = 'reward';
        }
      }
      
      // 迁移 credit_status
      if (!credit.credit_status || credit.credit_status === null) {
        if (credit.status && credit.status !== null) {
          updateData.credit_status = credit.status;
        } else {
          updateData.credit_status = 'active';
        }
      }
      
      // 迁移 points
      if (!credit.points && credit.points !== 0) {
        updateData.points = credit.remaining || credit.amount || 0;
      }
      
      if (Object.keys(updateData).length > 0) {
        await collection.updateOne(
          { _id: credit._id },
          { $set: updateData }
        );
        migratedCount++;
        console.log(`  ✅ 已修复记录: ${credit._id}`);
      }
    }
    
    console.log(`✅ 已迁移 ${migratedCount} 条记录`);

    // 2. 删除旧字段
    console.log('\n📋 步骤2: 删除旧字段...');
    
    // 使用原生 MongoDB 操作，确保所有记录都被更新
    const unsetResult = await collection.updateMany(
      {
        $or: [
          { credit_type: { $exists: true } },
          { status: { $exists: true } },
          { subscription_type: { $exists: true } }
        ]
      },
      {
        $unset: {
          credit_type: '',
          status: '',
          subscription_type: ''
        }
      }
    );

    console.log(`✅ 已更新 ${unsetResult.modifiedCount} 条记录，删除旧字段`);

    // 3. 再次修复任何遗漏的记录
    console.log('\n📋 步骤3: 再次检查并修复遗漏的记录...');
    const remainingIssues = await collection.find({
      $or: [
        { credit_source: { $exists: false } },
        { credit_source: null },
        { credit_status: { $exists: false } },
        { credit_status: null },
        { points: { $exists: false } },
        { points: null }
      ]
    }).toArray();
    
    if (remainingIssues.length > 0) {
      console.log(`发现 ${remainingIssues.length} 条需要修复的记录，正在自动修复...`);
      for (const credit of remainingIssues) {
        const fixData = {};
        
        if (!credit.credit_source || credit.credit_source === null) {
          fixData.credit_source = 'reward'; // 默认值
        }
        if (!credit.credit_status || credit.credit_status === null) {
          fixData.credit_status = 'active'; // 默认值
        }
        if (!credit.points && credit.points !== 0) {
          fixData.points = credit.remaining || credit.amount || 0;
        }
        
        if (Object.keys(fixData).length > 0) {
          await collection.updateOne(
            { _id: credit._id },
            { $set: fixData }
          );
          console.log(`  ✅ 已修复记录: ${credit._id}`);
        }
      }
    }
    
    // 4. 验证迁移结果
    console.log('\n📋 步骤4: 验证迁移结果...');
    const finalCheckWithoutNewFields = await collection.find({
      $or: [
        { credit_source: { $exists: false } },
        { credit_source: null },
        { credit_status: { $exists: false } },
        { credit_status: null },
        { points: { $exists: false } },
        { points: null }
      ]
    }).toArray();

    if (finalCheckWithoutNewFields.length > 0) {
      console.warn(`⚠️  警告: 仍有 ${finalCheckWithoutNewFields.length} 条记录缺少新字段`);
      console.warn('这些记录的ID:', finalCheckWithoutNewFields.map(c => c._id));
      console.warn('详细信息:');
      for (const credit of finalCheckWithoutNewFields) {
        console.warn(`  - ${credit._id}:`, {
          has_credit_source: credit.credit_source !== undefined && credit.credit_source !== null,
          has_credit_status: credit.credit_status !== undefined && credit.credit_status !== null,
          has_points: credit.points !== undefined && credit.points !== null,
          remaining: credit.remaining,
          amount: credit.amount
        });
      }
    } else {
      console.log('✅ 所有记录都已包含新字段');
    }

    const finalCheckWithOldFields = await collection.find({
      $or: [
        { credit_type: { $exists: true } },
        { status: { $exists: true } },
        { subscription_type: { $exists: true } }
      ]
    }).toArray();

    if (finalCheckWithOldFields.length > 0) {
      console.warn(`⚠️  警告: 仍有 ${finalCheckWithOldFields.length} 条记录包含旧字段`);
      console.warn('正在强制删除这些旧字段...');
      
      // 强制删除旧字段
      const forceUnsetResult = await collection.updateMany(
        {
          $or: [
            { credit_type: { $exists: true } },
            { status: { $exists: true } },
            { subscription_type: { $exists: true } }
          ]
        },
        {
          $unset: {
            credit_type: '',
            status: '',
            subscription_type: ''
          }
        }
      );
      
      console.log(`✅ 已强制删除 ${forceUnsetResult.modifiedCount} 条记录的旧字段`);
      
      // 再次验证
      const finalCheck = await collection.find({
        $or: [
          { credit_type: { $exists: true } },
          { status: { $exists: true } },
          { subscription_type: { $exists: true } }
        ]
      }).toArray();
      
      if (finalCheck.length > 0) {
        console.warn(`⚠️  仍有 ${finalCheck.length} 条记录包含旧字段，可能需要手动检查`);
      } else {
        console.log('✅ 所有旧字段已删除');
      }
    } else {
      console.log('✅ 所有旧字段已删除');
    }

    console.log('\n✅ 迁移完成！');
    console.log('\n📊 统计信息:');
    const totalCredits = await collection.countDocuments({});
    const activeCredits = await collection.countDocuments({ credit_status: 'active' });
    const frozenCredits = await collection.countDocuments({ credit_status: 'frozen' });
    // expired 状态已删除，不再统计
    const expiredCredits = 0;
    
    console.log(`  总记录数: ${totalCredits}`);
    console.log(`  活跃积分: ${activeCredits}`);
    console.log(`  冻结积分: ${frozenCredits}`);
    console.log(`  过期积分: ${expiredCredits}`);

  } catch (error) {
    console.error('❌ 迁移失败:', error);
    throw error;
  } finally {
    await mongoose.disconnect();
    console.log('\n✅ 数据库连接已关闭');
  }
}

// 运行迁移
if (require.main === module) {
  migrateRemoveOldCreditFields()
    .then(() => {
      console.log('\n✅ 脚本执行完成');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\n❌ 脚本执行失败:', error);
      process.exit(1);
    });
}

module.exports = migrateRemoveOldCreditFields;

