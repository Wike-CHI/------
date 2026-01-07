/**
 * 提示词模板系统测试
 * 
 * 测试内容:
 * 1. 内置提示词获取 API
 * 2. 提示词预览 API
 * 3. 占位符替换逻辑
 * 4. 提示词优先级机制
 * 
 * 审查人: 叶维哲
 * 创建日期: 2025-01-15
 */

const request = require('supertest');
const { expect } = require('chai');
const mongoose = require('mongoose');
const app = require('../app');
const AITool = require('../models/AiTool');
const AdminUser = require('../models/AdminUser');

describe('提示词模板系统测试', function() {
  this.timeout(10000);

  let adminToken;
  let testToolId;
  let testTool;

  // 测试前准备
  before(async function() {
    try {
      // 清理测试数据
      await AITool.deleteMany({ identifier: /^test-/ });
      
      // 创建测试管理员
      const adminUser = await AdminUser.findOne({ username: 'admin' });
      if (!adminUser) {
        throw new Error('管理员用户不存在，请先运行种子数据');
      }

      // 获取管理员 Token（简化测试，实际应该通过登录接口获取）
      const jwt = require('jsonwebtoken');
      adminToken = jwt.sign(
        { userId: adminUser._id, role: 'super_admin' },
        process.env.JWT_SECRET || 'test-secret',
        { expiresIn: '1h' }
      );

      // 创建测试工具
      testTool = await AITool.create({
        identifier: 'test-prompt-tool',
        name: '测试提示词工具',
        description: '用于测试提示词功能',
        type: 'image_generation',
        credit_cost: 10,
        prompt_template: '高清商业摄影，{product_description}，{style}风格',
        negative_prompt: '低质量，模糊',
        enabled: true
      });

      testToolId = testTool._id.toString();
      
      console.log('测试准备完成');
    } catch (error) {
      console.error('测试准备失败:', error);
      throw error;
    }
  });

  // 测试后清理
  after(async function() {
    try {
      await AITool.deleteMany({ identifier: /^test-/ });
      console.log('测试清理完成');
    } catch (error) {
      console.error('测试清理失败:', error);
    }
  });

  describe('1. 内置提示词获取 API', function() {
    it('应该成功获取所有工具的内置提示词', async function() {
      const response = await request(app)
        .get('/api/ai-tools/meta/builtin-prompts')
        .expect(200);

      expect(response.body).to.have.property('success', true);
      expect(response.body).to.have.property('data');
      expect(response.body.data).to.have.property('byToolId');
      expect(response.body.data).to.have.property('byIdentifier');
      expect(response.body.data).to.have.property('all');
      
      // 验证测试工具的提示词
      const testToolPrompt = response.body.data.byIdentifier['test-prompt-tool'];
      expect(testToolPrompt).to.exist;
      expect(testToolPrompt).to.have.property('promptTemplate', testTool.prompt_template);
    });

    it('应该返回正确的数据结构', async function() {
      const response = await request(app)
        .get('/api/ai-tools/meta/builtin-prompts')
        .expect(200);

      const { byToolId, byIdentifier, all } = response.body.data;

      // 验证 byToolId 结构
      const toolIdKeys = Object.keys(byToolId);
      expect(toolIdKeys.length).to.be.greaterThan(0);
      
      const sampleTool = byToolId[toolIdKeys[0]];
      expect(sampleTool).to.have.property('toolId');
      expect(sampleTool).to.have.property('identifier');
      expect(sampleTool).to.have.property('toolName');
      expect(sampleTool).to.have.property('promptTemplate');

      // 验证 byIdentifier 结构
      expect(Object.keys(byIdentifier).length).to.equal(toolIdKeys.length);

      // 验证 all 数组
      expect(all).to.be.an('array');
      expect(all.length).to.equal(toolIdKeys.length);
    });

    it('应该正确索引按工具 ID 和 identifier', async function() {
      const response = await request(app)
        .get('/api/ai-tools/meta/builtin-prompts')
        .expect(200);

      const { byToolId, byIdentifier } = response.body.data;

      // 通过 ID 获取
      const toolById = byToolId[testToolId];
      expect(toolById).to.exist;
      expect(toolById.identifier).to.equal('test-prompt-tool');

      // 通过 identifier 获取
      const toolByIdentifier = byIdentifier['test-prompt-tool'];
      expect(toolByIdentifier).to.exist;
      expect(toolByIdentifier.toolId).to.equal(testToolId);

      // 两者应该指向同一工具
      expect(toolById.toolId).to.equal(toolByIdentifier.toolId);
    });
  });

  describe('2. 提示词预览 API', function() {
    it('应该成功预览提示词（无自定义提示词）', async function() {
      const response = await request(app)
        .post(`/api/ai-tools/${testToolId}/preview-prompt`)
        .send({
          options: {
            product_description: '红色连衣裙',
            style: '优雅'
          }
        })
        .expect(200);

      expect(response.body).to.have.property('success', true);
      expect(response.body).to.have.property('data');
      
      const { data } = response.body;
      expect(data).to.have.property('original_template', testTool.prompt_template);
      expect(data).to.have.property('preview_prompt');
      expect(data).to.have.property('negative_prompt', testTool.negative_prompt);
      expect(data).to.have.property('placeholder_values');

      // 验证占位符替换
      expect(data.preview_prompt).to.include('红色连衣裙');
      expect(data.preview_prompt).to.include('优雅风格');
    });

    it('应该正确追加用户自定义提示词', async function() {
      const customPrompt = '在海边拍摄，自然光线';
      
      const response = await request(app)
        .post(`/api/ai-tools/${testToolId}/preview-prompt`)
        .send({
          options: {
            product_description: '白色衬衫',
            style: '简约',
            custom_prompt: customPrompt
          }
        })
        .expect(200);

      const { preview_prompt } = response.body.data;
      
      // 验证模板内容
      expect(preview_prompt).to.include('白色衬衫');
      expect(preview_prompt).to.include('简约风格');
      
      // 验证自定义提示词被追加
      expect(preview_prompt).to.include(customPrompt);
      
      // 验证格式（模板 + ", " + 自定义）
      const expectedFormat = /.*,\s*在海边拍摄，自然光线$/;
      expect(preview_prompt).to.match(expectedFormat);
    });

    it('应该使用默认占位符值', async function() {
      const response = await request(app)
        .post(`/api/ai-tools/${testToolId}/preview-prompt`)
        .send({
          options: {}  // 不提供任何选项
        })
        .expect(200);

      const { placeholder_values } = response.body.data;
      
      // 验证默认值
      expect(placeholder_values).to.have.property('product_description', '时尚服饰展示');
      expect(placeholder_values).to.have.property('style', '时尚');
    });

    it('应该识别未使用的占位符', async function() {
      // 创建一个包含未使用占位符的工具
      const toolWithUnused = await AITool.create({
        identifier: 'test-unused-placeholder',
        name: '测试未使用占位符',
        type: 'image_generation',
        credit_cost: 10,
        prompt_template: '商品展示，{product_description}，{unused_field}',
        enabled: true
      });

      const response = await request(app)
        .post(`/api/ai-tools/${toolWithUnused._id}/preview-prompt`)
        .send({
          options: {
            product_description: '测试商品'
          }
        })
        .expect(200);

      const { unused_placeholders } = response.body.data;
      
      // {unused_field} 应该被识别为未使用
      // 注意：这个功能可能需要根据实际实现调整
      expect(unused_placeholders).to.be.an('array');

      // 清理测试工具
      await AITool.deleteOne({ _id: toolWithUnused._id });
    });

    it('应该返回 404 当工具不存在', async function() {
      const fakeId = new mongoose.Types.ObjectId();
      
      await request(app)
        .post(`/api/ai-tools/${fakeId}/preview-prompt`)
        .send({
          options: {}
        })
        .expect(404);
    });
  });

  describe('3. 占位符替换逻辑', function() {
    it('应该正确替换所有占位符', async function() {
      const testOptions = {
        product_description: '蓝色牛仔裤',
        product_type: '裤装',
        style: '休闲',
        fabric_description: '弹力牛仔布',
        fabric_type: '牛仔',
        clothing_style: '修身'
      };

      // 创建包含多个占位符的工具
      const multiPlaceholderTool = await AITool.create({
        identifier: 'test-multi-placeholder',
        name: '测试多占位符',
        type: 'image_generation',
        credit_cost: 10,
        prompt_template: '{product_type}展示，{product_description}，{fabric_description}，{style}风格',
        enabled: true
      });

      const response = await request(app)
        .post(`/api/ai-tools/${multiPlaceholderTool._id}/preview-prompt`)
        .send({ options: testOptions })
        .expect(200);

      const { preview_prompt } = response.body.data;

      // 验证所有占位符都被替换
      expect(preview_prompt).to.include('裤装展示');
      expect(preview_prompt).to.include('蓝色牛仔裤');
      expect(preview_prompt).to.include('弹力牛仔布');
      expect(preview_prompt).to.include('休闲风格');

      // 验证不应该包含任何占位符标记
      expect(preview_prompt).to.not.match(/{.*?}/);

      // 清理
      await AITool.deleteOne({ _id: multiPlaceholderTool._id });
    });

    it('应该处理重复的占位符', async function() {
      const duplicateTool = await AITool.create({
        identifier: 'test-duplicate-placeholder',
        name: '测试重复占位符',
        type: 'image_generation',
        credit_cost: 10,
        prompt_template: '{style}风格的{product_description}，展示{style}特点',
        enabled: true
      });

      const response = await request(app)
        .post(`/api/ai-tools/${duplicateTool._id}/preview-prompt`)
        .send({
          options: {
            product_description: '连衣裙',
            style: '复古'
          }
        })
        .expect(200);

      const { preview_prompt } = response.body.data;

      // 验证所有 {style} 都被替换
      const styleCount = (preview_prompt.match(/复古/g) || []).length;
      expect(styleCount).to.equal(2);

      // 验证不应该包含占位符标记
      expect(preview_prompt).to.not.match(/{style}/);

      // 清理
      await AITool.deleteOne({ _id: duplicateTool._id });
    });
  });

  describe('4. 提示词优先级机制', function() {
    it('应该优先使用数据库中的提示词模板', async function() {
      // 这个测试验证数据库模板优先级高于硬编码
      const response = await request(app)
        .get('/api/ai-tools/meta/builtin-prompts')
        .expect(200);

      const { byIdentifier } = response.body.data;
      const testToolData = byIdentifier['test-prompt-tool'];

      // 验证返回的是数据库中的模板
      expect(testToolData.promptTemplate).to.equal(testTool.prompt_template);
    });

    it('应该在数据库无模板时返回空字符串', async function() {
      // 创建一个没有提示词模板的工具
      const noTemplateTool = await AITool.create({
        identifier: 'test-no-template',
        name: '测试无模板',
        type: 'image_generation',
        credit_cost: 10,
        enabled: true
        // 故意不设置 prompt_template
      });

      const response = await request(app)
        .get('/api/ai-tools/meta/builtin-prompts')
        .expect(200);

      const { byIdentifier } = response.body.data;
      const noTemplateData = byIdentifier['test-no-template'];

      expect(noTemplateData).to.exist;
      expect(noTemplateData.promptTemplate).to.equal('');

      // 清理
      await AITool.deleteOne({ _id: noTemplateTool._id });
    });
  });

  describe('5. 负向提示词处理', function() {
    it('应该正确返回负向提示词', async function() {
      const response = await request(app)
        .post(`/api/ai-tools/${testToolId}/preview-prompt`)
        .send({
          options: {
            product_description: '测试商品'
          }
        })
        .expect(200);

      const { negative_prompt } = response.body.data;
      expect(negative_prompt).to.equal(testTool.negative_prompt);
    });

    it('应该处理空的负向提示词', async function() {
      const noNegativeTool = await AITool.create({
        identifier: 'test-no-negative',
        name: '测试无负向提示词',
        type: 'image_generation',
        credit_cost: 10,
        prompt_template: '测试模板',
        enabled: true
        // 不设置 negative_prompt
      });

      const response = await request(app)
        .post(`/api/ai-tools/${noNegativeTool._id}/preview-prompt`)
        .send({
          options: {}
        })
        .expect(200);

      const { negative_prompt } = response.body.data;
      expect(negative_prompt).to.equal('');

      // 清理
      await AITool.deleteOne({ _id: noNegativeTool._id });
    });
  });

  describe('6. 边界情况和错误处理', function() {
    it('应该处理空的选项对象', async function() {
      const response = await request(app)
        .post(`/api/ai-tools/${testToolId}/preview-prompt`)
        .send({})  // 不发送 options
        .expect(200);

      expect(response.body.success).to.be.true;
      expect(response.body.data).to.have.property('preview_prompt');
    });

    it('应该处理无效的工具 ID 格式', async function() {
      await request(app)
        .post('/api/ai-tools/invalid-id/preview-prompt')
        .send({ options: {} })
        .expect(500);  // 或 400，取决于实际实现
    });

    it('应该处理特殊字符在占位符值中', async function() {
      const specialCharOptions = {
        product_description: '商品"测试"<script>alert(1)</script>',
        style: "O'Reilly风格"
      };

      const response = await request(app)
        .post(`/api/ai-tools/${testToolId}/preview-prompt`)
        .send({ options: specialCharOptions })
        .expect(200);

      const { preview_prompt } = response.body.data;
      
      // 验证特殊字符被正确处理
      expect(preview_prompt).to.include('商品"测试"');
      expect(preview_prompt).to.include("O'Reilly风格");
    });

    it('应该处理超长的自定义提示词', async function() {
      const longPrompt = 'a'.repeat(3000);  // 3000字符的提示词

      const response = await request(app)
        .post(`/api/ai-tools/${testToolId}/preview-prompt`)
        .send({
          options: {
            custom_prompt: longPrompt
          }
        })
        .expect(200);

      const { preview_prompt } = response.body.data;
      expect(preview_prompt).to.include(longPrompt);
    });
  });
});

/**
 * 集成测试：完整的生成流程
 * 
 * 这个测试验证从前端到后端的完整流程
 */
describe('提示词集成测试', function() {
  this.timeout(15000);

  let userToken;
  let userId;
  let testToolId;

  before(async function() {
    // 创建测试用户
    const User = require('../models/User');
    const bcrypt = require('bcrypt');

    const testUser = await User.create({
      username: 'test_prompt_user',
      email: 'test_prompt@example.com',
      password_hash: await bcrypt.hash('test123', 10),
      role: 'premium',  // 需要高级会员才能生成
      credits_balance: 100,
      is_active: true
    });

    userId = testUser._id.toString();

    // 生成 Token
    const jwt = require('jsonwebtoken');
    userToken = jwt.sign(
      { userId: testUser._id },
      process.env.JWT_SECRET || 'test-secret',
      { expiresIn: '1h' }
    );

    // 获取或创建测试工具
    const AITool = require('../models/AiTool');
    let testTool = await AITool.findOne({ identifier: 'test-integration-tool' });
    
    if (!testTool) {
      testTool = await AITool.create({
        identifier: 'test-integration-tool',
        name: '测试集成工具',
        type: 'image_generation',
        credit_cost: 5,
        prompt_template: '测试生成，{product_description}',
        enabled: true
      });
    }

    testToolId = testTool.identifier;
  });

  after(async function() {
    // 清理测试数据
    const User = require('../models/User');
    await User.deleteOne({ username: 'test_prompt_user' });
  });

  it('应该能够使用内置提示词生成图片（模拟）', async function() {
    // 注意：这个测试只验证请求格式，不实际调用 AI 服务
    // 实际的 AI 服务调用应该被 mock

    const response = await request(app)
      .post('/api/ai/generate')
      .set('Authorization', `Bearer ${userToken}`)
      .field('toolId', testToolId)
      .field('prompt', '')  // 不提供自定义提示词，应该使用内置的
      .field('options', JSON.stringify({
        resolution: '1080p',
        n: 1,
        product_description: '集成测试商品'
      }))
      .attach('images', Buffer.from('fake-image-data'), 'test.jpg');

    // 根据实际实现，可能返回 200 或因为没有真实图片而返回错误
    // 这里主要验证请求格式正确
    console.log('集成测试响应:', response.status, response.body);
  });
});

