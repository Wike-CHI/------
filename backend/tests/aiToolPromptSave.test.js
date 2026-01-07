/**
 * AI工具提示词保存测试
 * 
 * 测试后端验证模式修复后，提示词字段是否可以正常保存
 * 审查人：叶维哲
 * 创建日期：2024-01-15
 */

const request = require('supertest');
const app = require('../server');
const AITool = require('../models/AiTool');
const AdminUser = require('../models/AdminUser');
const jwt = require('jsonwebtoken');

describe('AI工具提示词保存功能测试', () => {
  let authToken;
  let testToolId;

  beforeAll(async () => {
    // 创建测试管理员用户并生成token
    const adminUser = await AdminUser.create({
      username: 'test_admin',
      password_hash: 'test_hash',
      role: 'super_admin',
      permissions: ['*']
    });

    authToken = jwt.sign(
      { id: adminUser._id, username: adminUser.username, role: adminUser.role },
      process.env.JWT_SECRET || 'test_secret',
      { expiresIn: '1h' }
    );

    // 创建测试工具
    const testTool = await AITool.create({
      identifier: 'test-tool',
      name: '测试工具',
      description: '用于测试的工具',
      type: 'image_generation',
      category: '创意生成',
      credit_cost: 10,
      enabled: true
    });
    testToolId = testTool._id;
  });

  afterAll(async () => {
    // 清理测试数据
    await AdminUser.deleteMany({ username: 'test_admin' });
    await AITool.deleteMany({ identifier: 'test-tool' });
  });

  test('应该成功保存提示词模板', async () => {
    const updateData = {
      name: '测试工具',
      description: '用于测试的工具',
      type: 'image_generation',
      category: '创意生成',
      credit_cost: 10,
      prompt_template: '这是一个测试提示词模板',
      negative_prompt: '这是一个测试负向提示词'
    };

    const response = await request(app)
      .put(`/api/ai-tools/${testToolId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send(updateData);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.prompt_template).toBe('这是一个测试提示词模板');
    expect(response.body.data.negative_prompt).toBe('这是一个测试负向提示词');
  });

  test('应该接受空字符串的提示词', async () => {
    const updateData = {
      name: '测试工具',
      description: '用于测试的工具',
      type: 'image_generation',
      category: '创意生成',
      credit_cost: 10,
      prompt_template: '',
      negative_prompt: ''
    };

    const response = await request(app)
      .put(`/api/ai-tools/${testToolId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send(updateData);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
  });

  test('应该接受null的提示词', async () => {
    const updateData = {
      name: '测试工具',
      description: '用于测试的工具',
      type: 'image_generation',
      category: '创意生成',
      credit_cost: 10,
      prompt_template: null,
      negative_prompt: null
    };

    const response = await request(app)
      .put(`/api/ai-tools/${testToolId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send(updateData);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
  });

  test('应该拒绝超长的提示词模板', async () => {
    const updateData = {
      name: '测试工具',
      description: '用于测试的工具',
      type: 'image_generation',
      category: '创意生成',
      credit_cost: 10,
      prompt_template: 'a'.repeat(2001), // 超过2000字符限制
      negative_prompt: '正常长度'
    };

    const response = await request(app)
      .put(`/api/ai-tools/${testToolId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send(updateData);

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
  });

  test('应该拒绝超长的负向提示词', async () => {
    const updateData = {
      name: '测试工具',
      description: '用于测试的工具',
      type: 'image_generation',
      category: '创意生成',
      credit_cost: 10,
      prompt_template: '正常长度',
      negative_prompt: 'b'.repeat(501) // 超过500字符限制
    };

    const response = await request(app)
      .put(`/api/ai-tools/${testToolId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send(updateData);

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
  });

  test('应该成功更新提示词版本号', async () => {
    const updateData = {
      name: '测试工具',
      description: '用于测试的工具',
      type: 'image_generation',
      category: '创意生成',
      credit_cost: 10,
      prompt_template: '新版本提示词',
      current_prompt_version: 2
    };

    const response = await request(app)
      .put(`/api/ai-tools/${testToolId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send(updateData);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.current_prompt_version).toBe(2);
  });
});

