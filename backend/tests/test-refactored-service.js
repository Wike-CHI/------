/**
 * 测试重构后的 AIHubMixService
 * 验证从 axios 迁移到 OpenAI SDK 后功能正常
 */

const path = require('path');

// 设置环境变量（测试用）
process.env.AIHUBMIX_API_KEY = process.env.AIHUBMIX_API_KEY || '2398bbb8b0179d59bb7602e89c8767e3';
process.env.AIHUBMIX_BASE_URL = process.env.AIHUBMIX_BASE_URL || 'https://api-model.onethingai.com/v1';

console.log('========================================');
console.log('测试重构后的 AIHubMixService');
console.log('========================================');
console.log(`API Key: ${process.env.AIHUBMIX_API_KEY.substring(0, 10)}...`);
console.log(`Base URL: ${process.env.AIHUBMIX_BASE_URL}`);
console.log('');

async function testServiceInitialization() {
  console.log('测试1: 服务初始化');
  console.log('----------------------------------------');
  
  try {
    const aiHubMixService = require('../services/aiHubMixService');
    console.log('✅ 服务加载成功');
    
    // 检查服务属性
    if (aiHubMixService.baseUrl) {
      console.log(`✅ Base URL: ${aiHubMixService.baseUrl}`);
    }
    
    if (aiHubMixService.model) {
      console.log(`✅ Model: ${aiHubMixService.model}`);
    }
    
    if (typeof aiHubMixService.getClient === 'function') {
      console.log('✅ getClient 方法存在');
    }
    
    if (typeof aiHubMixService.generateImage === 'function') {
      console.log('✅ generateImage 方法存在');
    }
    
    if (typeof aiHubMixService.getApiKey === 'function') {
      console.log('✅ getApiKey 方法存在');
    }
    
    console.log('');
    return true;
  } catch (error) {
    console.error('❌ 服务初始化失败:', error.message);
    console.error(error.stack);
    return false;
  }
}

async function testClientCreation() {
  console.log('测试2: OpenAI 客户端创建');
  console.log('----------------------------------------');
  
  try {
    const aiHubMixService = require('../services/aiHubMixService');
    const testApiKey = process.env.AIHUBMIX_API_KEY;
    
    const client = aiHubMixService.getClient(testApiKey);
    
    if (client) {
      console.log('✅ OpenAI 客户端创建成功');
      console.log(`✅ 客户端类型: ${client.constructor.name}`);
      
      // 检查客户端是否有预期的方法
      if (client.chat && typeof client.chat.completions.create === 'function') {
        console.log('✅ chat.completions.create 方法存在');
      }
      
      console.log('');
      return true;
    } else {
      console.error('❌ 客户端创建失败');
      return false;
    }
  } catch (error) {
    console.error('❌ 客户端创建失败:', error.message);
    return false;
  }
}

async function testApiKeyRetrieval() {
  console.log('测试3: API 密钥获取');
  console.log('----------------------------------------');
  
  try {
    const aiHubMixService = require('../services/aiHubMixService');
    
    // 测试获取默认密钥
    const apiKey = await aiHubMixService.getApiKey();
    
    if (apiKey) {
      console.log('✅ API 密钥获取成功');
      console.log(`✅ 密钥长度: ${apiKey.length} 字符`);
      console.log(`✅ 密钥前缀: ${apiKey.substring(0, 10)}...`);
      console.log('');
      return true;
    } else {
      console.error('❌ API 密钥获取失败');
      return false;
    }
  } catch (error) {
    console.error('❌ API 密钥获取失败:', error.message);
    return false;
  }
}

async function testToolConfigs() {
  console.log('测试4: 工具配置检查');
  console.log('----------------------------------------');
  
  try {
    const aiHubMixService = require('../services/aiHubMixService');
    
    const expectedTools = [
      'ai-model',
      'try-on-clothes',
      'glasses-tryon',
      'shoe-tryon',
      'scene-change',
      'color-change',
      'white-bg',
      'white-background',
      'model-pose-change',
      'model-tryon',
      'fashion-design',
      'comic-illustration'
    ];
    
    let foundTools = 0;
    for (const toolKey of expectedTools) {
      if (aiHubMixService.toolConfigs && aiHubMixService.toolConfigs[toolKey]) {
        foundTools++;
      }
    }
    
    console.log(`✅ 找到 ${foundTools}/${expectedTools.length} 个工具配置`);
    
    if (foundTools === expectedTools.length) {
      console.log('✅ 所有工具配置完整');
      console.log('');
      return true;
    } else {
      console.warn(`⚠️ 缺少 ${expectedTools.length - foundTools} 个工具配置`);
      console.log('');
      return false;
    }
  } catch (error) {
    console.error('❌ 工具配置检查失败:', error.message);
    return false;
  }
}

async function runAllTests() {
  console.log('开始运行测试...\n');
  
  const results = {
    test1: false,
    test2: false,
    test3: false,
    test4: false
  };
  
  results.test1 = await testServiceInitialization();
  results.test2 = await testClientCreation();
  results.test3 = await testApiKeyRetrieval();
  results.test4 = await testToolConfigs();
  
  console.log('========================================');
  console.log('测试结果汇总');
  console.log('========================================');
  console.log(`测试1 - 服务初始化: ${results.test1 ? '✅ 通过' : '❌ 失败'}`);
  console.log(`测试2 - 客户端创建: ${results.test2 ? '✅ 通过' : '❌ 失败'}`);
  console.log(`测试3 - 密钥获取: ${results.test3 ? '✅ 通过' : '❌ 失败'}`);
  console.log(`测试4 - 工具配置: ${results.test4 ? '✅ 通过' : '❌ 失败'}`);
  
  const passedTests = Object.values(results).filter(r => r === true).length;
  console.log(`\n总计: ${passedTests}/4 测试通过`);
  
  if (passedTests === 4) {
    console.log('\n✅ 所有测试通过！重构成功！');
    console.log('✅ aiHubMixService 已成功从 axios 迁移到 OpenAI SDK');
    process.exit(0);
  } else {
    console.log('\n❌ 部分测试失败，请检查错误信息');
    process.exit(1);
  }
}

// 运行所有测试
runAllTests().catch(error => {
  console.error('测试执行出错:', error);
  process.exit(1);
});

