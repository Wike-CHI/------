/**
 * 新增AI工具自动测试脚本
 * 
 * 测试人员: AI助手
 * 审查人: 叶维哲
 * 
 * 功能:
 * 1. 验证5个新工具是否正确添加到数据库
 * 2. 验证工具配置是否正确
 * 3. 验证积分消耗是否符合预期
 * 4. 验证提示词模板是否已设置
 */

const mongoose = require('mongoose');
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
// 连接数据库
const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✓ MongoDB连接成功\n');
  } catch (error) {
    console.error('✗ MongoDB连接失败:', error);
    process.exit(1);
  }
};

// 预期的工具配置
const expectedTools = {
  'white-background': {
    name: '白底图生成',
    credit_cost: 10,
    type: 'image_editing',
    category: '图像处理',
    enabled: true
  },
  'model-pose-change': {
    name: '模特换姿',
    credit_cost: 15,
    type: 'image_to_image',
    category: '图像处理',
    enabled: true
  },
  'model-tryon': {
    name: '模特试衣',
    credit_cost: 20,
    type: 'image_to_image',
    category: '图像处理',
    enabled: true
  },
  'fashion-design': {
    name: '服装设计',
    credit_cost: 25,
    type: 'text_to_image',
    category: '创意生成',
    enabled: true
  },
  'comic-illustration': {
    name: '漫画插画',
    credit_cost: 18,
    type: 'text_to_image',
    category: '创意生成',
    enabled: true
  }
};

// 测试函数
const runTests = async () => {
  const AITool = require('../models/AiTool');
  
  console.log('='.repeat(60));
  console.log('新增AI工具自动测试');
  console.log('='.repeat(60));
  console.log('');
  
  let totalTests = 0;
  let passedTests = 0;
  let failedTests = 0;
  const errors = [];
  
  // 测试1: 验证工具数量
  console.log('测试 1: 验证工具总数');
  totalTests++;
  try {
    const totalCount = await AITool.countDocuments();
    if (totalCount >= 11) {
      console.log(`✓ 工具总数: ${totalCount} (预期: ≥11)`);
      passedTests++;
    } else {
      console.log(`✗ 工具总数: ${totalCount} (预期: ≥11)`);
      failedTests++;
      errors.push('工具总数不足');
    }
  } catch (error) {
    console.log(`✗ 测试失败: ${error.message}`);
    failedTests++;
    errors.push(error.message);
  }
  console.log('');
  
  // 测试2: 验证每个新工具
  console.log('测试 2: 验证新工具配置');
  for (const [identifier, expected] of Object.entries(expectedTools)) {
    totalTests++;
    try {
      const tool = await AITool.findOne({ identifier });
      
      if (!tool) {
        console.log(`✗ 工具 "${identifier}" 不存在`);
        failedTests++;
        errors.push(`工具 ${identifier} 不存在`);
        continue;
      }
      
      // 验证各项配置
      const checks = [
        { field: 'name', value: tool.name, expected: expected.name },
        { field: 'credit_cost', value: tool.credit_cost, expected: expected.credit_cost },
        { field: 'type', value: tool.type, expected: expected.type },
        { field: 'category', value: tool.category, expected: expected.category },
        { field: 'enabled', value: tool.enabled, expected: expected.enabled }
      ];
      
      let allChecksPass = true;
      for (const check of checks) {
        if (check.value !== check.expected) {
          allChecksPass = false;
          console.log(`  ✗ ${check.field}: ${check.value} (预期: ${check.expected})`);
        }
      }
      
      if (allChecksPass) {
        console.log(`✓ 工具 "${expected.name}" (${identifier}) - 所有配置正确`);
        passedTests++;
      } else {
        console.log(`✗ 工具 "${expected.name}" (${identifier}) - 配置有误`);
        failedTests++;
        errors.push(`工具 ${identifier} 配置不正确`);
      }
      
    } catch (error) {
      console.log(`✗ 测试工具 "${identifier}" 失败: ${error.message}`);
      failedTests++;
      errors.push(error.message);
    }
  }
  console.log('');
  
  // 测试3: 验证提示词模板
  console.log('测试 3: 验证提示词模板');
  totalTests++;
  try {
    const toolsWithoutPrompt = await AITool.find({
      identifier: { $in: Object.keys(expectedTools) },
      $or: [
        { prompt_template: null },
        { prompt_template: '' }
      ]
    });
    
    if (toolsWithoutPrompt.length === 0) {
      console.log('✓ 所有新工具都有提示词模板');
      passedTests++;
    } else {
      console.log(`✗ ${toolsWithoutPrompt.length} 个工具缺少提示词模板:`);
      toolsWithoutPrompt.forEach(tool => {
        console.log(`  - ${tool.name} (${tool.identifier})`);
      });
      failedTests++;
      errors.push('部分工具缺少提示词模板');
    }
  } catch (error) {
    console.log(`✗ 测试失败: ${error.message}`);
    failedTests++;
    errors.push(error.message);
  }
  console.log('');
  
  // 测试4: 验证工作流配置
  console.log('测试 4: 验证工作流配置');
  totalTests++;
  try {
    const toolsWithWorkflow = await AITool.find({
      identifier: { $in: Object.keys(expectedTools) },
      'config.workflow': { $exists: true }
    });
    
    if (toolsWithWorkflow.length === 5) {
      console.log('✓ 所有新工具都有工作流配置');
      passedTests++;
    } else {
      console.log(`✗ 只有 ${toolsWithWorkflow.length}/5 个工具有工作流配置`);
      failedTests++;
      errors.push('部分工具缺少工作流配置');
    }
  } catch (error) {
    console.log(`✗ 测试失败: ${error.message}`);
    failedTests++;
    errors.push(error.message);
  }
  console.log('');
  
  // 测试5: 验证启用状态
  console.log('测试 5: 验证启用状态');
  totalTests++;
  try {
    const disabledTools = await AITool.find({
      identifier: { $in: Object.keys(expectedTools) },
      enabled: false
    });
    
    if (disabledTools.length === 0) {
      console.log('✓ 所有新工具都已启用');
      passedTests++;
    } else {
      console.log(`✗ ${disabledTools.length} 个工具未启用:`);
      disabledTools.forEach(tool => {
        console.log(`  - ${tool.name} (${tool.identifier})`);
      });
      failedTests++;
      errors.push('部分工具未启用');
    }
  } catch (error) {
    console.log(`✗ 测试失败: ${error.message}`);
    failedTests++;
    errors.push(error.message);
  }
  console.log('');
  
  // 测试总结
  console.log('='.repeat(60));
  console.log('测试总结');
  console.log('='.repeat(60));
  console.log(`总测试数: ${totalTests}`);
  console.log(`通过: ${passedTests} ✓`);
  console.log(`失败: ${failedTests} ✗`);
  console.log(`成功率: ${((passedTests / totalTests) * 100).toFixed(1)}%`);
  
  if (failedTests > 0) {
    console.log('');
    console.log('失败详情:');
    errors.forEach((error, index) => {
      console.log(`${index + 1}. ${error}`);
    });
  }
  
  console.log('');
  console.log('='.repeat(60));
  
  return failedTests === 0;
};

// 主函数
const main = async () => {
  try {
    await connectDB();
    const allTestsPassed = await runTests();
    
    if (allTestsPassed) {
      console.log('✓ 所有测试通过！');
      console.log('');
      console.log('下一步:');
      console.log('1. 访问管理后台查看新工具');
      console.log('2. 测试工具配置功能');
      console.log('3. 验证前端API返回');
      console.log('');
      process.exit(0);
    } else {
      console.log('✗ 部分测试失败，请检查上述错误');
      console.log('');
      process.exit(1);
    }
  } catch (error) {
    console.error('测试执行失败:', error);
    process.exit(1);
  }
};

// 执行测试
main();

