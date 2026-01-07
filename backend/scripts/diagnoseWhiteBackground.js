/**
 * 诊断白底图生成400错误
 * 
 * 功能：详细分析400错误的原因
 * 
 * 执行方式：node backend/scripts/diagnoseWhiteBackground.js
 * 
 * 审查人：叶维哲
 */

const mongoose = require('mongoose');
const path = require('path');
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });

const AITool = require('../models/AiTool');

async function main() {
  console.log('\n🔍 诊断白底图生成400错误\n');
  console.log('='.repeat(60));
  
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ MongoDB 连接成功\n');
    
    // 1. 检查工具配置
    console.log('📋 步骤1：检查白底图工具配置');
    console.log('-'.repeat(60));
    
    const tool = await AITool.findOne({ identifier: 'white-background' });
    
    if (!tool) {
      console.log('❌ 工具不存在');
      process.exit(1);
    }
    
    console.log(`✅ 工具名称: ${tool.name}`);
    console.log(`   工具ID: ${tool._id}`);
    console.log(`   积分消耗: ${tool.credit_cost}`);
    console.log(`   是否启用: ${tool.enabled}`);
    
    // 2. 检查instruction
    console.log('\n📝 步骤2：检查AI指令');
    console.log('-'.repeat(60));
    
    const instruction = tool.config?.instruction;
    if (!instruction) {
      console.log('❌ 缺少 instruction 字段');
      console.log('   可能原因：配置未同步到数据库');
      console.log('   解决方案：运行 node backend/scripts/syncAIToolsConfig.js');
      process.exit(1);
    }
    
    console.log('✅ instruction 存在');
    console.log(`   长度: ${instruction.length} 字符`);
    console.log(`   内容前100字:\n   ${instruction.substring(0, 100)}...`);
    
    // 检查 {prompt} 占位符
    if (instruction.includes('{prompt}')) {
      console.log('✅ 包含 {prompt} 占位符');
    } else {
      console.log('⚠️  不包含 {prompt} 占位符（白底图工具可能不需要）');
    }
    
    // 3. 检查workflow配置
    console.log('\n🔧 步骤3：检查工作流配置');
    console.log('-'.repeat(60));
    
    const workflow = tool.config?.workflow;
    if (!workflow) {
      console.log('❌ 缺少 workflow 配置');
      process.exit(1);
    }
    
    console.log('✅ workflow 配置存在');
    console.log(`   no_main_image: ${workflow.no_main_image}`);
    console.log(`   require_reference: ${workflow.require_reference}`);
    console.log(`   max_images: ${workflow.max_images}`);
    console.log(`   requires_prompt: ${workflow.requires_prompt}`);
    
    // 验证配置合理性
    if (workflow.no_main_image === false && workflow.max_images === 1) {
      console.log('✅ 配置合理：单图输入模式');
    } else {
      console.log('⚠️  配置可能不合理');
    }
    
    // 4. 检查API密钥字段
    console.log('\n🔑 步骤4：检查API密钥字段');
    console.log('-'.repeat(60));
    
    if (tool.api_key_id) {
      console.log(`✅ 工具关联了API密钥: ${tool.api_key_id}`);
      
      // 尝试populate
      const toolWithKey = await AITool.findOne({ identifier: 'white-background' })
        .populate('api_key_id');
      
      if (toolWithKey.api_key_id) {
        console.log(`   密钥名称: ${toolWithKey.api_key_id.name}`);
        console.log(`   服务类型: ${toolWithKey.api_key_id.service}`);
        console.log(`   是否激活: ${toolWithKey.api_key_id.is_active}`);
        
        // 尝试解密
        try {
          const decryptedKey = toolWithKey.api_key_id.getDecryptedKey();
          console.log(`✅ 密钥成功解密，前8位: ${decryptedKey.substring(0, 8)}...`);
        } catch (error) {
          console.log(`❌ 密钥解密失败: ${error.message}`);
          console.log('   可能原因：密钥未正确加密或加密密钥不匹配');
        }
      }
    } else {
      console.log('⚠️  工具未关联专用API密钥，将使用默认密钥');
      console.log('   默认密钥在代码中：aiHubMixService.js 第17行');
    }
    
    // 5. 模拟消息构建
    console.log('\n💬 步骤5：模拟消息构建');
    console.log('-'.repeat(60));
    
    const mockPrompt = ''; // 白底图通常不需要提示词
    const finalInstruction = instruction.replace('{prompt}', mockPrompt);
    
    console.log('模拟消息结构：');
    const mockMessage = [
      {
        type: 'text',
        text: finalInstruction
      },
      {
        type: 'image_url',
        image_url: {
          url: 'data:image/png;base64,iVBORw0...' // 示例
        }
      }
    ];
    
    console.log(JSON.stringify(mockMessage, null, 2));
    
    // 6. 总结
    console.log('\n📊 诊断总结');
    console.log('='.repeat(60));
    
    const issues = [];
    const warnings = [];
    
    if (!instruction) {
      issues.push('缺少 instruction 字段');
    }
    
    if (!workflow) {
      issues.push('缺少 workflow 配置');
    }
    
    if (!tool.api_key_id) {
      warnings.push('工具未关联专用API密钥');
    }
    
    if (issues.length > 0) {
      console.log('\n❌ 发现问题：');
      issues.forEach((issue, i) => {
        console.log(`   ${i + 1}. ${issue}`);
      });
    } else {
      console.log('\n✅ 工具配置看起来正常');
    }
    
    if (warnings.length > 0) {
      console.log('\n⚠️  警告：');
      warnings.forEach((warning, i) => {
        console.log(`   ${i + 1}. ${warning}`);
      });
    }
    
    console.log('\n💡 400错误可能原因：');
    console.log('   1. API密钥无效或过期（请联系API服务商确认）');
    console.log('   2. 图片格式不符合要求（检查图片压缩逻辑）');
    console.log('   3. instruction 格式不正确（检查占位符替换）');
    console.log('   4. API服务限制（配额、频率限制等）');
    
    console.log('\n🔧 建议的解决步骤：');
    console.log('   1. 确认API密钥有效性');
    console.log('   2. 查看后端详细日志：pm2 logs naodong-backend');
    console.log('   3. 测试API密钥：使用postman或curl直接调用AI服务');
    console.log('   4. 联系API服务商确认配额和限制');
    
    console.log('\n' + '='.repeat(60));
    
  } catch (error) {
    console.error('❌ 诊断过程出错:', error);
  } finally {
    await mongoose.disconnect();
    console.log('已断开数据库连接');
  }
}

main();

