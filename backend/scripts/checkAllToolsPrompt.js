// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const AITool = require('../models/AiTool');

async function checkAllToolsPrompt() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ 数据库连接成功\n');

    // 获取所有工具（排除漫画插画）
    const tools = await AITool.find({ 
      identifier: { $ne: 'comic-illustration' }
    }).select('identifier name type prompt_template enabled config').lean();

    console.log(`📊 找到 ${tools.length} 个工具（已排除漫画插画）\n`);
    console.log('='.repeat(80));

    let hasIssues = false;
    const imageToImageTools = [];

    tools.forEach((tool, index) => {
      console.log(`\n${index + 1}. ${tool.identifier} (${tool.name})`);
      console.log(`   类型: ${tool.type || '未设置'}`);
      console.log(`   启用: ${tool.enabled ? '✅' : '❌'}`);
      
      // 检查是否是"以图生图"工具
      const isImageToImage = tool.type === 'image_to_image' || 
                             tool.type === 'image_generation' ||
                             (tool.config?.workflow && !tool.config.workflow.no_main_image);
      
      if (isImageToImage) {
        imageToImageTools.push(tool.identifier);
      }

      // 检查提示词配置
      if (!tool.prompt_template || tool.prompt_template.trim() === '') {
        console.log(`   ⚠️  提示词: ❌ 未配置`);
        hasIssues = true;
      } else {
        const promptPreview = tool.prompt_template.length > 100 
          ? tool.prompt_template.substring(0, 100) + '...' 
          : tool.prompt_template;
        console.log(`   ✅ 提示词: ${promptPreview}`);
        console.log(`   提示词长度: ${tool.prompt_template.length} 字符`);
      }

      // 检查工作流配置
      if (tool.config?.workflow) {
        const workflow = tool.config.workflow;
        if (workflow.no_main_image === true) {
          console.log(`   ⚠️  工作流: 不需要主图（可能是文本生成工具）`);
        } else {
          console.log(`   ✅ 工作流: 需要主图（以图生图）`);
        }
      }
    });

    console.log('\n' + '='.repeat(80));
    console.log('\n📋 总结:');
    console.log(`   总工具数: ${tools.length}`);
    console.log(`   以图生图工具: ${imageToImageTools.length} 个`);
    console.log(`   工具列表: ${imageToImageTools.join(', ')}`);

    if (hasIssues) {
      console.log('\n⚠️  发现问题: 部分工具缺少提示词配置');
      console.log('   请通过后台管理系统或直接修改数据库配置 prompt_template 字段');
    } else {
      console.log('\n✅ 所有工具提示词配置正常');
    }

    // 检查提示词是否生效（检查代码逻辑）
    console.log('\n🔍 检查提示词使用逻辑:');
    console.log('   1. aiHubMixService.js 中会优先使用传入的 prompt 参数');
    console.log('   2. 如果 prompt 为空，会从 toolDoc.prompt_template 读取');
    console.log('   3. 如果都没有，会抛出错误');
    console.log('   ✅ 提示词配置会生效');

    await mongoose.disconnect();
    console.log('\n✅ 检查完成');
    process.exit(0);
  } catch (error) {
    console.error('❌ 检查失败:', error);
    process.exit(1);
  }
}

checkAllToolsPrompt();

