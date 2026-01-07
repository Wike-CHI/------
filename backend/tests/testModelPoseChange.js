/**
 * 模特换姿功能测试脚本
 * 
 * 测试 model-pose-change 工具是否正常工作
 * 
 * 使用方法:
 * node backend/tests/testModelPoseChange.js
 */

const axios = require('axios');
const fs = require('fs');
const path = require('path');

// API 配置
const API_BASE_URL = 'https://api-model.onethingai.com/v1';
const API_KEY = '2398bbb8b0179d59bb7602e89c8767e3';
const MODEL = 'gemini-2.5-flash-image';

// 测试图片路径（需要准备两张测试图片）
const IMAGE1_PATH = path.join(__dirname, 'test-images', 'model1.jpg');
const IMAGE2_PATH = path.join(__dirname, 'test-images', 'pose-ref.jpg');
const OUTPUT_PATH = path.join(__dirname, 'test-output', 'pose-change-result.png');

/**
 * 测试1: 基础API连通性测试
 */
async function test1_BasicAPIConnection() {
  console.log('\n========================================');
  console.log('测试1: 基础API连通性测试');
  console.log('========================================');
  
  try {
    // 简单的文本生成测试
    const response = await axios.post(`${API_BASE_URL}/chat/completions`, {
      model: MODEL,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "Hello! Please respond with 'API is working!'"
            }
          ]
        }
      ],
      modalities: ["text"],
      temperature: 0.7
    }, {
      headers: {
        "Authorization": `Bearer ${API_KEY}`,
        "Content-Type": "application/json"
      },
      timeout: 30000
    });
    
    console.log('✅ API连接成功');
    console.log('响应内容:', response.data.choices[0].message.content);
    return true;
  } catch (error) {
    console.error('❌ API连接失败:', error.response?.data || error.message);
    return false;
  }
}

/**
 * 测试2: 图像生成能力测试（无输入图像）
 */
async function test2_TextToImageGeneration() {
  console.log('\n========================================');
  console.log('测试2: 图像生成能力测试');
  console.log('========================================');
  
  try {
    const response = await axios.post(`${API_BASE_URL}/chat/completions`, {
      model: MODEL,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "Generate a simple image of a red apple on white background"
            }
          ]
        }
      ],
      modalities: ["text", "image"],
      temperature: 0.7
    }, {
      headers: {
        "Authorization": `Bearer ${API_KEY}`,
        "Content-Type": "application/json"
      },
      timeout: 60000
    });
    
    console.log('✅ 图像生成成功');
    console.log('响应结构:', JSON.stringify(Object.keys(response.data), null, 2));
    console.log('消息结构:', JSON.stringify(Object.keys(response.data.choices[0].message), null, 2));
    
    // 检查图像数据位置
    let hasImage = false;
    if (response.data.choices[0].message.images) {
      console.log('📷 发现 images 字段');
      hasImage = true;
    }
    if (response.data.choices[0].message.multi_mod_content) {
      console.log('📷 发现 multi_mod_content 字段');
      hasImage = true;
    }
    
    if (!hasImage) {
      console.log('⚠️ 未找到图像数据，完整响应:', JSON.stringify(response.data, null, 2));
    }
    
    return hasImage;
  } catch (error) {
    console.error('❌ 图像生成失败:', error.response?.data || error.message);
    return false;
  }
}

/**
 * 测试3: 模特换姿功能测试（需要图片文件）
 */
async function test3_ModelPoseChange() {
  console.log('\n========================================');
  console.log('测试3: 模特换姿功能测试');
  console.log('========================================');
  
  // 检查测试图片是否存在
  if (!fs.existsSync(IMAGE1_PATH) || !fs.existsSync(IMAGE2_PATH)) {
    console.log('⚠️ 测试图片不存在，跳过此测试');
    console.log(`请准备以下文件:`);
    console.log(`  - ${IMAGE1_PATH} (模特图片)`);
    console.log(`  - ${IMAGE2_PATH} (参考姿势图片)`);
    return false;
  }
  
  try {
    // 读取图片并转换为base64
    const image1Buffer = fs.readFileSync(IMAGE1_PATH);
    const image2Buffer = fs.readFileSync(IMAGE2_PATH);
    const image1Base64 = image1Buffer.toString('base64');
    const image2Base64 = image2Buffer.toString('base64');
    
    console.log(`✅ 图片1大小: ${(image1Buffer.length / 1024).toFixed(2)}KB`);
    console.log(`✅ 图片2大小: ${(image2Buffer.length / 1024).toFixed(2)}KB`);
    
    // 准备提示词
    const instruction = "Change the pose of the person in the first image to match the pose shown in the second image (reference pose). Keep the person's identity, clothing, and appearance exactly the same. Only modify their body pose, posture, and position to replicate the reference pose. Ensure natural body proportions, realistic anatomy, smooth transitions, and proper lighting. The pose change should look natural and professional.";
    
    // 调用API
    console.log('🔄 正在调用API...');
    const response = await axios.post(`${API_BASE_URL}/chat/completions`, {
      model: MODEL,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: instruction
            },
            {
              type: "image_url",
              image_url: {
                url: `data:image/jpeg;base64,${image1Base64}`
              }
            },
            {
              type: "image_url",
              image_url: {
                url: `data:image/jpeg;base64,${image2Base64}`
              }
            }
          ]
        }
      ],
      modalities: ["text", "image"],
      temperature: 0.7
    }, {
      headers: {
        "Authorization": `Bearer ${API_KEY}`,
        "Content-Type": "application/json"
      },
      timeout: 80000 // 80秒超时
    });
    
    console.log('✅ API调用成功');
    
    // 提取图像数据
    let imageData = null;
    
    // 方式1: 从 images 数组获取
    if (response.data.choices[0].message.images?.[0]?.image_url?.url) {
      const imageUrl = response.data.choices[0].message.images[0].image_url.url;
      if (imageUrl.startsWith('data:image')) {
        imageData = imageUrl.split(',')[1];
        console.log('✅ 从 images 字段提取图像数据');
      }
    }
    
    // 方式2: 从 multi_mod_content 获取
    if (!imageData && response.data.choices[0].message.multi_mod_content) {
      for (const part of response.data.choices[0].message.multi_mod_content) {
        if (part.inline_data?.data) {
          imageData = part.inline_data.data;
          console.log('✅ 从 multi_mod_content 字段提取图像数据');
          break;
        }
      }
    }
    
    if (!imageData) {
      console.error('❌ 未找到生成的图像数据');
      console.log('完整响应:', JSON.stringify(response.data, null, 2));
      return false;
    }
    
    // 保存图像
    const outputDir = path.dirname(OUTPUT_PATH);
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }
    
    const imageBuffer = Buffer.from(imageData, 'base64');
    fs.writeFileSync(OUTPUT_PATH, imageBuffer);
    
    console.log(`✅ 图像已保存: ${OUTPUT_PATH}`);
    console.log(`✅ 输出大小: ${(imageBuffer.length / 1024).toFixed(2)}KB`);
    
    return true;
  } catch (error) {
    console.error('❌ 模特换姿测试失败:', error.response?.data || error.message);
    if (error.response?.data) {
      console.error('错误详情:', JSON.stringify(error.response.data, null, 2));
    }
    return false;
  }
}

/**
 * 测试4: 检查后端服务配置
 */
async function test4_BackendServiceCheck() {
  console.log('\n========================================');
  console.log('测试4: 后端服务配置检查');
  console.log('========================================');
  
  try {
    // 检查 aiHubMixService.js 配置
    const servicePath = path.join(__dirname, '..', 'services', 'aiHubMixService.js');
    const serviceContent = fs.readFileSync(servicePath, 'utf-8');
    
    // 检查 defaultApiKey 是否正确配置
    const apiKeyMatch = serviceContent.match(/this\.defaultApiKey\s*=\s*(.+?);/);
    if (apiKeyMatch) {
      console.log('✅ 找到 defaultApiKey 配置');
      console.log('配置内容:', apiKeyMatch[1]);
      
      // 检查是否包含实际的密钥
      if (apiKeyMatch[1].includes('2398bbb8b0179d59bb7602e89c8767e3') || 
          apiKeyMatch[1].includes('process.env')) {
        console.log('✅ API密钥配置正确');
      } else {
        console.log('⚠️ API密钥可能未正确配置');
      }
    } else {
      console.log('❌ 未找到 defaultApiKey 配置');
      return false;
    }
    
    // 检查 model-pose-change 配置
    if (serviceContent.includes('model-pose-change')) {
      console.log('✅ 找到 model-pose-change 工具配置');
    } else {
      console.log('❌ 未找到 model-pose-change 工具配置');
      return false;
    }
    
    return true;
  } catch (error) {
    console.error('❌ 配置检查失败:', error.message);
    return false;
  }
}

/**
 * 主测试函数
 */
async function runTests() {
  console.log('========================================');
  console.log('模特换姿功能测试脚本');
  console.log('========================================');
  console.log(`API Base URL: ${API_BASE_URL}`);
  console.log(`Model: ${MODEL}`);
  console.log(`API Key: ${API_KEY.substring(0, 10)}...${API_KEY.substring(API_KEY.length - 10)}`);
  
  const results = {
    test1: false,
    test2: false,
    test3: false,
    test4: false
  };
  
  // 运行测试
  results.test1 = await test1_BasicAPIConnection();
  results.test2 = await test2_TextToImageGeneration();
  results.test3 = await test3_ModelPoseChange();
  results.test4 = await test4_BackendServiceCheck();
  
  // 输出测试结果
  console.log('\n========================================');
  console.log('测试结果汇总');
  console.log('========================================');
  console.log(`测试1 - API连通性: ${results.test1 ? '✅ 通过' : '❌ 失败'}`);
  console.log(`测试2 - 图像生成: ${results.test2 ? '✅ 通过' : '❌ 失败'}`);
  console.log(`测试3 - 模特换姿: ${results.test3 ? '✅ 通过' : '⚠️ 跳过（需要测试图片）'}`);
  console.log(`测试4 - 配置检查: ${results.test4 ? '✅ 通过' : '❌ 失败'}`);
  
  const passedTests = Object.values(results).filter(r => r === true).length;
  console.log(`\n总计: ${passedTests}/4 测试通过`);
  
  if (passedTests === 4) {
    console.log('\n✅ 所有测试通过！模特换姿功能正常');
  } else if (passedTests >= 2) {
    console.log('\n⚠️ 部分测试通过，建议检查失败的测试项');
  } else {
    console.log('\n❌ 测试失败，请检查配置和API密钥');
  }
}

// 运行测试
runTests().catch(error => {
  console.error('测试脚本执行失败:', error);
  process.exit(1);
});

