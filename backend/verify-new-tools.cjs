const mongoose = require('mongoose');
const AiTool = require('./models/AiTool');

// MongoDB连接配置
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/naodongAI';

async function verifyNewTools() {
  console.log('🔍 验证新增的5个工具配置...\n');
  
  try {
    // 连接数据库
    await mongoose.connect(MONGODB_URI);
    console.log('✅ 数据库连接成功\n');

    // 5个新工具的identifier
    const newToolIdentifiers = [
      'comic-illustration',
      'fashion-design', 
      'portrait-enhance',
      'retro-art',
      'artist-style'
    ];

    console.log('📋 检查工具列表:\n');
    
    for (const identifier of newToolIdentifiers) {
      console.log(`\n🔧 工具: ${identifier}`);
      console.log('━'.repeat(50));
      
      const tool = await AiTool.findOne({ identifier });
      
      if (!tool) {
        console.log(`❌ 工具不存在！需要在数据库中添加此工具`);
        continue;
      }
      
      console.log(`✅ 工具存在`);
      console.log(`   名称: ${tool.name}`);
      console.log(`   描述: ${tool.description}`);
      console.log(`   积分消耗: ${tool.credit_cost}`);
      console.log(`   状态: ${tool.enabled ? '已启用' : '未启用'}`);
      console.log(`   维护模式: ${tool.maintenance_mode ? '是' : '否'}`);
      
      // 检查workflow配置
      const workflow = tool.config?.workflow || {};
      console.log(`\n   📝 Workflow配置:`);
      console.log(`      - main_label: ${workflow.main_label || '(未设置)'}`);
      console.log(`      - main_placeholder: ${workflow.main_placeholder || '(未设置)'}`);
      console.log(`      - no_main_image: ${workflow.no_main_image === true ? '是' : '否'}`);
      console.log(`      - requires_prompt: ${workflow.requires_prompt === true ? '是' : '否'}`);
      console.log(`      - require_reference: ${workflow.require_reference === true ? '是' : '否'}`);
      console.log(`      - helper_text: ${workflow.helper_text ? '已设置' : '(未设置)'}`);
      
      // 检查提示词模板
      if (tool.prompt_template) {
        console.log(`\n   📄 提示词模板: 已设置 (${tool.prompt_template.length} 字符)`);
      } else {
        console.log(`\n   ⚠️  提示词模板: 未设置`);
      }
      
      // 验证配置合理性
      console.log(`\n   🔍 配置验证:`);
      
      if (workflow.no_main_image === true) {
        if (workflow.requires_prompt !== true) {
          console.log(`      ⚠️  警告: no_main_image=true 但 requires_prompt!=true`);
        } else {
          console.log(`      ✅ 纯文本生成工具配置正确`);
        }
      } else {
        if (workflow.requires_prompt === true) {
          console.log(`      ✅ 图片+文本生成工具配置正确`);
        } else {
          console.log(`      ✅ 纯图片生成工具配置正确`);
        }
      }
    }
    
    console.log('\n' + '='.repeat(50));
    console.log('✅ 验证完成！');
    
  } catch (error) {
    console.error('❌ 验证失败:', error);
  } finally {
    await mongoose.connection.close();
    console.log('\n🔌 数据库连接已关闭');
  }
}

verifyNewTools();

