/**
 * 数据库工具清理脚本测试
 * 
 * 审查人：叶维哲
 * 创建日期：2024-01-15
 */

const { cleanupTools, VALID_TOOLS } = require('../scripts/cleanupExtraTools');
const AITool = require('../models/AiTool');
const mongoose = require('mongoose');

describe('数据库工具清理脚本测试', () => {
  beforeAll(async () => {
    // 连接测试数据库
    await mongoose.connect(process.env.TEST_MONGODB_URI || 'mongodb://localhost:27017/naodong_test', {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });
  });

  afterAll(async () => {
    await mongoose.connection.close();
  });

  beforeEach(async () => {
    // 清空工具集合
    await AITool.deleteMany({});
  });

  test('应该只保留6个有效工具', async () => {
    // 创建一些测试工具（包括有效和无效的）
    await AITool.create([
      ...VALID_TOOLS.slice(0, 3),
      {
        identifier: 'invalid-tool-1',
        name: '无效工具1',
        type: 'image_generation',
        credit_cost: 10,
        enabled: true
      },
      {
        identifier: 'invalid-tool-2',
        name: '无效工具2',
        type: 'image_editing',
        credit_cost: 12,
        enabled: true
      }
    ]);

    // 运行清理
    await cleanupTools();

    // 验证结果
    const finalTools = await AITool.find({});
    expect(finalTools).toHaveLength(6);

    // 验证所有工具都在有效列表中
    const finalIdentifiers = finalTools.map(t => t.identifier);
    const validIdentifiers = VALID_TOOLS.map(t => t.identifier);
    expect(finalIdentifiers.sort()).toEqual(validIdentifiers.sort());
  });

  test('应该正确更新现有工具', async () => {
    // 创建一个需要更新的工具
    await AITool.create({
      identifier: 'ai-model',
      name: '旧名称',
      description: '旧描述',
      type: 'image_generation',
      credit_cost: 20,
      enabled: false
    });

    // 运行清理
    await cleanupTools();

    // 验证更新
    const updatedTool = await AITool.findOne({ identifier: 'ai-model' });
    expect(updatedTool.name).toBe('AI模特生成');
    expect(updatedTool.credit_cost).toBe(15);
    expect(updatedTool.enabled).toBe(true);
  });

  test('应该创建缺失的工具', async () => {
    // 只创建部分工具
    await AITool.create(VALID_TOOLS.slice(0, 2));

    // 运行清理
    await cleanupTools();

    // 验证所有6个工具都存在
    const finalTools = await AITool.find({});
    expect(finalTools).toHaveLength(6);
  });

  test('所有工具应该包含提示词字段', async () => {
    await cleanupTools();

    const tools = await AITool.find({});
    tools.forEach(tool => {
      expect(tool.prompt_template).toBeDefined();
      expect(typeof tool.prompt_template).toBe('string');
    });
  });
});

