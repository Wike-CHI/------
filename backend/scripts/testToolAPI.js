/**
 * 测试工具API返回的数据格式
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const AITool = require('../models/AiTool');

// 模拟 enrichToolData 函数
const { newTools } = require('../services/new-tools');

const toolDefaultConfig = {
  'white-background': {
    name: '白底图',
    description: '智能去除背景，生成纯白底商品图',
    credit_cost: 10,
    prompt_template: `严格按照此原图的｛类目｝进行视角转换，基于原图｛类目｝的**精确面料、纹理、图案和文字**生成其｛方向｝｛类型｝展示图，视角正向对准｛方向｝中心，纯白色无缝背景。输出画面必须满足：1. 内部空置无人 2. 无任何衣架或支撑物 3. **面料肌理、颜色和图案文字必须作为原图的连贯延伸** 4. **背景为纯白色** 5. **无任何原图中不存在的标签、商标或文字**。
(head:1.5), (human:1.5)`,
    negative_prompt: 'blurry, low quality, artifacts, distorted, people, human, mannequin, hanger, background color, shadows, text, logo, label'
  }
};

function getToolDefaults(identifier) {
  if (newTools && newTools[identifier]) {
    const tool = newTools[identifier];
    return {
      name: tool.name || toolDefaultConfig[identifier]?.name || '',
      description: tool.description || toolDefaultConfig[identifier]?.description || '',
      credit_cost: tool.credit_cost || toolDefaultConfig[identifier]?.credit_cost || 0,
      prompt_template: tool.prompt_template || toolDefaultConfig[identifier]?.prompt_template || '',
      negative_prompt: tool.negative_prompt || toolDefaultConfig[identifier]?.negative_prompt || ''
    };
  }
  return toolDefaultConfig[identifier] || {
    name: '',
    description: '',
    credit_cost: 0,
    prompt_template: '',
    negative_prompt: ''
  };
}

function enrichToolData(tool) {
  if (!tool) return tool;
  
  const toolObj = tool.toObject ? tool.toObject() : tool;
  const identifier = toolObj.identifier;
  const defaults = getToolDefaults(identifier);
  
  const getValue = (value, defaultValue) => {
    if (value === null || value === undefined || value === '') {
      return defaultValue;
    }
    return value;
  };
  
  const enriched = {
    ...toolObj,
    name: getValue(toolObj.name, defaults.name),
    description: getValue(toolObj.description, defaults.description),
    credit_cost: getValue(toolObj.credit_cost, defaults.credit_cost),
    prompt_template: getValue(toolObj.prompt_template, defaults.prompt_template),
    negative_prompt: getValue(toolObj.negative_prompt, defaults.negative_prompt),
    creditCost: getValue(toolObj.credit_cost, defaults.credit_cost),
    promptTemplate: getValue(toolObj.prompt_template, defaults.prompt_template),
    negativePrompt: getValue(toolObj.negative_prompt, defaults.negative_prompt)
  };
  
  return enriched;
}

async function testToolAPI() {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/naodongai');
    console.log('✅ MongoDB 连接成功\n');

    // 获取所有工具
    const tools = await AITool.find({}).limit(3);
    
    console.log('📋 测试工具数据填充:\n');
    
    for (const tool of tools) {
      console.log(`工具: ${tool.name} (${tool.identifier})`);
      console.log('原始数据:');
      console.log(`  name: "${tool.name}"`);
      console.log(`  description: "${tool.description}"`);
      console.log(`  credit_cost: ${tool.credit_cost}`);
      console.log(`  prompt_template: "${tool.prompt_template ? tool.prompt_template.substring(0, 50) + '...' : '空'}"`);
      console.log(`  negative_prompt: "${tool.negative_prompt || '空'}"`);
      
      const enriched = enrichToolData(tool);
      console.log('\n填充后数据:');
      console.log(`  name: "${enriched.name}"`);
      console.log(`  description: "${enriched.description}"`);
      console.log(`  credit_cost: ${enriched.credit_cost}`);
      console.log(`  creditCost: ${enriched.creditCost}`);
      console.log(`  prompt_template: "${enriched.prompt_template ? enriched.prompt_template.substring(0, 50) + '...' : '空'}"`);
      console.log(`  promptTemplate: "${enriched.promptTemplate ? enriched.promptTemplate.substring(0, 50) + '...' : '空'}"`);
      console.log(`  negative_prompt: "${enriched.negative_prompt || '空'}"`);
      console.log(`  negativePrompt: "${enriched.negativePrompt || '空'}"`);
      console.log('\n' + '='.repeat(60) + '\n');
    }

  } catch (error) {
    console.error('❌ 测试失败:', error);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    console.log('✅ 数据库连接已关闭');
  }
}

testToolAPI();

