/**
 * 初始化工具排序值脚本
 * 为所有现有工具设置默认的 sort_order 值
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const connectDB = require('../config/database');
const AITool = require('../models/AiTool'); // 🔒 修复：文件名是 AiTool.js，不是 AITool.js

// 定义默认的工具排序顺序（按identifier）
const DEFAULT_TOOL_ORDER = [
  'white-background',      // 1. 白底图
  'model-pose-change',     // 2. 模特换姿
  'model-tryon',          // 3. 模特试衣
  'fashion-design',       // 4. 服装设计
  'comic-illustration',   // 5. 漫画插画
  'style-to-sketch',      // 6. 款生线稿
  'fabric-tryon',         // 7. 线稿生款
  'print-design',         // 8. 印花上稿
  'pattern-extract',      // 9. 印花提取
  'ai-video'              // 10. AI视频
];

async function initToolSortOrder() {
  try {
    // 连接数据库
    await connectDB();
    console.log('✅ 数据库连接成功');

    // 获取所有工具
    const allTools = await AITool.find({}).lean();
    console.log(`📋 找到 ${allTools.length} 个工具`);

    let updatedCount = 0;
    let createdCount = 0;
    let maxSortOrder = 0;

    // 首先，为已定义顺序的工具设置排序值
    for (let i = 0; i < DEFAULT_TOOL_ORDER.length; i++) {
      const identifier = DEFAULT_TOOL_ORDER[i];
      const sortOrder = i + 1; // 从1开始
      
      const tool = allTools.find(t => t.identifier === identifier);
      if (tool) {
        const currentSortOrder = tool.config?.sort_order;
        
        // 如果工具没有 sort_order 或 sort_order 为 undefined/null
        if (currentSortOrder === undefined || currentSortOrder === null) {
          // 检查是否有其他工具使用了这个排序值
          const conflictingTool = await AITool.findOne({
            _id: { $ne: tool._id },
            'config.sort_order': sortOrder
          });
          
        if (conflictingTool) {
          // 如果冲突，将冲突工具的排序值设置为 maxSortOrder + 1
          const newSortOrder = maxSortOrder + 1;
          const conflictingToolDoc = await AITool.findById(conflictingTool._id);
          if (conflictingToolDoc) {
            if (!conflictingToolDoc.config) {
              conflictingToolDoc.config = {};
            }
            conflictingToolDoc.config.sort_order = newSortOrder;
            await conflictingToolDoc.save();
          }
          console.log(`🔄 工具 ${conflictingTool.name} 的排序值从 ${sortOrder} 调整为 ${newSortOrder}（避免冲突）`);
          maxSortOrder = newSortOrder;
        }
          
          // 更新当前工具的排序值
          // 使用 MongoDB 原生驱动直接更新，绕过 Mongoose
          const db = mongoose.connection.db;
          const collection = db.collection('aitools');
          const updateResult = await collection.updateOne(
            { _id: tool._id },
            { $set: { 'config.sort_order': sortOrder } }
          );
          
          if (updateResult.modifiedCount > 0 || updateResult.matchedCount > 0) {
            // 验证保存结果
            const verifyTool = await AITool.findById(tool._id).lean();
            console.log(`   🔍 数据库验证: ${verifyTool?.config?.sort_order}`);
          } else {
            console.log(`   ⚠️  更新失败，matchedCount: ${updateResult.matchedCount}, modifiedCount: ${updateResult.modifiedCount}`);
          }
          
          console.log(`✅ 设置工具 ${tool.name} (${identifier}) 的排序值为 ${sortOrder}`);
          updatedCount++;
          maxSortOrder = Math.max(maxSortOrder, sortOrder);
        } else {
          console.log(`⏭️  工具 ${tool.name} (${identifier}) 已有排序值 ${currentSortOrder}，跳过`);
          maxSortOrder = Math.max(maxSortOrder, currentSortOrder);
        }
      } else {
        console.log(`⚠️  未找到工具: ${identifier}`);
      }
    }

    // 为未在默认顺序中的工具设置排序值（从 maxSortOrder + 1 开始）
    const toolsWithoutOrder = allTools.filter(tool => {
      const sortOrder = tool.config?.sort_order;
      return (sortOrder === undefined || sortOrder === null) && 
             !DEFAULT_TOOL_ORDER.includes(tool.identifier);
    });

    if (toolsWithoutOrder.length > 0) {
      console.log(`\n📝 为 ${toolsWithoutOrder.length} 个未定义顺序的工具设置排序值...`);
      
      // 按 identifier 字母顺序排序
      toolsWithoutOrder.sort((a, b) => (a.identifier || '').localeCompare(b.identifier || ''));
      
      for (let i = 0; i < toolsWithoutOrder.length; i++) {
        const tool = toolsWithoutOrder[i];
        const sortOrder = maxSortOrder + i + 1;
        
        // 检查是否有冲突
        const conflictingTool = await AITool.findOne({
          _id: { $ne: tool._id },
          'config.sort_order': sortOrder
        });
        
        if (conflictingTool) {
          // 如果冲突，跳过这个排序值
          const newSortOrder = maxSortOrder + toolsWithoutOrder.length + 1;
          const toolDoc = await AITool.findById(tool._id);
          if (toolDoc) {
            if (!toolDoc.config) {
              toolDoc.config = {};
            }
            toolDoc.config.sort_order = newSortOrder;
            await toolDoc.save();
          }
          console.log(`✅ 设置工具 ${tool.name} (${tool.identifier}) 的排序值为 ${newSortOrder}`);
          maxSortOrder = newSortOrder;
        } else {
          const toolDoc = await AITool.findById(tool._id);
          if (toolDoc) {
            if (!toolDoc.config) {
              toolDoc.config = {};
            }
            toolDoc.config.sort_order = sortOrder;
            toolDoc.markModified('config');
            await toolDoc.save();
          }
          console.log(`✅ 设置工具 ${tool.name} (${tool.identifier}) 的排序值为 ${sortOrder}`);
          maxSortOrder = sortOrder;
        }
        
        updatedCount++;
      }
    }

    console.log(`\n✅ 初始化完成！`);
    console.log(`   - 更新了 ${updatedCount} 个工具的排序值`);
    console.log(`   - 最大排序值: ${maxSortOrder}`);

    // 验证：检查是否所有工具都有排序值
    // 等待一小段时间，确保数据库写入完成
    await new Promise(resolve => setTimeout(resolve, 500));
    
    // 使用 lean() 查询，直接获取原始数据
    const toolsAfterUpdate = await AITool.find({}).lean();
    const toolsWithoutSortOrder = [];
    
    console.log(`\n🔍 验证排序值设置情况:`);
    for (const tool of toolsAfterUpdate) {
      // 直接检查 lean() 查询返回的对象
      const sortOrder = tool.config?.sort_order;
      
      // 调试：打印完整的 config 对象
      if (sortOrder === undefined || sortOrder === null) {
        console.log(`   ⚠️  ${tool.name} (${tool.identifier}): 无排序值`);
        console.log(`      config 对象:`, JSON.stringify(tool.config || {}, null, 2));
        toolsWithoutSortOrder.push(tool);
      } else {
        console.log(`   ✅ ${tool.name} (${tool.identifier}): ${sortOrder}`);
      }
    }

    if (toolsWithoutSortOrder.length > 0) {
      console.log(`\n⚠️  警告：仍有 ${toolsWithoutSortOrder.length} 个工具没有排序值:`);
      toolsWithoutSortOrder.forEach(t => {
        console.log(`   - ${t.name} (${t.identifier})`);
      });
    } else {
      console.log(`\n✅ 所有工具都已设置排序值！`);
    }

    process.exit(0);
  } catch (error) {
    console.error('❌ 初始化失败:', error);
    process.exit(1);
  }
}

// 运行脚本
if (require.main === module) {
  initToolSortOrder();
}

module.exports = initToolSortOrder;

