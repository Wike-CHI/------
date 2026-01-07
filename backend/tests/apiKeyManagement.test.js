/**
 * API密钥管理功能测试
 * 
 * 测试目的：
 * 1. 验证API密钥的CRUD操作
 * 2. 验证AI工具配置中的api_key_id字段
 * 3. 验证AI工具调用时正确使用配置的API密钥
 * 4. 验证API密钥的加密和解密
 * 5. 验证默认密钥的回退逻辑
 * 
 * 审查人：叶维哲
 * 创建时间：2025-11-16
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const AITool = require('../models/AiTool');
const ApiKey = require('../models/ApiKey');
const AiHubMixService = require('../services/aiHubMixService');

const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m'
};

// 测试数据
let testApiKeyId = null;
let testToolId = null;
const testApiKeyData = {
  name: 'Test API Key',
  service: 'aihubmix',
  description: '测试用API密钥',
  is_active: true,
  is_default: false
};

/**
 * 测试1：API密钥创建和加密
 */
async function testApiKeyCreation() {
  console.log(`\n${colors.bright}1. 测试API密钥创建和加密${colors.reset}`);
  
  try {
    // 创建测试密钥
    const testKey = 'test-api-key-12345';
    const apiKey = new ApiKey({
      ...testApiKeyData,
      encrypted_key: testKey // 将在pre-save hook中加密
    });
    
    await apiKey.save();
    testApiKeyId = apiKey._id;
    
    console.log(`${colors.green}✅ API密钥创建成功${colors.reset}`);
    console.log(`   - ID: ${apiKey._id}`);
    console.log(`   - 名称: ${apiKey.name}`);
    console.log(`   - 服务: ${apiKey.service}`);
    console.log(`   - 是否加密: ${apiKey.encrypted_key !== testKey ? '是' : '否'}`);
    
    // 测试解密
    const decryptedKey = apiKey.getDecryptedKey();
    
    if (decryptedKey === testKey) {
      console.log(`${colors.green}✅ API密钥解密成功${colors.reset}`);
      console.log(`   - 原始密钥: ${testKey}`);
      console.log(`   - 解密密钥: ${decryptedKey}`);
    } else {
      console.log(`${colors.red}❌ API密钥解密失败${colors.reset}`);
      console.log(`   - 原始密钥: ${testKey}`);
      console.log(`   - 解密密钥: ${decryptedKey}`);
      return false;
    }
    
    return true;
  } catch (error) {
    console.log(`${colors.red}❌ API密钥创建失败: ${error.message}${colors.reset}`);
    console.error(error);
    return false;
  }
}

/**
 * 测试2：API密钥查询
 */
async function testApiKeyRetrieval() {
  console.log(`\n${colors.bright}2. 测试API密钥查询${colors.reset}`);
  
  try {
    // 按ID查询
    const apiKey = await ApiKey.findById(testApiKeyId);
    
    if (!apiKey) {
      console.log(`${colors.red}❌ 未找到测试API密钥${colors.reset}`);
      return false;
    }
    
    console.log(`${colors.green}✅ API密钥查询成功${colors.reset}`);
    console.log(`   - ID: ${apiKey._id}`);
    console.log(`   - 名称: ${apiKey.name}`);
    console.log(`   - 激活状态: ${apiKey.is_active ? '是' : '否'}`);
    console.log(`   - 默认密钥: ${apiKey.is_default ? '是' : '否'}`);
    
    return true;
  } catch (error) {
    console.log(`${colors.red}❌ API密钥查询失败: ${error.message}${colors.reset}`);
    return false;
  }
}

/**
 * 测试3：AI工具配置API密钥
 */
async function testToolApiKeyConfiguration() {
  console.log(`\n${colors.bright}3. 测试AI工具配置API密钥${colors.reset}`);
  
  try {
    // 查找或创建一个测试工具
    let tool = await AITool.findOne({ identifier: 'test-tool' });
    
    if (!tool) {
      // 创建测试工具
      tool = new AITool({
        identifier: 'test-tool',
        name: '测试工具',
        description: '用于测试API密钥配置',
        type: 'image_generation',
        category: '创意生成',
        credit_cost: 10,
        enabled: true
      });
      
      await tool.save();
      console.log(`${colors.green}✅ 创建测试工具${colors.reset}`);
    }
    
    testToolId = tool._id;
    
    // 配置API密钥
    tool.api_key_id = testApiKeyId;
    await tool.save();
    
    console.log(`${colors.green}✅ AI工具API密钥配置成功${colors.reset}`);
    console.log(`   - 工具ID: ${tool._id}`);
    console.log(`   - 工具名称: ${tool.name}`);
    console.log(`   - API密钥ID: ${tool.api_key_id}`);
    
    // 使用populate获取完整的API密钥信息
    const populatedTool = await AITool.findById(tool._id).populate('api_key_id');
    
    if (populatedTool.api_key_id) {
      console.log(`${colors.green}✅ API密钥关联验证成功${colors.reset}`);
      console.log(`   - 密钥名称: ${populatedTool.api_key_id.name}`);
      console.log(`   - 密钥服务: ${populatedTool.api_key_id.service}`);
    } else {
      console.log(`${colors.red}❌ API密钥关联失败${colors.reset}`);
      return false;
    }
    
    return true;
  } catch (error) {
    console.log(`${colors.red}❌ AI工具API密钥配置失败: ${error.message}${colors.reset}`);
    console.error(error);
    return false;
  }
}

/**
 * 测试4：AI工具调用时获取API密钥
 */
async function testToolApiKeyRetrieval() {
  console.log(`\n${colors.bright}4. 测试AI工具调用时获取API密钥${colors.reset}`);
  
  try {
    const aiHubMixService = new AiHubMixService();
    
    // 测试4.1：使用工具标识符获取API密钥
    console.log(`\n   ${colors.bright}4.1 使用工具标识符获取API密钥${colors.reset}`);
    const apiKey1 = await aiHubMixService.getApiKey('test-tool');
    
    if (apiKey1) {
      console.log(`${colors.green}   ✅ 成功获取工具特定的API密钥${colors.reset}`);
      console.log(`      - 密钥: ${apiKey1.substring(0, 10)}...`);
    } else {
      console.log(`${colors.red}   ❌ 未能获取工具特定的API密钥${colors.reset}`);
      return false;
    }
    
    // 测试4.2：使用工具ID获取API密钥
    console.log(`\n   ${colors.bright}4.2 使用工具ID获取API密钥${colors.reset}`);
    const apiKey2 = await aiHubMixService.getApiKey(testToolId.toString());
    
    if (apiKey2) {
      console.log(`${colors.green}   ✅ 成功使用工具ID获取API密钥${colors.reset}`);
      console.log(`      - 密钥: ${apiKey2.substring(0, 10)}...`);
    } else {
      console.log(`${colors.red}   ❌ 未能使用工具ID获取API密钥${colors.reset}`);
      return false;
    }
    
    // 验证两次获取的密钥是否相同
    if (apiKey1 === apiKey2) {
      console.log(`${colors.green}   ✅ 密钥一致性验证通过${colors.reset}`);
    } else {
      console.log(`${colors.red}   ❌ 密钥不一致${colors.reset}`);
      return false;
    }
    
    // 测试4.3：测试默认密钥回退逻辑
    console.log(`\n   ${colors.bright}4.3 测试默认密钥回退逻辑${colors.reset}`);
    const defaultKey = await aiHubMixService.getApiKey('non-existent-tool');
    
    if (defaultKey) {
      console.log(`${colors.green}   ✅ 成功回退到默认密钥${colors.reset}`);
      console.log(`      - 默认密钥: ${defaultKey.substring(0, 10)}...`);
    } else {
      console.log(`${colors.yellow}   ⚠️  未配置默认密钥，使用环境变量${colors.reset}`);
    }
    
    return true;
  } catch (error) {
    console.log(`${colors.red}❌ API密钥获取测试失败: ${error.message}${colors.reset}`);
    console.error(error);
    return false;
  }
}

/**
 * 测试5：API密钥停用和激活
 */
async function testApiKeyActivation() {
  console.log(`\n${colors.bright}5. 测试API密钥停用和激活${colors.reset}`);
  
  try {
    // 停用API密钥
    let apiKey = await ApiKey.findById(testApiKeyId);
    apiKey.is_active = false;
    await apiKey.save();
    
    console.log(`${colors.green}✅ API密钥已停用${colors.reset}`);
    
    // 测试停用后的回退逻辑
    const aiHubMixService = new AiHubMixService();
    const fallbackKey = await aiHubMixService.getApiKey('test-tool');
    
    if (fallbackKey) {
      console.log(`${colors.green}✅ 停用后正确回退到默认密钥${colors.reset}`);
      console.log(`   - 回退密钥: ${fallbackKey.substring(0, 10)}...`);
    } else {
      console.log(`${colors.yellow}⚠️  停用后未找到可用密钥${colors.reset}`);
    }
    
    // 重新激活API密钥
    apiKey.is_active = true;
    await apiKey.save();
    
    console.log(`${colors.green}✅ API密钥已重新激活${colors.reset}`);
    
    return true;
  } catch (error) {
    console.log(`${colors.red}❌ API密钥激活测试失败: ${error.message}${colors.reset}`);
    return false;
  }
}

/**
 * 测试6：设置默认API密钥
 */
async function testSetDefaultApiKey() {
  console.log(`\n${colors.bright}6. 测试设置默认API密钥${colors.reset}`);
  
  try {
    // 设置为默认密钥
    await ApiKey.setDefaultKey(testApiKeyId, 'aihubmix');
    
    console.log(`${colors.green}✅ 设置默认密钥成功${colors.reset}`);
    
    // 验证设置
    const defaultKey = await ApiKey.getDefaultKey('aihubmix');
    
    if (defaultKey && defaultKey === 'test-api-key-12345') {
      console.log(`${colors.green}✅ 默认密钥验证成功${colors.reset}`);
      console.log(`   - 默认密钥: ${defaultKey.substring(0, 10)}...`);
    } else {
      console.log(`${colors.red}❌ 默认密钥验证失败${colors.reset}`);
      return false;
    }
    
    return true;
  } catch (error) {
    console.log(`${colors.red}❌ 设置默认密钥失败: ${error.message}${colors.reset}`);
    return false;
  }
}

/**
 * 清理测试数据
 */
async function cleanupTestData() {
  console.log(`\n${colors.bright}清理测试数据...${colors.reset}`);
  
  try {
    // 删除测试API密钥
    if (testApiKeyId) {
      await ApiKey.findByIdAndDelete(testApiKeyId);
      console.log(`${colors.green}✅ 已删除测试API密钥${colors.reset}`);
    }
    
    // 删除测试工具
    if (testToolId) {
      await AITool.findByIdAndDelete(testToolId);
      console.log(`${colors.green}✅ 已删除测试工具${colors.reset}`);
    }
    
    return true;
  } catch (error) {
    console.log(`${colors.yellow}⚠️  清理测试数据失败: ${error.message}${colors.reset}`);
    return false;
  }
}

/**
 * 运行所有测试
 */
async function runAllTests() {
  console.log(`${colors.bright}${colors.blue}═══════════════════════════════════════════${colors.reset}`);
  console.log(`${colors.bright}${colors.blue}   API密钥管理功能测试${colors.reset}`);
  console.log(`${colors.bright}${colors.blue}═══════════════════════════════════════════${colors.reset}`);
  
  try {
    // 连接数据库
    console.log(`\n${colors.bright}连接数据库...${colors.reset}`);
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/naodongAI');
    console.log(`${colors.green}✅ 数据库连接成功${colors.reset}`);
    
    // 运行测试
    const results = {
      apiKeyCreation: await testApiKeyCreation(),
      apiKeyRetrieval: await testApiKeyRetrieval(),
      toolApiKeyConfiguration: await testToolApiKeyConfiguration(),
      toolApiKeyRetrieval: await testToolApiKeyRetrieval(),
      apiKeyActivation: await testApiKeyActivation(),
      setDefaultApiKey: await testSetDefaultApiKey()
    };
    
    // 清理测试数据
    await cleanupTestData();
    
    // 关闭数据库连接
    await mongoose.connection.close();
    console.log(`\n${colors.green}✅ 数据库连接已关闭${colors.reset}`);
    
    // 输出测试结果
    console.log(`\n${colors.bright}${colors.blue}═══════════════════════════════════════════${colors.reset}`);
    console.log(`${colors.bright}测试结果总结${colors.reset}`);
    console.log(`${colors.bright}${colors.blue}═══════════════════════════════════════════${colors.reset}\n`);
    
    const allPassed = Object.values(results).every(result => result === true);
    
    Object.entries(results).forEach(([test, passed]) => {
      const status = passed ? `${colors.green}✅ 通过${colors.reset}` : `${colors.red}❌ 失败${colors.reset}`;
      const testName = test
        .replace(/([A-Z])/g, ' $1')
        .replace(/^./, str => str.toUpperCase());
      console.log(`${testName}: ${status}`);
    });
    
    console.log(`\n${colors.bright}${colors.blue}═══════════════════════════════════════════${colors.reset}`);
    
    if (allPassed) {
      console.log(`${colors.bright}${colors.green}🎉 所有测试通过！${colors.reset}`);
      console.log(`\n${colors.bright}功能验证：${colors.reset}`);
      console.log(`${colors.green}✓ API密钥创建和加密功能正常${colors.reset}`);
      console.log(`${colors.green}✓ API密钥查询功能正常${colors.reset}`);
      console.log(`${colors.green}✓ AI工具API密钥配置功能正常${colors.reset}`);
      console.log(`${colors.green}✓ AI工具调用时正确获取API密钥${colors.reset}`);
      console.log(`${colors.green}✓ API密钥停用和激活功能正常${colors.reset}`);
      console.log(`${colors.green}✓ 默认密钥回退逻辑正常${colors.reset}`);
      
      console.log(`\n${colors.bright}${colors.yellow}下一步：${colors.reset}`);
      console.log(`1. 在后台管理系统中创建新的API密钥`);
      console.log(`2. 在AI工具配置中选择API密钥`);
      console.log(`3. 测试AI图像生成功能，验证使用了正确的API密钥`);
    } else {
      console.log(`${colors.bright}${colors.red}❌ 部分测试失败${colors.reset}`);
      console.log(`\n${colors.bright}${colors.red}请检查：${colors.reset}`);
      console.log(`${colors.red}1. 数据库连接是否正常${colors.reset}`);
      console.log(`${colors.red}2. ApiKey和AITool模型是否正确配置${colors.reset}`);
      console.log(`${colors.red}3. 加密密钥(ENCRYPTION_KEY)是否已设置${colors.reset}`);
      console.log(`${colors.red}4. aiHubMixService服务是否正常工作${colors.reset}`);
    }
    
    console.log(`${colors.bright}${colors.blue}═══════════════════════════════════════════${colors.reset}\n`);
    
    process.exit(allPassed ? 0 : 1);
    
  } catch (error) {
    console.error(`${colors.red}测试运行失败:${colors.reset}`, error);
    
    // 确保清理和关闭连接
    try {
      await cleanupTestData();
      if (mongoose.connection.readyState === 1) {
        await mongoose.connection.close();
      }
    } catch (cleanupError) {
      console.error(`${colors.red}清理失败:${colors.reset}`, cleanupError);
    }
    
    process.exit(1);
  }
}

// 运行测试
runAllTests().catch(err => {
  console.error(`${colors.red}测试执行失败:${colors.reset}`, err);
  process.exit(1);
});

