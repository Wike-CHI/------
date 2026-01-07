/**
 * 测试管理后台工具配置API
 * 
 * 验证管理后台能否正常从数据库读取工具配置
 * 
 * 执行方式：node backend/scripts/testAdminToolsAPI.js
 */

const mongoose = require('mongoose');
const path = require('path');
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });

const AITool = require('../models/AiTool');

async function testAdminToolsAPI() {
  try {
    console.log('🔍 测试管理后台API数据源');
    console.log('=' .repeat(60));
    
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ 数据库连接成功\n');
    
    // 模拟管理后台的查询（aiToolController.getAITools）
    const tools = await AITool.find({})
      .select('identifier name description type category credit_cost enabled usage_count config')
      .sort({ created_at: -1 });
    
    console.log(`📊 查询结果：共 ${tools.length} 个工具\n`);
    
    // 验证每个工具的配置完整性
    const requiredFields = ['identifier', 'name', 'description', 'credit_cost', 'enabled'];
    const configFields = ['instruction', 'workflow'];
    
    let passCount = 0;
    let failCount = 0;
    
    tools.forEach((tool, index) => {
      const issues = [];
      
      // 检查必需字段
      requiredFields.forEach(field => {
        if (!tool[field] && tool[field] !== 0 && tool[field] !== false) {
          issues.push(`缺少 ${field}`);
        }
      });
      
      // 检查配置字段
      if (!tool.config) {
        issues.push('缺少 config');
      } else {
        if (!tool.config.instruction) {
          issues.push('缺少 config.instruction');
        }
        if (!tool.config.workflow) {
          issues.push('缺少 config.workflow');
        }
      }
      
      // 输出结果
      const status = issues.length === 0 ? '✅' : '❌';
      if (issues.length === 0) {
        passCount++;
      } else {
        failCount++;
      }
      
      console.log(`${status} ${index + 1}. ${tool.name} (${tool.identifier})`);
      console.log(`   积分: ${tool.credit_cost}, 状态: ${tool.enabled ? '启用' : '禁用'}, 使用: ${tool.usage_count || 0}次`);
      
      if (tool.config?.workflow) {
        const wf = tool.config.workflow;
        console.log(`   workflow: ${JSON.stringify({
          noMainImage: wf.no_main_image || false,
          requireReference: wf.require_reference || false,
          maxImages: wf.max_images || 2,
          requiresPrompt: wf.requires_prompt || false
        })}`);
      }
      
      if (issues.length > 0) {
        console.log(`   ⚠️  问题: ${issues.join(', ')}`);
      }
      console.log('');
    });
    
    console.log('=' .repeat(60));
    console.log(`\n📈 统计结果:`);
    console.log(`   ✅ 配置完整: ${passCount} 个工具`);
    console.log(`   ❌ 配置不完整: ${failCount} 个工具`);
    
    if (failCount === 0) {
      console.log(`\n🎉 所有工具配置完整！管理后台可以正常从数据库读取工具配置！`);
    } else {
      console.log(`\n⚠️  发现 ${failCount} 个工具配置不完整，需要修复。`);
    }
    
    await mongoose.connection.close();
    
  } catch (error) {
    console.error('❌ 测试失败:', error);
    process.exit(1);
  }
}

testAdminToolsAPI();

