/**
 * AI工具配置测试脚本
 * 
 * 功能：自动测试11个AI工具的配置完整性和一致性
 * 用途：验证数据库配置、API响应、workflow配置
 * 
 * 执行方式：node backend/scripts/testAIToolsConfig.js
 * 
 * 审查人：叶维哲
 */

const mongoose = require('mongoose');
const path = require('path');
const axios = require('axios');
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });

const AITool = require('../models/AiTool');

// 颜色输出
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m'
};

const log = {
  success: (msg) => console.log(`${colors.green}✅ ${msg}${colors.reset}`),
  error: (msg) => console.log(`${colors.red}❌ ${msg}${colors.reset}`),
  warning: (msg) => console.log(`${colors.yellow}⚠️  ${msg}${colors.reset}`),
  info: (msg) => console.log(`${colors.blue}ℹ️  ${msg}${colors.reset}`),
  section: (msg) => console.log(`\n${colors.cyan}${'='.repeat(60)}\n${msg}\n${'='.repeat(60)}${colors.reset}\n`)
};

// 11个工具的期望配置
const EXPECTED_TOOLS = {
  'comic-illustration': {
    name: '漫画插画',
    creditCost: 18,
    workflow: {
      no_main_image: true,
      requires_prompt: true
    }
  },
  'fashion-design': {
    name: '服装设计',
    creditCost: 25,
    workflow: {
      require_reference: false,
      requires_prompt: true
    }
  },
  'model-tryon': {
    name: '模特试衣',
    creditCost: 20,
    workflow: {
      require_reference: true,
      max_images: 3
    }
  },
  'model-pose-change': {
    name: '模特换姿',
    creditCost: 15,
    workflow: {
      require_reference: true
    }
  },
  'white-background': {
    name: '白底图生成',
    creditCost: 10,
    workflow: {
      require_reference: false
    }
  },
  'color-change': {
    name: '商品换色',
    creditCost: 8,
    workflow: {
      show_color_picker: true
    }
  },
  'scene-change': {
    name: '场景更换',
    creditCost: 10,
    workflow: {
      show_scene_picker: true
    }
  },
  'ai-model': {
    name: 'AI模特生成',
    creditCost: 15,
    workflow: {
      require_reference: true
    }
  },
  'try-on-clothes': {
    name: '同版型试衣',
    creditCost: 12,
    workflow: {
      require_reference: true
    }
  },
  'glasses-tryon': {
    name: '配件试戴',
    creditCost: 10,
    workflow: {
      require_reference: true
    }
  },
  'shoe-tryon': {
    name: '鞋靴试穿',
    creditCost: 11,
    workflow: {
      require_reference: true
    }
  }
};

// 测试结果统计
const testResults = {
  total: 0,
  passed: 0,
  failed: 0,
  warnings: 0,
  errors: []
};

/**
 * 测试1：数据库配置完整性
 */
async function testDatabaseConfig() {
  log.section('测试1：数据库配置完整性');
  
  try {
    const tools = await AITool.find({}).lean();
    
    log.info(`数据库中共有 ${tools.length} 个工具`);
    testResults.total++;
    
    if (tools.length !== 11) {
      log.error(`期望11个工具，实际 ${tools.length} 个`);
      testResults.errors.push('工具数量不匹配');
      testResults.failed++;
      return false;
    }
    
    log.success('工具数量正确：11个');
    testResults.passed++;
    
    // 检查每个工具
    for (const [identifier, expected] of Object.entries(EXPECTED_TOOLS)) {
      const tool = tools.find(t => t.identifier === identifier);
      
      if (!tool) {
        log.error(`缺少工具: ${identifier} (${expected.name})`);
        testResults.errors.push(`缺少工具: ${identifier}`);
        testResults.failed++;
        testResults.total++;
        continue;
      }
      
      testResults.total++;
      
      // 检查名称
      if (tool.name !== expected.name) {
        log.warning(`${identifier}: 名称不匹配。期望 "${expected.name}"，实际 "${tool.name}"`);
        testResults.warnings++;
      }
      
      // 检查积分
      if (tool.credit_cost !== expected.creditCost) {
        log.error(`${identifier}: 积分不匹配。期望 ${expected.creditCost}，实际 ${tool.credit_cost}`);
        testResults.errors.push(`${identifier} 积分不匹配`);
        testResults.failed++;
        continue;
      }
      
      // 检查 instruction
      if (!tool.config?.instruction || tool.config.instruction.trim() === '') {
        log.error(`${identifier}: 缺少 instruction 配置`);
        testResults.errors.push(`${identifier} 缺少 instruction`);
        testResults.failed++;
        continue;
      }
      
      // 检查 workflow
      if (!tool.config?.workflow) {
        log.error(`${identifier}: 缺少 workflow 配置`);
        testResults.errors.push(`${identifier} 缺少 workflow`);
        testResults.failed++;
        continue;
      }
      
      // 验证特殊 workflow 字段
      for (const [key, value] of Object.entries(expected.workflow)) {
        if (tool.config.workflow[key] !== value) {
          log.warning(`${identifier}: workflow.${key} 不匹配。期望 ${value}，实际 ${tool.config.workflow[key]}`);
          testResults.warnings++;
        }
      }
      
      log.success(`${identifier} (${tool.name}) - 配置正确`);
      testResults.passed++;
    }
    
    return true;
  } catch (error) {
    log.error(`数据库测试失败: ${error.message}`);
    testResults.errors.push(`数据库测试失败: ${error.message}`);
    testResults.failed++;
    return false;
  }
}

/**
 * 测试2：API端点响应
 */
async function testAPIEndpoint() {
  log.section('测试2：API端点响应');
  
  try {
    const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:10015';
    const url = `${API_BASE_URL}/api/ai-tools/enabled`;
    
    log.info(`请求API: ${url}`);
    testResults.total++;
    
    const response = await axios.get(url);
    
    if (response.status !== 200) {
      log.error(`API返回状态码: ${response.status}`);
      testResults.errors.push(`API状态码错误: ${response.status}`);
      testResults.failed++;
      return false;
    }
    
    const data = response.data;
    
    // 检查响应格式
    if (!data.success || !data.data || !Array.isArray(data.data.tools)) {
      log.error('API响应格式错误');
      testResults.errors.push('API响应格式错误');
      testResults.failed++;
      return false;
    }
    
    log.success('API响应格式正确');
    testResults.passed++;
    testResults.total++;
    
    const tools = data.data.tools;
    
    if (tools.length !== 11) {
      log.error(`API返回工具数量不正确: ${tools.length}`);
      testResults.errors.push('API工具数量不匹配');
      testResults.failed++;
      return false;
    }
    
    log.success(`API返回11个工具`);
    testResults.passed++;
    testResults.total++;
    
    // 检查每个工具的字段
    for (const tool of tools) {
      const identifier = tool.identifier || tool.id;
      const expected = EXPECTED_TOOLS[identifier];
      
      if (!expected) {
        log.warning(`API返回了未预期的工具: ${identifier}`);
        testResults.warnings++;
        continue;
      }
      
      testResults.total++;
      
      // 检查必需字段
      const requiredFields = ['id', 'name', 'description', 'creditCost', 'workflow'];
      const missingFields = requiredFields.filter(field => !tool[field]);
      
      if (missingFields.length > 0) {
        log.error(`${identifier}: 缺少字段 ${missingFields.join(', ')}`);
        testResults.errors.push(`${identifier} 缺少字段`);
        testResults.failed++;
        continue;
      }
      
      // 检查 workflow 配置
      const workflow = tool.workflow;
      for (const [key, value] of Object.entries(expected.workflow)) {
        if (workflow[key] !== value) {
          log.warning(`${identifier}: API返回的 workflow.${key} 不匹配。期望 ${value}，实际 ${workflow[key]}`);
          testResults.warnings++;
        }
      }
      
      log.success(`${identifier} - API字段完整`);
      testResults.passed++;
    }
    
    return true;
  } catch (error) {
    log.error(`API测试失败: ${error.message}`);
    if (error.response) {
      log.error(`API响应状态: ${error.response.status}`);
      log.error(`API响应数据: ${JSON.stringify(error.response.data, null, 2)}`);
    }
    testResults.errors.push(`API测试失败: ${error.message}`);
    testResults.failed++;
    return false;
  }
}

/**
 * 测试3：特殊工具配置
 */
async function testSpecialToolsConfig() {
  log.section('测试3：特殊工具配置');
  
  try {
    // 测试漫画插画（no_main_image）
    testResults.total++;
    const comicIllustration = await AITool.findOne({ identifier: 'comic-illustration' });
    if (comicIllustration?.config?.workflow?.no_main_image === true) {
      log.success('漫画插画: no_main_image 配置正确');
      testResults.passed++;
    } else {
      log.error('漫画插画: no_main_image 配置错误');
      testResults.errors.push('漫画插画配置错误');
      testResults.failed++;
    }
    
    // 测试模特试衣（max_images: 3）
    testResults.total++;
    const modelTryon = await AITool.findOne({ identifier: 'model-tryon' });
    if (modelTryon?.config?.workflow?.max_images === 3) {
      log.success('模特试衣: max_images = 3 配置正确');
      testResults.passed++;
    } else {
      log.error(`模特试衣: max_images 配置错误，实际值: ${modelTryon?.config?.workflow?.max_images}`);
      testResults.errors.push('模特试衣配置错误');
      testResults.failed++;
    }
    
    // 测试商品换色（show_color_picker）
    testResults.total++;
    const colorChange = await AITool.findOne({ identifier: 'color-change' });
    if (colorChange?.config?.workflow?.show_color_picker === true) {
      log.success('商品换色: show_color_picker 配置正确');
      testResults.passed++;
    } else {
      log.error('商品换色: show_color_picker 配置错误');
      testResults.errors.push('商品换色配置错误');
      testResults.failed++;
    }
    
    // 测试场景更换（show_scene_picker）
    testResults.total++;
    const sceneChange = await AITool.findOne({ identifier: 'scene-change' });
    if (sceneChange?.config?.workflow?.show_scene_picker === true) {
      log.success('场景更换: show_scene_picker 配置正确');
      testResults.passed++;
    } else {
      log.error('场景更换: show_scene_picker 配置错误');
      testResults.errors.push('场景更换配置错误');
      testResults.failed++;
    }
    
    return true;
  } catch (error) {
    log.error(`特殊工具配置测试失败: ${error.message}`);
    testResults.errors.push(`特殊工具配置测试失败: ${error.message}`);
    testResults.failed++;
    return false;
  }
}

/**
 * 打印测试结果摘要
 */
function printSummary() {
  log.section('测试结果摘要');
  
  console.log(`总测试项: ${testResults.total}`);
  console.log(`${colors.green}✅ 通过: ${testResults.passed}${colors.reset}`);
  console.log(`${colors.red}❌ 失败: ${testResults.failed}${colors.reset}`);
  console.log(`${colors.yellow}⚠️  警告: ${testResults.warnings}${colors.reset}`);
  
  if (testResults.errors.length > 0) {
    console.log(`\n${colors.red}错误列表:${colors.reset}`);
    testResults.errors.forEach((error, index) => {
      console.log(`  ${index + 1}. ${error}`);
    });
  }
  
  const successRate = testResults.total > 0 
    ? ((testResults.passed / testResults.total) * 100).toFixed(2) 
    : 0;
  
  console.log(`\n${colors.cyan}成功率: ${successRate}%${colors.reset}`);
  
  if (testResults.failed === 0) {
    log.success('\n🎉 所有测试通过！');
    return 0;
  } else {
    log.error(`\n💔 ${testResults.failed} 个测试失败`);
    return 1;
  }
}

/**
 * 主测试流程
 */
async function runTests() {
  console.log(`${colors.cyan}`);
  console.log('╔═══════════════════════════════════════════════════════════╗');
  console.log('║                                                           ║');
  console.log('║         AI工具配置自动化测试脚本                           ║');
  console.log('║                                                           ║');
  console.log('║         测试11个AI工具的完整配置                           ║');
  console.log('║                                                           ║');
  console.log('╚═══════════════════════════════════════════════════════════╝');
  console.log(colors.reset);
  
  try {
    // 连接数据库
    log.info('连接MongoDB数据库...');
    await mongoose.connect(process.env.MONGODB_URI);
    log.success('数据库连接成功');
    
    // 执行测试
    await testDatabaseConfig();
    await testAPIEndpoint();
    await testSpecialToolsConfig();
    
    // 打印摘要
    const exitCode = printSummary();
    
    // 关闭数据库连接
    await mongoose.connection.close();
    log.info('数据库连接已关闭');
    
    process.exit(exitCode);
  } catch (error) {
    log.error(`测试执行失败: ${error.message}`);
    console.error(error);
    await mongoose.connection.close();
    process.exit(1);
  }
}

// 执行测试
runTests();

