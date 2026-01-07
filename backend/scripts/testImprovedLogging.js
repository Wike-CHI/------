/**
 * 测试改进的日志和错误检查
 * 
 * 功能：验证新增的参数验证、错误检查和日志输出
 * 
 * 执行方式：node backend/scripts/testImprovedLogging.js
 * 
 * 审查人：叶维哲
 */

const mongoose = require('mongoose');
const path = require('path');
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });

const AITool = require('../models/AiTool');
const User = require('../models/User');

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
  section: (msg) => console.log(`\n${colors.cyan}═══ ${msg} ═══${colors.reset}\n`)
};

async function testImprovedLogging() {
  try {
    log.section('改进日志和错误检查测试');
    
    // 连接数据库
    log.info('连接数据库...');
    await mongoose.connect(process.env.MONGODB_URI);
    log.success('数据库连接成功');
    
    // 测试1: 工具配置完整性
    log.section('测试1: 工具配置完整性检查');
    const tools = await AITool.find({ enabled: true });
    log.info(`共找到 ${tools.length} 个启用的工具`);
    
    let configCompleteCount = 0;
    for (const tool of tools) {
      const checks = {
        identifier: !!tool.identifier,
        name: !!tool.name,
        credit_cost: typeof tool.credit_cost === 'number',
        instruction: !!tool.config?.instruction,
        workflow: !!tool.config?.workflow
      };
      
      const isComplete = Object.values(checks).every(v => v);
      if (isComplete) {
        configCompleteCount++;
        log.success(`${tool.name}: 配置完整`);
      } else {
        log.warning(`${tool.name}: 配置不完整`);
        console.log('  缺失项:', Object.entries(checks)
          .filter(([k, v]) => !v)
          .map(([k]) => k)
          .join(', '));
      }
    }
    
    log.info(`配置完整的工具: ${configCompleteCount}/${tools.length}`);
    
    // 测试2: 用户状态检查
    log.section('测试2: 用户状态检查');
    const users = await User.find({}).limit(5);
    log.info(`检查前 ${users.length} 个用户`);
    
    for (const user of users) {
      const status = {
        active: user.is_active ? '✅' : '❌',
        role: user.role,
        credits: user.credits_balance
      };
      
      log.info(`用户 ${user.username}: 状态=${status.active}, 角色=${status.role}, 积分=${status.credits}`);
      
      // 不再检查会员等级，只检查积分是否充足
      // 检查积分
      if (user.credits_balance <= 0) {
        log.warning(`  积分不足，无法使用服务`);
      }
    }
    
    // 测试3: 模特试衣配置验证
    log.section('测试3: 模特试衣配置验证');
    const modelTryon = await AITool.findOne({ identifier: 'model-tryon' });
    if (modelTryon) {
      const workflow = modelTryon.config?.workflow || {};
      log.info('模特试衣配置:');
      console.log('  - require_reference:', workflow.require_reference);
      console.log('  - max_images:', workflow.max_images);
      console.log('  - requires_prompt:', workflow.requires_prompt);
      
      if (workflow.max_images === 3) {
        log.success('支持三图模式（模特+上装+下装）');
      } else {
        log.warning('未配置三图模式支持');
      }
    } else {
      log.error('未找到模特试衣工具');
    }
    
    // 测试4: 漫画插画配置验证
    log.section('测试4: 漫画插画配置验证');
    const comicIllustration = await AITool.findOne({ identifier: 'comic-illustration' });
    if (comicIllustration) {
      const workflow = comicIllustration.config?.workflow || {};
      log.info('漫画插画配置:');
      console.log('  - no_main_image:', workflow.no_main_image);
      console.log('  - requires_prompt:', workflow.requires_prompt);
      
      if (workflow.no_main_image === true) {
        log.success('无需主图上传（纯文本生成）');
      } else {
        log.warning('未配置no_main_image');
      }
    } else {
      log.error('未找到漫画插画工具');
    }
    
    // 测试5: 所有工具的instruction检查
    log.section('测试5: AI指令(instruction)完整性');
    const toolsWithInstruction = await AITool.find({ 'config.instruction': { $exists: true, $ne: '' } });
    const toolsWithoutInstruction = await AITool.find({ 
      $or: [
        { 'config.instruction': { $exists: false } },
        { 'config.instruction': '' }
      ]
    });
    
    log.info(`有AI指令的工具: ${toolsWithInstruction.length}`);
    log.info(`缺少AI指令的工具: ${toolsWithoutInstruction.length}`);
    
    if (toolsWithoutInstruction.length > 0) {
      log.warning('以下工具缺少AI指令:');
      toolsWithoutInstruction.forEach(tool => {
        console.log(`  - ${tool.name} (${tool.identifier})`);
      });
    }
    
    // 总结
    log.section('测试总结');
    const summary = {
      '工具总数': tools.length,
      '配置完整': configCompleteCount,
      '有AI指令': toolsWithInstruction.length,
      '缺少AI指令': toolsWithoutInstruction.length
    };
    
    console.table(summary);
    
    if (configCompleteCount === tools.length && toolsWithoutInstruction.length === 0) {
      log.success('所有测试通过！配置完整且无缺失');
    } else {
      log.warning('存在配置不完整的工具，请检查');
    }
    
  } catch (error) {
    log.error(`测试失败: ${error.message}`);
    console.error(error);
  } finally {
    await mongoose.connection.close();
    log.info('数据库连接已关闭');
  }
}

// 运行测试
testImprovedLogging().catch(console.error);

