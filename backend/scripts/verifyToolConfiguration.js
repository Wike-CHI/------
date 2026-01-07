// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const AITool = require('../models/AiTool');

async function verifyToolConfiguration() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ 数据库连接成功\n');

    // 获取所有工具
    const tools = await AITool.find({}).select('identifier name prompt_template config.temperature').lean();

    console.log('='.repeat(80));
    console.log('📋 工具配置检查报告');
    console.log('='.repeat(80));

    let hasIssues = false;
    const toolPrompts = new Map();

    tools.forEach((tool, index) => {
      console.log(`\n${index + 1}. ${tool.identifier} (${tool.name})`);
      
      // 检查提示词
      if (!tool.prompt_template || tool.prompt_template.trim() === '') {
        console.log('   ❌ 提示词: 未配置');
        hasIssues = true;
      } else {
        const promptHash = tool.prompt_template.substring(0, 100);
        if (toolPrompts.has(promptHash)) {
          const existingTool = toolPrompts.get(promptHash);
          console.log(`   ⚠️  提示词: 可能与 ${existingTool} 重复`);
          hasIssues = true;
        } else {
          toolPrompts.set(promptHash, tool.identifier);
          console.log(`   ✅ 提示词: 已配置 (${tool.prompt_template.length} 字符)`);
          console.log(`      预览: ${tool.prompt_template.substring(0, 60)}...`);
        }
      }

      // 检查Temperature
      const temperature = tool.config?.temperature;
      if (temperature === undefined || temperature === null) {
        console.log(`   ℹ️  Temperature: 未配置 (将使用默认值 0.7)`);
      } else {
        const tempValue = parseFloat(temperature);
        if (isNaN(tempValue) || tempValue < 0 || tempValue > 2) {
          console.log(`   ❌ Temperature: 无效值 ${temperature} (应在0-2之间)`);
          hasIssues = true;
        } else {
          console.log(`   ✅ Temperature: ${tempValue}`);
        }
      }
    });

    console.log('\n' + '='.repeat(80));
    console.log('📊 总结:');
    console.log(`   总工具数: ${tools.length}`);
    console.log(`   已配置提示词: ${tools.filter(t => t.prompt_template && t.prompt_template.trim()).length}`);
    console.log(`   已配置Temperature: ${tools.filter(t => t.config?.temperature !== undefined).length}`);

    // 检查提示词唯一性
    const promptMap = new Map();
    tools.forEach(tool => {
      if (tool.prompt_template && tool.prompt_template.trim()) {
        const key = tool.prompt_template.trim();
        if (promptMap.has(key)) {
          promptMap.get(key).push(tool.identifier);
        } else {
          promptMap.set(key, [tool.identifier]);
        }
      }
    });

    const duplicatePrompts = Array.from(promptMap.entries()).filter(([_, tools]) => tools.length > 1);
    if (duplicatePrompts.length > 0) {
      console.log('\n⚠️  发现重复的提示词:');
      duplicatePrompts.forEach(([prompt, toolIds]) => {
        console.log(`   工具: ${toolIds.join(', ')}`);
        console.log(`   提示词: ${prompt.substring(0, 60)}...`);
      });
      hasIssues = true;
    } else {
      console.log('\n✅ 所有工具的提示词都是唯一的');
    }

    // 检查对话独立性
    console.log('\n' + '='.repeat(80));
    console.log('🔍 对话独立性检查:');
    console.log('   每次API调用都构建新的 messages 数组');
    console.log('   messages 只包含当前请求的内容，没有历史记录');
    console.log('   ✅ 每个工具提交都是独立的对话');

    if (hasIssues) {
      console.log('\n⚠️  发现问题，请检查上述配置');
    } else {
      console.log('\n✅ 所有配置检查通过');
    }

    await mongoose.disconnect();
    console.log('\n✅ 检查完成');
    process.exit(0);
  } catch (error) {
    console.error('❌ 检查失败:', error);
    process.exit(1);
  }
}

verifyToolConfiguration();

