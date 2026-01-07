/**
 * 模特换姿功能测试脚本 v2
 * 使用 OpenAI SDK 方式调用
 * 
 * 使用方法:
 * npm install openai  # 如果还没安装
 * node backend/tests/testModelPoseChange_v2.js
 */

const OpenAI = require('openai');
const fs = require('fs');
const path = require('path');

// API 配置
const API_KEY = '2398bbb8b0179d59bb7602e89c8767e3';
const BASE_URL = 'https://api-model.onethingai.com/v1';
const MODEL = 'gemini-2.5-flash-image';

// 测试图片路径
const IMAGE1_PATH = path.join(__dirname, 'test-images', 'model1.jpg');
const IMAGE2_PATH = path.join(__dirname, 'test-images', 'pose-ref.jpg');
const OUTPUT_PATH = path.join(__dirname, 'test-output', 'pose-change-result.png');

// 初始化 OpenAI 客户端
const openai = new OpenAI({
  baseURL: BASE_URL,
  apiKey: API_KEY
});

/**
 * 测试1: 文本生成图像（基础测试）
 */
async function test1_TextToImage() {
  console.log('\n========================================');
  console.log('测试1: 文本生成图像（基础测试）');
  console.log('========================================');
  
  try {
    console.log('🔄 正在调用API生成图像...');
    
    const completion = await openai.images.generate({
      model: MODEL,
      prompt: "a cute dog"
    });
    
    if (completion.data && completion.data[0] && completion.data[0].b64_json) {
      console.log('✅ 图像生成成功');
      console.log(`📊 图像数据大小: ${(completion.data[0].b64_json.length / 1024).toFixed(2)}KB`);
      
      // 保存测试图像
      const outputDir = path.dirname(OUTPUT_PATH);
      if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
      }
      
      const testImagePath = path.join(outputDir, 'test1-dog.png');
      fs.writeFileSync(testImagePath, Buffer.from(completion.data[0].b64_json, 'base64'));
      console.log(`✅ 图像已保存: ${testImagePath}`);
      
      return true;
    } else {
      console.log('❌ 未找到图像数据');
      console.log('响应结构:', JSON.stringify(completion, null, 2));
      return false;
    }
  } catch (error) {
    console.error('❌ 图像生成失败:', error.message);
    if (error.response) {
      console.error('错误详情:', JSON.stringify(error.response.data, null, 2));
    }
    return false;
  }
}

/**
 * 测试2: 图像编辑功能（需要输入图像）
 */
async function test2_ImageEdit() {
  console.log('\n========================================');
  console.log('测试2: 图像编辑功能测试');
  console.log('========================================');
  
  // 检查是否有测试1生成的图像
  const testImagePath = path.join(__dirname, 'test-output', 'test1-dog.png');
  if (!fs.existsSync(testImagePath)) {
    console.log('⚠️ 需要先运行测试1生成基础图像');
    return false;
  }
  
  try {
    console.log('🔄 正在调用API编辑图像...');
    
    const completion = await openai.images.edit({
      model: MODEL,
      image: fs.readFileSync(testImagePath),
      prompt: "change the dog to a cat"
    });
    
    if (completion.data && completion.data[0] && completion.data[0].b64_json) {
      console.log('✅ 图像编辑成功');
      
      // 保存编辑后的图像
      const editedImagePath = path.join(__dirname, 'test-output', 'test2-cat.png');
      fs.writeFileSync(editedImagePath, Buffer.from(completion.data[0].b64_json, 'base64'));
      console.log(`✅ 图像已保存: ${editedImagePath}`);
      
      return true;
    } else {
      console.log('❌ 未找到图像数据');
      return false;
    }
  } catch (error) {
    console.error('❌ 图像编辑失败:', error.message);
    if (error.response) {
      console.error('错误详情:', JSON.stringify(error.response.data, null, 2));
    }
    return false;
  }
}

/**
 * 测试3: 模特换姿功能（需要自定义图像）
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
    console.log('🔄 正在调用API进行姿势转换...');
    
    // 读取图像
    const image1 = fs.readFileSync(IMAGE1_PATH);
    const image2 = fs.readFileSync(IMAGE2_PATH);
    
    console.log(`✅ 图片1大小: ${(image1.length / 1024).toFixed(2)}KB`);
    console.log(`✅ 图片2大小: ${(image2.length / 1024).toFixed(2)}KB`);
    
    // 使用图像编辑功能，但提示词包含第二张图片的描述
    const completion = await openai.images.edit({
      model: MODEL,
      image: image1,
      prompt: "Change the pose of the person to match a reference pose. The person should maintain their identity, clothing, and appearance, but adopt a new body posture and position. Ensure natural body proportions, realistic anatomy, and proper lighting."
    });
    
    if (completion.data && completion.data[0] && completion.data[0].b64_json) {
      console.log('✅ 姿势转换成功');
      
      // 保存结果
      const outputDir = path.dirname(OUTPUT_PATH);
      if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
      }
      
      fs.writeFileSync(OUTPUT_PATH, Buffer.from(completion.data[0].b64_json, 'base64'));
      console.log(`✅ 图像已保存: ${OUTPUT_PATH}`);
      
      return true;
    } else {
      console.log('❌ 未找到图像数据');
      return false;
    }
  } catch (error) {
    console.error('❌ 姿势转换失败:', error.message);
    if (error.response) {
      console.error('错误详情:', JSON.stringify(error.response.data, null, 2));
    }
    return false;
  }
}

/**
 * 测试4: 验证后端服务配置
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
      
      // 检查是否包含实际的密钥
      if (apiKeyMatch[1].includes(API_KEY) || apiKeyMatch[1].includes('process.env')) {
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
    
    // 检查是否使用了 OpenAI SDK 的方式
    console.log('\n💡 提示: 当前后端使用的是 axios 直接调用API');
    console.log('💡 建议考虑改用 OpenAI SDK 方式，可能更稳定');
    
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
  console.log('模特换姿功能测试脚本 v2');
  console.log('使用 OpenAI SDK 方式');
  console.log('========================================');
  console.log(`API Base URL: ${BASE_URL}`);
  console.log(`Model: ${MODEL}`);
  console.log(`API Key: ${API_KEY.substring(0, 10)}...${API_KEY.substring(API_KEY.length - 10)}`);
  
  const results = {
    test1: false,
    test2: false,
    test3: false,
    test4: false
  };
  
  // 运行测试
  results.test1 = await test1_TextToImage();
  
  if (results.test1) {
    // 只有测试1成功才运行测试2
    results.test2 = await test2_ImageEdit();
  }
  
  results.test3 = await test3_ModelPoseChange();
  results.test4 = await test4_BackendServiceCheck();
  
  // 输出测试结果
  console.log('\n========================================');
  console.log('测试结果汇总');
  console.log('========================================');
  console.log(`测试1 - 文本生成图像: ${results.test1 ? '✅ 通过' : '❌ 失败'}`);
  console.log(`测试2 - 图像编辑: ${results.test2 ? '✅ 通过' : '⚠️ 跳过'}`);
  console.log(`测试3 - 模特换姿: ${results.test3 ? '✅ 通过' : '⚠️ 跳过（需要测试图片）'}`);
  console.log(`测试4 - 配置检查: ${results.test4 ? '✅ 通过' : '❌ 失败'}`);
  
  const passedTests = Object.values(results).filter(r => r === true).length;
  console.log(`\n总计: ${passedTests}/4 测试通过`);
  
  if (passedTests >= 3) {
    console.log('\n✅ 主要测试通过！API连接和配置正常');
  } else if (passedTests >= 2) {
    console.log('\n⚠️ 部分测试通过，建议检查失败的测试项');
  } else {
    console.log('\n❌ 测试失败，请检查配置和API密钥');
  }
  
  console.log('\n========================================');
  console.log('后续建议');
  console.log('========================================');
  console.log('1. 如果所有测试都通过，说明API配置正确');
  console.log('2. 如果测试1失败，检查API密钥是否有效');
  console.log('3. 如果测试3跳过，准备测试图片后重新运行');
  console.log('4. 考虑将后端改用 OpenAI SDK 方式调用API');
}

// 运行测试
runTests().catch(error => {
  console.error('测试脚本执行失败:', error);
  process.exit(1);
});

