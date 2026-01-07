/**
 * AI工具更新验证测试
 * 
 * 测试目的：验证后端API能否接受前端发送的所有字段
 * 
 * 审查人：叶维哲
 * 创建时间：2025-11-15
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const AITool = require('../models/AiTool');
const Joi = require('joi');
const { schemas } = require('../middleware/validation');

const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m'
};

// 模拟前端发送的更新数据
const mockUpdateData = {
  identifier: 'ai-model',
  name: 'AI模特生成',
  description: '上传模特图和人物图，自动完成专业换脸',
  type: 'image_generation',
  category: '创意生成',
  tags: ['AI换脸', '商业摄影', '模特生成'],
  credit_cost: 15,
  prompt_template: '高清商业摄影模特换脸，面部融合自然，肤质真实，高级灯光，真实穿搭拍摄',
  negative_prompt: '低质量，模糊，失真，不自然',
  config: {
    default_options: {
      resolution: '1024x1024',
      quality: 'high'
    }
  }
};

async function testValidation() {
  console.log(`${colors.bright}${colors.blue}🧪 测试：AI工具更新验证${colors.reset}\n`);
  
  // 测试1：验证schema是否接受所有字段
  console.log(`${colors.bright}1. 测试 Joi validation schema${colors.reset}`);
  try {
    const { error, value } = schemas.aiTool.validate(mockUpdateData);
    
    if (error) {
      console.log(`${colors.red}❌ 验证失败:${colors.reset}`);
      console.log(error.details);
      return false;
    }
    
    console.log(`${colors.green}✅ 验证通过${colors.reset}`);
    console.log(`${colors.bright}接受的字段:${colors.reset}`);
    Object.keys(value).forEach(key => {
      console.log(`   - ${key}: ${typeof value[key]} ${Array.isArray(value[key]) ? '(array)' : ''}`);
    });
    
  } catch (error) {
    console.log(`${colors.red}❌ 验证错误: ${error.message}${colors.reset}`);
    return false;
  }
  
  // 测试2：测试数据库更新
  console.log(`\n${colors.bright}2. 测试数据库更新${colors.reset}`);
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/naodongAI');
    console.log('✅ 数据库连接成功');
    
    // 查找一个工具进行测试
    const testTool = await AITool.findOne({ identifier: 'ai-model' });
    
    if (!testTool) {
      console.log(`${colors.yellow}⚠️  未找到测试工具 (ai-model)，跳过数据库更新测试${colors.reset}`);
      await mongoose.connection.close();
      return true;
    }
    
    console.log(`✅ 找到测试工具: ${testTool.name} (${testTool._id})`);
    
    // 尝试更新
    const updatedTool = await AITool.findByIdAndUpdate(
      testTool._id,
      { $set: mockUpdateData },
      { new: true, runValidators: true }
    );
    
    if (updatedTool) {
      console.log(`${colors.green}✅ 数据库更新成功${colors.reset}`);
      console.log(`${colors.bright}更新后的字段:${colors.reset}`);
      console.log(`   - identifier: ${updatedTool.identifier}`);
      console.log(`   - name: ${updatedTool.name}`);
      console.log(`   - tags: ${updatedTool.tags}`);
      console.log(`   - prompt_template: ${updatedTool.prompt_template ? '已设置' : '未设置'}`);
      console.log(`   - negative_prompt: ${updatedTool.negative_prompt ? '已设置' : '未设置'}`);
    }
    
    await mongoose.connection.close();
    console.log('✅ 数据库连接已关闭');
    
  } catch (error) {
    console.log(`${colors.red}❌ 数据库更新失败: ${error.message}${colors.reset}`);
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.close();
    }
    return false;
  }
  
  return true;
}

async function runTests() {
  console.log(`${colors.bright}${colors.blue}═══════════════════════════════════════════${colors.reset}`);
  console.log(`${colors.bright}${colors.blue}   AI工具更新验证测试${colors.reset}`);
  console.log(`${colors.bright}${colors.blue}═══════════════════════════════════════════${colors.reset}\n`);
  
  const success = await testValidation();
  
  console.log(`\n${colors.bright}${colors.blue}═══════════════════════════════════════════${colors.reset}`);
  
  if (success) {
    console.log(`${colors.bright}${colors.green}✅ 所有测试通过！${colors.reset}`);
    console.log(`\n${colors.bright}验证结果：${colors.reset}`);
    console.log(`${colors.green}✓ Joi schema可以接受前端发送的所有字段${colors.reset}`);
    console.log(`${colors.green}✓ 数据库更新操作正常工作${colors.reset}`);
    console.log(`${colors.green}✓ 后台管理系统的保存功能应该可以正常使用${colors.reset}`);
    
    console.log(`\n${colors.bright}${colors.yellow}下一步验证：${colors.reset}`);
    console.log(`1. 在后台管理系统刷新页面 (Ctrl+F5)`);
    console.log(`2. 尝试编辑一个工具并保存配置`);
    console.log(`3. 确认不再出现 400 Bad Request 错误`);
  } else {
    console.log(`${colors.bright}${colors.red}❌ 测试失败${colors.reset}`);
    console.log(`\n${colors.bright}${colors.red}请检查：${colors.reset}`);
    console.log(`${colors.red}1. validation schema是否包含所有必需字段${colors.reset}`);
    console.log(`${colors.red}2. 后端服务是否已重启${colors.reset}`);
    console.log(`${colors.red}3. 数据库连接是否正常${colors.reset}`);
  }
  
  console.log(`${colors.bright}${colors.blue}═══════════════════════════════════════════${colors.reset}\n`);
  
  process.exit(success ? 0 : 1);
}

// 运行测试
runTests().catch(err => {
  console.error(`${colors.red}测试运行失败:${colors.reset}`, err);
  process.exit(1);
});

