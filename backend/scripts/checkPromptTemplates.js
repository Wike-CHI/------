/**
 * 检查所有AI工具是否都有提示词模板
 * 
 * 用途：
 * - 验证数据库中所有工具都有 prompt_template
 * - 列出缺少提示词的工具
 * - 提供修复建议
 * 
 * 审查人: 叶维哲
 * 创建日期: 2025-11-15
 */

const mongoose = require('mongoose');
const AITool = require('../models/AiTool');

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });

const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m'
};

async function checkPromptTemplates() {
  try {
    console.log(`${colors.cyan}${colors.bright}=== AI工具提示词模板检查 ===${colors.reset}\n`);
    
    // 连接数据库
    await mongoose.connect(process.env.MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });
    console.log(`${colors.green}✓ 数据库连接成功${colors.reset}\n`);
    
    // 查询所有工具
    const allTools = await AITool.find({});
    console.log(`${colors.blue}总工具数: ${allTools.length}${colors.reset}`);
    
    // 启用的工具
    const enabledTools = allTools.filter(tool => tool.enabled);
    console.log(`${colors.blue}启用的工具: ${enabledTools.length}${colors.reset}\n`);
    
    // 检查缺少提示词的工具
    const missingPromptTools = allTools.filter(tool => 
      !tool.prompt_template || tool.prompt_template.trim() === ''
    );
    
    const enabledMissingPrompt = enabledTools.filter(tool => 
      !tool.prompt_template || tool.prompt_template.trim() === ''
    );
    
    // 显示结果
    if (missingPromptTools.length === 0) {
      console.log(`${colors.green}${colors.bright}✓ 所有工具都有提示词模板${colors.reset}\n`);
    } else {
      console.log(`${colors.yellow}${colors.bright}⚠ 发现 ${missingPromptTools.length} 个工具缺少提示词模板${colors.reset}\n`);
      
      console.log(`${colors.bright}缺少提示词的工具列表:${colors.reset}`);
      console.log('─'.repeat(80));
      console.log(`${'工具ID'.padEnd(25)} | ${'标识符'.padEnd(20)} | ${'名称'.padEnd(15)} | 状态`);
      console.log('─'.repeat(80));
      
      missingPromptTools.forEach(tool => {
        const statusColor = tool.enabled ? colors.yellow : colors.reset;
        const status = tool.enabled ? '启用 ⚠' : '禁用';
        console.log(
          `${tool._id.toString().padEnd(25)} | ` +
          `${tool.identifier.padEnd(20)} | ` +
          `${tool.name.padEnd(15)} | ` +
          `${statusColor}${status}${colors.reset}`
        );
      });
      console.log('─'.repeat(80));
      console.log('');
    }
    
    // 启用但缺少提示词的工具（严重问题）
    if (enabledMissingPrompt.length > 0) {
      console.log(`${colors.red}${colors.bright}❌ 严重: ${enabledMissingPrompt.length} 个启用的工具缺少提示词${colors.reset}`);
      console.log(`${colors.red}这些工具将无法正常工作，请立即配置提示词！${colors.reset}\n`);
      
      console.log(`${colors.bright}需要立即修复的工具:${colors.reset}`);
      enabledMissingPrompt.forEach((tool, index) => {
        console.log(`${colors.red}${index + 1}. ${tool.identifier} (${tool.name})${colors.reset}`);
      });
      console.log('');
    }
    
    // 有提示词的工具
    const withPromptTools = allTools.filter(tool => 
      tool.prompt_template && tool.prompt_template.trim() !== ''
    );
    
    if (withPromptTools.length > 0) {
      console.log(`${colors.green}✓ ${withPromptTools.length} 个工具有提示词模板${colors.reset}`);
      console.log(`${colors.bright}工具列表:${colors.reset}`);
      withPromptTools.forEach((tool, index) => {
        const statusIcon = tool.enabled ? '✓' : '○';
        const statusColor = tool.enabled ? colors.green : colors.reset;
        const promptPreview = tool.prompt_template.length > 40 
          ? tool.prompt_template.substring(0, 40) + '...' 
          : tool.prompt_template;
        console.log(
          `${statusColor}${statusIcon}${colors.reset} ` +
          `${(index + 1).toString().padStart(2)}. ` +
          `${tool.identifier.padEnd(20)} - ${promptPreview}`
        );
      });
      console.log('');
    }
    
    // 统计信息
    console.log(`${colors.cyan}${colors.bright}=== 统计信息 ===${colors.reset}`);
    console.log(`总工具数:           ${allTools.length}`);
    console.log(`启用的工具:         ${enabledTools.length}`);
    console.log(`有提示词的工具:     ${colors.green}${withPromptTools.length}${colors.reset}`);
    console.log(`缺少提示词的工具:   ${colors.yellow}${missingPromptTools.length}${colors.reset}`);
    console.log(`启用但缺少提示词:   ${colors.red}${enabledMissingPrompt.length}${colors.reset}`);
    console.log('');
    
    // 修复建议
    if (missingPromptTools.length > 0) {
      console.log(`${colors.cyan}${colors.bright}=== 修复建议 ===${colors.reset}`);
      console.log('1. 通过管理后台添加提示词:');
      console.log('   访问: /admin/ai-tools');
      console.log('   编辑对应工具，填写 "提示词模板" 字段\n');
      
      console.log('2. 通过数据库直接更新:');
      console.log('   MongoDB Shell:');
      missingPromptTools.slice(0, 3).forEach(tool => {
        console.log(`   db.ai_tools.updateOne(`);
        console.log(`     { identifier: "${tool.identifier}" },`);
        console.log(`     { $set: { prompt_template: "你的提示词模板" } }`);
        console.log(`   )\n`);
      });
      
      console.log('3. 使用种子数据脚本:');
      console.log('   node backend/seeders/seedToolPresets.js\n');
    }
    
    // 退出状态
    if (enabledMissingPrompt.length > 0) {
      console.log(`${colors.red}${colors.bright}检查失败: 存在启用但缺少提示词的工具${colors.reset}`);
      process.exit(1);
    } else if (missingPromptTools.length > 0) {
      console.log(`${colors.yellow}${colors.bright}检查通过（有警告）: 部分禁用的工具缺少提示词${colors.reset}`);
      process.exit(0);
    } else {
      console.log(`${colors.green}${colors.bright}检查通过: 所有工具都有提示词模板${colors.reset}`);
      process.exit(0);
    }
    
  } catch (error) {
    console.error(`${colors.red}${colors.bright}检查失败:${colors.reset}`, error);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
  }
}

// 运行检查
if (require.main === module) {
  checkPromptTemplates();
}

module.exports = checkPromptTemplates;

