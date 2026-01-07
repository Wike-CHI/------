/**
 * API密钥管理修复验证测试
 * 测试API密钥的创建、更新、删除等功能
 */

const axios = require('axios');
const BASE_URL = process.env.TEST_API_URL || 'http://localhost:10015';

// 测试配置
const TEST_CONFIG = {
  adminToken: process.env.TEST_ADMIN_TOKEN || '',
  baseURL: BASE_URL
};

// 测试用例
const testCases = {
  // 测试API密钥列表获取
  testGetApiKeys: async () => {
    try {
      const response = await axios.get(`${TEST_CONFIG.baseURL}/api/admin/api-keys`, {
        headers: {
          'Authorization': `Bearer ${TEST_CONFIG.adminToken}`
        }
      });
      
      console.log('✅ API密钥列表获取成功');
      console.log('响应状态:', response.status);
      console.log('响应数据:', JSON.stringify(response.data, null, 2));
      
      return response.data.success === true;
    } catch (error) {
      console.error('❌ API密钥列表获取失败');
      console.error('错误信息:', error.response?.data || error.message);
      return false;
    }
  },

  // 测试API密钥创建
  testCreateApiKey: async () => {
    try {
      const testKey = {
        name: `测试密钥_${Date.now()}`,
        service: 'aihubmix',
        key: 'test_key_' + Math.random().toString(36).substring(7),
        description: '测试用的API密钥',
        is_active: true,
        is_default: false
      };

      const response = await axios.post(
        `${TEST_CONFIG.baseURL}/api/admin/api-keys`,
        testKey,
        {
          headers: {
            'Authorization': `Bearer ${TEST_CONFIG.adminToken}`,
            'Content-Type': 'application/json'
          }
        }
      );

      console.log('✅ API密钥创建成功');
      console.log('响应状态:', response.status);
      console.log('创建的密钥ID:', response.data.data?._id);
      
      return {
        success: response.data.success === true,
        keyId: response.data.data?._id
      };
    } catch (error) {
      console.error('❌ API密钥创建失败');
      console.error('错误信息:', error.response?.data || error.message);
      return { success: false };
    }
  },

  // 测试API密钥更新
  testUpdateApiKey: async (keyId) => {
    if (!keyId) {
      console.log('⏭️  跳过API密钥更新测试（没有可用的密钥ID）');
      return false;
    }

    try {
      const updateData = {
        name: `更新后的密钥_${Date.now()}`,
        description: '更新后的描述',
        is_active: true
      };

      const response = await axios.put(
        `${TEST_CONFIG.baseURL}/api/admin/api-keys/${keyId}`,
        updateData,
        {
          headers: {
            'Authorization': `Bearer ${TEST_CONFIG.adminToken}`,
            'Content-Type': 'application/json'
          }
        }
      );

      console.log('✅ API密钥更新成功');
      console.log('响应状态:', response.status);
      console.log('更新后的名称:', response.data.data?.name);
      
      return response.data.success === true;
    } catch (error) {
      console.error('❌ API密钥更新失败');
      console.error('错误信息:', error.response?.data || error.message);
      return false;
    }
  },

  // 测试API密钥删除
  testDeleteApiKey: async (keyId) => {
    if (!keyId) {
      console.log('⏭️  跳过API密钥删除测试（没有可用的密钥ID）');
      return false;
    }

    try {
      const response = await axios.delete(
        `${TEST_CONFIG.baseURL}/api/admin/api-keys/${keyId}`,
        {
          headers: {
            'Authorization': `Bearer ${TEST_CONFIG.adminToken}`
          }
        }
      );

      console.log('✅ API密钥删除成功');
      console.log('响应状态:', response.status);
      
      return response.data.success === true;
    } catch (error) {
      console.error('❌ API密钥删除失败');
      console.error('错误信息:', error.response?.data || error.message);
      return false;
    }
  },

  // 测试API路径（验证路径是否正确）
  testApiPaths: async () => {
    const paths = [
      '/api/admin/api-keys',
      '/api/referral/stats/user-1001',
      '/api/referral/list/user-1001',
      '/api/referral/credits/user-1001'
    ];

    console.log('\n📋 测试API路径:');
    const results = [];

    for (const path of paths) {
      try {
        const response = await axios.get(`${TEST_CONFIG.baseURL}${path}`, {
          headers: {
            'Authorization': `Bearer ${TEST_CONFIG.adminToken}`
          },
          validateStatus: () => true // 接受所有状态码
        });

        const status = response.status;
        const isSuccess = status >= 200 && status < 300;
        const isNotFound = status === 404;
        const isAuthError = status === 401 || status === 403;

        if (isSuccess) {
          console.log(`✅ ${path} - 状态: ${status}`);
          results.push({ path, status: 'success', code: status });
        } else if (isNotFound) {
          console.log(`⚠️  ${path} - 404 (路径不存在，但格式正确)`);
          results.push({ path, status: 'not_found', code: 404 });
        } else if (isAuthError) {
          console.log(`🔒 ${path} - ${status} (需要认证，但路径正确)`);
          results.push({ path, status: 'auth_required', code: status });
        } else {
          console.log(`❌ ${path} - 状态: ${status}`);
          results.push({ path, status: 'error', code: status });
        }
      } catch (error) {
        console.log(`❌ ${path} - 错误: ${error.message}`);
        results.push({ path, status: 'error', message: error.message });
      }
    }

    return results;
  }
};

// 主测试函数
async function runTests() {
  console.log('🚀 开始API密钥管理修复验证测试\n');
  console.log('测试配置:');
  console.log('  Base URL:', TEST_CONFIG.baseURL);
  console.log('  Admin Token:', TEST_CONFIG.adminToken ? '已设置' : '未设置');
  console.log('');

  if (!TEST_CONFIG.adminToken) {
    console.error('❌ 错误: 未设置管理员Token');
    console.log('请设置环境变量 TEST_ADMIN_TOKEN 或修改测试脚本中的 adminToken');
    process.exit(1);
  }

  const results = {
    getApiKeys: false,
    createApiKey: false,
    updateApiKey: false,
    deleteApiKey: false,
    apiPaths: []
  };

  // 测试1: 获取API密钥列表
  console.log('📝 测试1: 获取API密钥列表');
  results.getApiKeys = await testCases.testGetApiKeys();
  console.log('');

  // 测试2: 创建API密钥
  console.log('📝 测试2: 创建API密钥');
  const createResult = await testCases.testCreateApiKey();
  results.createApiKey = createResult.success;
  const testKeyId = createResult.keyId;
  console.log('');

  // 测试3: 更新API密钥
  console.log('📝 测试3: 更新API密钥');
  results.updateApiKey = await testCases.testUpdateApiKey(testKeyId);
  console.log('');

  // 测试4: 删除API密钥
  console.log('📝 测试4: 删除API密钥');
  results.deleteApiKey = await testCases.testDeleteApiKey(testKeyId);
  console.log('');

  // 测试5: 验证API路径
  console.log('📝 测试5: 验证API路径');
  results.apiPaths = await testCases.testApiPaths();
  console.log('');

  // 测试结果汇总
  console.log('\n📊 测试结果汇总:');
  console.log('='.repeat(50));
  console.log(`获取API密钥列表: ${results.getApiKeys ? '✅ 通过' : '❌ 失败'}`);
  console.log(`创建API密钥: ${results.createApiKey ? '✅ 通过' : '❌ 失败'}`);
  console.log(`更新API密钥: ${results.updateApiKey ? '✅ 通过' : '❌ 失败'}`);
  console.log(`删除API密钥: ${results.deleteApiKey ? '✅ 通过' : '❌ 失败'}`);
  console.log('\nAPI路径测试结果:');
  results.apiPaths.forEach(result => {
    const icon = result.status === 'success' ? '✅' : 
                 result.status === 'not_found' ? '⚠️' :
                 result.status === 'auth_required' ? '🔒' : '❌';
    console.log(`  ${icon} ${result.path} - ${result.status} (${result.code || result.message})`);
  });

  const allPassed = results.getApiKeys && results.createApiKey && 
                    results.updateApiKey && results.deleteApiKey;

  console.log('\n' + '='.repeat(50));
  if (allPassed) {
    console.log('✅ 所有核心测试通过！');
    process.exit(0);
  } else {
    console.log('❌ 部分测试失败，请检查错误信息');
    process.exit(1);
  }
}

// 运行测试
if (require.main === module) {
  runTests().catch(error => {
    console.error('❌ 测试执行失败:', error);
    process.exit(1);
  });
}

module.exports = { testCases, runTests };

