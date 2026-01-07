/**
 * 测试实际的API调用
 * 验证 OpenAI SDK 能否成功调用API生成图片
 */

// 设置环境变量
// 使用测试文件中成功的API密钥和baseURL
process.env.AIHUBMIX_API_KEY = process.env.AIHUBMIX_API_KEY || 'sk-0EbSrOEdrPEXmT9g7a5123Ca99E345528d94D2Fd057dAaC3';
process.env.AIHUBMIX_BASE_URL = process.env.AIHUBMIX_BASE_URL || 'https://aihubmix.com/v1';

const OpenAI = require('openai');
const fs = require('fs');
const path = require('path');

console.log('========================================');
console.log('测试实际的API调用（使用OpenAI SDK）');
console.log('========================================');
console.log(`API Key: ${process.env.AIHUBMIX_API_KEY.substring(0, 10)}...`);
console.log(`Base URL: ${process.env.AIHUBMIX_BASE_URL}`);
console.log('');

async function testSimpleGeneration() {
  console.log('测试: 简单文本生成图片');
  console.log('----------------------------------------');
  
  try {
    // 创建 OpenAI 客户端
    const client = new OpenAI({
      apiKey: process.env.AIHUBMIX_API_KEY,
      baseURL: process.env.AIHUBMIX_BASE_URL,
      timeout: 80000
    });
    
    console.log('✅ OpenAI 客户端创建成功');
    console.log('🔄 正在调用API生成图片...');
    console.log('   提示词: "a cute dog"');
    
    const startTime = Date.now();
    
    const response = await client.chat.completions.create({
      model: "gemini-2.5-flash-image",
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "a cute dog"
            }
          ]
        }
      ],
      modalities: ["text", "image"],
      temperature: 0.7
    });
    
    const duration = Date.now() - startTime;
    console.log(`✅ API调用成功！耗时: ${duration}ms`);
    
    // 检查响应结构
    if (response.choices && response.choices[0] && response.choices[0].message) {
      console.log('✅ 响应结构正确');
      
      // 尝试提取图片数据
      let imageData = null;
      const message = response.choices[0].message;
      
      // 方法1: 从 multi_mod_content 获取
      if (message.multi_mod_content) {
        for (const part of message.multi_mod_content) {
          if (part.inline_data && part.inline_data.data) {
            imageData = part.inline_data.data;
            console.log('✅ 从 multi_mod_content 提取到图片数据');
            break;
          }
        }
      }
      
      // 方法2: 从 content 获取
      if (!imageData && message.content) {
        if (typeof message.content === 'string' && message.content.startsWith('data:image')) {
          const parts = message.content.split(',');
          if (parts.length === 2) {
            imageData = parts[1];
            console.log('✅ 从 content 提取到图片数据');
          }
        }
      }
      
      // 方法3: 从 images 数组获取
      if (!imageData && message.images && message.images[0]) {
        if (message.images[0].image_url && message.images[0].image_url.url) {
          const url = message.images[0].image_url.url;
          if (url.startsWith('data:image')) {
            const parts = url.split(',');
            if (parts.length === 2) {
              imageData = parts[1];
              console.log('✅ 从 images 数组提取到图片数据');
            }
          }
        }
      }
      
      if (imageData) {
        console.log(`✅ 图片数据大小: ${(imageData.length / 1024).toFixed(2)} KB`);
        
        // 保存图片
        const outputDir = path.join(__dirname, 'test-output');
        if (!fs.existsSync(outputDir)) {
          fs.mkdirSync(outputDir, { recursive: true });
        }
        
        const outputPath = path.join(outputDir, `test-api-call-${Date.now()}.png`);
        fs.writeFileSync(outputPath, Buffer.from(imageData, 'base64'));
        console.log(`✅ 图片已保存: ${outputPath}`);
        
        return true;
      } else {
        console.error('❌ 未能从响应中提取图片数据');
        console.log('响应结构:', JSON.stringify(response, null, 2));
        return false;
      }
    } else {
      console.error('❌ 响应结构不符合预期');
      console.log('响应:', JSON.stringify(response, null, 2));
      return false;
    }
  } catch (error) {
    console.error('❌ API调用失败:', error.message);
    if (error.response) {
      console.error('错误响应:', JSON.stringify(error.response.data, null, 2));
    }
    if (error.code) {
      console.error('错误代码:', error.code);
    }
    return false;
  }
}

async function main() {
  console.log('开始测试...\n');
  
  const success = await testSimpleGeneration();
  
  console.log('\n========================================');
  console.log('测试结果');
  console.log('========================================');
  
  if (success) {
    console.log('✅ API调用测试通过！');
    console.log('✅ OpenAI SDK 集成成功！');
    console.log('✅ 可以正常生成图片！');
    process.exit(0);
  } else {
    console.log('❌ API调用测试失败');
    console.log('请检查：');
    console.log('1. API密钥是否正确');
    console.log('2. Base URL是否正确');
    console.log('3. 网络连接是否正常');
    console.log('4. API服务是否可用');
    process.exit(1);
  }
}

// 运行测试
main().catch(error => {
  console.error('测试执行出错:', error);
  process.exit(1);
});

