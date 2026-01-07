/**
 * 完整的AI工具测试脚本
 * 测试所有12个AI工具是否能正常工作
 * 
 * 使用前请确保：
 * 1. 设置有效的 AIHUBMIX_API_KEY 环境变量
 * 2. 准备测试图片在 backend/tests/test-images/ 目录
 * 
 * 运行方式:
 * AIHUBMIX_API_KEY=your-key node backend/tests/test-all-tools.js
 */

const path = require('path');
const fs = require('fs');

// 检查环境变量
if (!process.env.AIHUBMIX_API_KEY) {
  console.error('❌ 错误: 未设置 AIHUBMIX_API_KEY 环境变量');
  console.log('\n使用方式:');
  console.log('AIHUBMIX_API_KEY=your-key node backend/tests/test-all-tools.js');
  process.exit(1);
}

console.log('========================================');
console.log('AI工具完整测试');
console.log('========================================');
console.log(`API Key: ${process.env.AIHUBMIX_API_KEY.substring(0, 10)}...`);
console.log(`Base URL: ${process.env.AIHUBMIX_BASE_URL || 'https://aihubmix.com/v1'}`);
console.log('');

// 加载服务
const aiHubMixService = require('../services/aiHubMixService');

// 测试工具列表
const toolsToTest = [
  {
    key: 'ai-model',
    name: 'AI模特生成',
    needImages: 2,
    prompt: 'professional fashion model'
  },
  {
    key: 'try-on-clothes',
    name: '同版型试衣',
    needImages: 2,
    prompt: ''
  },
  {
    key: 'glasses-tryon',
    name: '配件试戴',
    needImages: 2,
    prompt: ''
  },
  {
    key: 'shoe-tryon',
    name: '鞋靴试穿',
    needImages: 2,
    prompt: ''
  },
  {
    key: 'scene-change',
    name: '场景更换',
    needImages: 1,
    prompt: 'modern office background'
  },
  {
    key: 'color-change',
    name: '商品换色',
    needImages: 1,
    prompt: 'red color'
  },
  {
    key: 'white-bg',
    name: '白底图生成',
    needImages: 1,
    prompt: ''
  },
  {
    key: 'white-background',
    name: '白底图生成(增强)',
    needImages: 1,
    prompt: ''
  },
  {
    key: 'model-pose-change',
    name: '模特换姿',
    needImages: 2,
    prompt: ''
  },
  {
    key: 'model-tryon',
    name: '模特试衣',
    needImages: 2,
    prompt: ''
  },
  {
    key: 'fashion-design',
    name: '服装设计',
    needImages: 1,
    prompt: 'modern casual wear design'
  },
  {
    key: 'comic-illustration',
    name: '漫画插画',
    needImages: 0,
    prompt: 'a superhero in action pose'
  }
];

// 读取测试图片
function loadTestImage(imageName) {
  const imagePath = path.join(__dirname, 'test-images', imageName);
  if (!fs.existsSync(imagePath)) {
    return null;
  }
  const buffer = fs.readFileSync(imagePath);
  return {
    mime_type: 'image/jpeg',
    data: buffer.toString('base64')
  };
}

// 测试单个工具
async function testTool(tool) {
  console.log(`\n测试: ${tool.name} (${tool.key})`);
  console.log('----------------------------------------');
  
  try {
    // 准备测试图片
    const images = [];
    if (tool.needImages > 0) {
      for (let i = 1; i <= tool.needImages; i++) {
        const image = loadTestImage(`test${i}.jpg`);
        if (!image) {
          console.log(`⚠️ 跳过: 缺少测试图片 test${i}.jpg`);
          return { status: 'skipped', reason: 'missing_images' };
        }
        images.push(image);
      }
    }
    
    console.log(`✅ 图片准备完成: ${images.length} 张`);
    console.log('🔄 正在调用API...');
    
    const startTime = Date.now();
    
    // 调用服务（注意：这需要数据库连接和用户ID）
    // 这里只测试API调用部分
    const client = aiHubMixService.getClient(process.env.AIHUBMIX_API_KEY);
    
    // 构建content
    const content = [];
    
    // 添加文本指令
    const instruction = aiHubMixService.toolConfigs[tool.key].instruction;
    content.push({
      type: "text",
      text: instruction.replace('{prompt}', tool.prompt)
    });
    
    // 添加图片
    for (const image of images) {
      content.push({
        type: "image_url",
        image_url: {
          url: `data:${image.mime_type};base64,${image.data}`
        }
      });
    }
    
    const response = await client.chat.completions.create({
      model: aiHubMixService.model,
      messages: [
        {
          role: "user",
          content: content
        }
      ],
      modalities: ["text", "image"],
      temperature: 0.7
    });
    
    const duration = Date.now() - startTime;
    
    // 检查响应
    if (response.choices && response.choices[0] && response.choices[0].message) {
      console.log(`✅ API调用成功！耗时: ${duration}ms`);
      
      // 检查是否有图片数据
      let hasImage = false;
      const message = response.choices[0].message;
      
      if (message.multi_mod_content || message.images || 
          (message.content && typeof message.content === 'string' && message.content.startsWith('data:image'))) {
        hasImage = true;
        console.log('✅ 响应包含图片数据');
      }
      
      return {
        status: 'success',
        duration: duration,
        hasImage: hasImage
      };
    } else {
      console.log('❌ 响应格式异常');
      return { status: 'failed', reason: 'invalid_response' };
    }
  } catch (error) {
    console.log(`❌ 测试失败: ${error.message}`);
    return { status: 'failed', reason: error.message };
  }
}

// 运行所有测试
async function runAllTests() {
  console.log('开始测试所有工具...\n');
  
  const results = {};
  
  for (const tool of toolsToTest) {
    results[tool.key] = await testTool(tool);
    // 等待1秒再测试下一个（避免请求过快）
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  
  // 输出测试结果汇总
  console.log('\n========================================');
  console.log('测试结果汇总');
  console.log('========================================');
  
  let successCount = 0;
  let failedCount = 0;
  let skippedCount = 0;
  
  for (const tool of toolsToTest) {
    const result = results[tool.key];
    let statusIcon = '';
    let statusText = '';
    
    if (result.status === 'success') {
      statusIcon = '✅';
      statusText = `成功 (${result.duration}ms)`;
      successCount++;
    } else if (result.status === 'skipped') {
      statusIcon = '⚠️';
      statusText = `跳过 (${result.reason})`;
      skippedCount++;
    } else {
      statusIcon = '❌';
      statusText = `失败 (${result.reason})`;
      failedCount++;
    }
    
    console.log(`${statusIcon} ${tool.name}: ${statusText}`);
  }
  
  console.log('\n----------------------------------------');
  console.log(`总计: ${toolsToTest.length} 个工具`);
  console.log(`✅ 成功: ${successCount}`);
  console.log(`❌ 失败: ${failedCount}`);
  console.log(`⚠️ 跳过: ${skippedCount}`);
  
  if (successCount === toolsToTest.length - skippedCount) {
    console.log('\n✅ 所有可测试工具均通过！');
    process.exit(0);
  } else if (failedCount > 0) {
    console.log('\n❌ 部分工具测试失败，请检查错误信息');
    process.exit(1);
  } else {
    console.log('\n⚠️ 所有工具都被跳过，请准备测试图片');
    process.exit(0);
  }
}

// 运行测试
runAllTests().catch(error => {
  console.error('测试执行出错:', error);
  process.exit(1);
});

