/**
 * 后端用户更新验证测试 - 空值支持
 * 测试目标：验证后端允许所有字段为空值
 * 
 * 审查人：叶维哲
 * 创建时间：2024-01-XX
 */

const { schemas } = require('../middleware/validation');

describe('后端用户更新验证 - 空值测试', () => {
  describe('userUpdate 验证模式', () => {
    
    it('应该允许 username 为 null', () => {
      const data = { username: null };
      const { error } = schemas.userUpdate.validate(data);
      expect(error).toBeUndefined();
    });

    it('应该允许 username 为空字符串', () => {
      const data = { username: '' };
      const { error } = schemas.userUpdate.validate(data);
      expect(error).toBeUndefined();
    });

    it('应该允许 phone 为 null', () => {
      const data = { phone: null };
      const { error } = schemas.userUpdate.validate(data);
      expect(error).toBeUndefined();
    });

    it('应该允许 phone 为空字符串', () => {
      const data = { phone: '' };
      const { error } = schemas.userUpdate.validate(data);
      expect(error).toBeUndefined();
    });

    it('应该允许 wechat_nickname 为 null', () => {
      const data = { wechat_nickname: null };
      const { error } = schemas.userUpdate.validate(data);
      expect(error).toBeUndefined();
    });

    it('应该允许 wechat_nickname 为空字符串', () => {
      const data = { wechat_nickname: '' };
      const { error } = schemas.userUpdate.validate(data);
      expect(error).toBeUndefined();
    });

    it('应该允许 business_type 为 null', () => {
      const data = { business_type: null };
      const { error } = schemas.userUpdate.validate(data);
      expect(error).toBeUndefined();
    });

    it('应该允许 business_type 为空字符串', () => {
      const data = { business_type: '' };
      const { error } = schemas.userUpdate.validate(data);
      expect(error).toBeUndefined();
    });

    it('应该允许 role 为 null', () => {
      const data = { role: null };
      const { error } = schemas.userUpdate.validate(data);
      expect(error).toBeUndefined();
    });

    it('应该允许 role 为空字符串', () => {
      const data = { role: '' };
      const { error } = schemas.userUpdate.validate(data);
      expect(error).toBeUndefined();
    });

    it('应该允许所有字段都为 null', () => {
      const data = {
        username: null,
        email: null,
        phone: null,
        wechat_nickname: null,
        business_type: null,
        avatar_url: null,
        is_active: null,
        role: null,
        credits_balance: null
      };
      const { error } = schemas.userUpdate.validate(data);
      expect(error).toBeUndefined();
    });

    it('应该允许所有字段都为空字符串', () => {
      const data = {
        username: '',
        email: '',
        phone: '',
        wechat_nickname: '',
        business_type: '',
        avatar_url: '',
        role: ''
      };
      const { error } = schemas.userUpdate.validate(data);
      expect(error).toBeUndefined();
    });

    it('应该允许混合空值和有效值', () => {
      const data = {
        username: 'testuser',
        phone: null,
        wechat_nickname: '',
        business_type: '个人',
        role: null
      };
      const { error } = schemas.userUpdate.validate(data);
      expect(error).toBeUndefined();
    });

    it('当 phone 为空字符串时，不应该验证格式', () => {
      const data = { phone: '' };
      const { error } = schemas.userUpdate.validate(data);
      expect(error).toBeUndefined();
    });

    it('当 phone 为 null 时，不应该验证格式', () => {
      const data = { phone: null };
      const { error } = schemas.userUpdate.validate(data);
      expect(error).toBeUndefined();
    });

    it('当 business_type 为空字符串时，不应该验证枚举值', () => {
      const data = { business_type: '' };
      const { error } = schemas.userUpdate.validate(data);
      expect(error).toBeUndefined();
    });

    it('当 business_type 为 null 时，不应该验证枚举值', () => {
      const data = { business_type: null };
      const { error } = schemas.userUpdate.validate(data);
      expect(error).toBeUndefined();
    });

    it('应该在 phone 有值时验证格式', () => {
      const data = { phone: '123' }; // 无效格式
      const { error } = schemas.userUpdate.validate(data);
      expect(error).toBeDefined();
      expect(error.message).toContain('pattern');
    });

    it('应该在 business_type 有值时验证枚举', () => {
      const data = { business_type: '无效类型' };
      const { error } = schemas.userUpdate.validate(data);
      expect(error).toBeDefined();
      expect(error.message).toContain('must be one of');
    });

    it('应该在 username 有值时验证最小长度', () => {
      const data = { username: 'a' }; // 少于2个字符
      const { error } = schemas.userUpdate.validate(data);
      expect(error).toBeDefined();
      expect(error.message).toContain('length must be at least');
    });

    it('空对象应该通过验证', () => {
      const data = {};
      const { error } = schemas.userUpdate.validate(data);
      expect(error).toBeUndefined();
    });

    it('只包含 null 值的字段应该通过验证', () => {
      const data = {
        username: null,
        phone: null
      };
      const { error } = schemas.userUpdate.validate(data);
      expect(error).toBeUndefined();
    });

    it('应该移除未知字段', () => {
      const data = {
        username: 'testuser',
        unknown_field: 'value',
        another_unknown: 123
      };
      const { error, value } = schemas.userUpdate.validate(data, { stripUnknown: true });
      expect(error).toBeUndefined();
      expect(value.unknown_field).toBeUndefined();
      expect(value.another_unknown).toBeUndefined();
      expect(value.username).toBe('testuser');
    });
  });
});

// 集成测试：模拟实际请求
describe('后端验证中间件 - 集成测试', () => {
  it('应该允许管理员提交空值更新用户', () => {
    const requestBody = {
      username: null,
      phone: null,
      wechat_nickname: null,
      business_type: null,
      role: null
    };

    const { error, value } = schemas.userUpdate.validate(requestBody, {
      abortEarly: false,
      stripUnknown: true
    });

    expect(error).toBeUndefined();
    expect(value).toEqual(requestBody);
  });

  it('应该允许管理员清空用户的某些字段', () => {
    const requestBody = {
      username: 'testuser',
      phone: '',  // 清空手机号
      wechat_nickname: '',  // 清空微信昵称
      business_type: null  // 清空业务类型
    };

    const { error } = schemas.userUpdate.validate(requestBody, {
      abortEarly: false,
      stripUnknown: true
    });

    expect(error).toBeUndefined();
  });
});

console.log('✅ 后端用户更新验证 - 空值支持测试完成');

