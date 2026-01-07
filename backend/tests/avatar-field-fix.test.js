/**
 * 微信登录头像字段修复 - 自动化测试
 * 
 * 测试目标：验证微信登录时头像信息正确保存到数据库
 * 审查人：叶维哲
 */

const { expect } = require('chai');
const request = require('supertest');
const mongoose = require('mongoose');
const User = require('../models/User');
const app = require('../app');

describe('微信登录头像字段修复测试', () => {
  let testUser;

  before(async () => {
    // 连接测试数据库
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.MONGODB_TEST_URI || process.env.MONGODB_URI);
    }
  });

  afterEach(async () => {
    // 清理测试数据
    if (testUser) {
      await User.findByIdAndDelete(testUser._id);
      testUser = null;
    }
  });

  after(async () => {
    // 断开数据库连接
    await mongoose.connection.close();
  });

  describe('1. User 模型字段验证', () => {
    it('应该有 avatar 字段', () => {
      const userSchema = User.schema.obj;
      expect(userSchema).to.have.property('avatar');
    });

    it('avatar 字段应该是 String 类型', () => {
      const userSchema = User.schema.obj;
      expect(userSchema.avatar).to.have.property('type', String);
    });

    it('avatar 字段应该可以为 null', () => {
      const userSchema = User.schema.obj;
      expect(userSchema.avatar).to.have.property('default', null);
    });

    it('不应该有 avatar_url 字段', () => {
      const userSchema = User.schema.obj;
      expect(userSchema).to.not.have.property('avatar_url');
    });
  });

  describe('2. 创建用户时的头像字段', () => {
    it('应该能正确设置 avatar 字段', async () => {
      const avatarUrl = 'https://thirdwx.qlogo.cn/mmopen/test123.jpg';
      
      testUser = new User({
        username: 'test_user_' + Date.now(),
        wechat_openid: 'test_openid_' + Date.now(),
        avatar: avatarUrl,
        business_type: '个人',
        credits_balance: 100
      });

      await testUser.save();

      expect(testUser.avatar).to.equal(avatarUrl);
      
      // 验证数据库中的数据
      const savedUser = await User.findById(testUser._id);
      expect(savedUser.avatar).to.equal(avatarUrl);
    });

    it('avatar 字段可以为 null', async () => {
      testUser = new User({
        username: 'test_user_' + Date.now(),
        wechat_openid: 'test_openid_' + Date.now(),
        avatar: null,
        business_type: '个人',
        credits_balance: 100
      });

      await testUser.save();

      expect(testUser.avatar).to.be.null;
    });
  });

  describe('3. 更新用户头像', () => {
    beforeEach(async () => {
      testUser = new User({
        username: 'test_user_' + Date.now(),
        wechat_openid: 'test_openid_' + Date.now(),
        avatar: null,
        business_type: '个人',
        credits_balance: 100
      });
      await testUser.save();
    });

    it('应该能更新 avatar 字段', async () => {
      const newAvatarUrl = 'https://thirdwx.qlogo.cn/mmopen/updated123.jpg';
      
      testUser.avatar = newAvatarUrl;
      await testUser.save();

      const updatedUser = await User.findById(testUser._id);
      expect(updatedUser.avatar).to.equal(newAvatarUrl);
    });

    it('更新 avatar 字段应该覆盖旧值', async () => {
      const oldAvatarUrl = 'https://thirdwx.qlogo.cn/mmopen/old123.jpg';
      const newAvatarUrl = 'https://thirdwx.qlogo.cn/mmopen/new456.jpg';
      
      testUser.avatar = oldAvatarUrl;
      await testUser.save();

      testUser.avatar = newAvatarUrl;
      await testUser.save();

      const updatedUser = await User.findById(testUser._id);
      expect(updatedUser.avatar).to.equal(newAvatarUrl);
      expect(updatedUser.avatar).to.not.equal(oldAvatarUrl);
    });
  });

  describe('4. 微信登录场景模拟', () => {
    it('模拟微信登录创建新用户时应该正确保存头像', async () => {
      const wechatUserInfo = {
        openid: 'test_openid_' + Date.now(),
        nickname: '微信用户测试',
        headimgurl: 'https://thirdwx.qlogo.cn/mmopen/wechat123.jpg',
        unionid: 'test_unionid_' + Date.now()
      };

      // 模拟微信登录创建用户的逻辑
      testUser = new User({
        username: wechatUserInfo.nickname || `wx_${wechatUserInfo.openid.slice(-8)}`,
        wechat_openid: wechatUserInfo.openid,
        wechat_nickname: wechatUserInfo.nickname || wechatUserInfo.openid,
        avatar: wechatUserInfo.headimgurl || null, // 关键：使用 avatar 字段
        business_type: '个人',
        credits_balance: 100
      });

      if (wechatUserInfo.unionid) {
        testUser.wechat_unionid = wechatUserInfo.unionid;
      }

      await testUser.save();

      // 验证
      expect(testUser.avatar).to.equal(wechatUserInfo.headimgurl);
      
      const savedUser = await User.findById(testUser._id);
      expect(savedUser.avatar).to.equal(wechatUserInfo.headimgurl);
      expect(savedUser.wechat_openid).to.equal(wechatUserInfo.openid);
    });

    it('模拟微信登录更新已存在用户时应该正确更新头像', async () => {
      const wechatUserInfo = {
        openid: 'test_openid_' + Date.now(),
        nickname: '微信用户测试',
        headimgurl: 'https://thirdwx.qlogo.cn/mmopen/updated_wechat123.jpg',
        unionid: 'test_unionid_' + Date.now()
      };

      // 创建已存在的用户（旧头像）
      testUser = new User({
        username: 'existing_user',
        wechat_openid: wechatUserInfo.openid,
        avatar: 'https://thirdwx.qlogo.cn/mmopen/old_avatar.jpg',
        business_type: '个人',
        credits_balance: 100
      });
      await testUser.save();

      // 模拟微信登录更新用户的逻辑
      testUser.wechat_nickname = wechatUserInfo.nickname || wechatUserInfo.openid;
      if (wechatUserInfo.headimgurl) {
        testUser.avatar = wechatUserInfo.headimgurl; // 关键：使用 avatar 字段
      }
      if (wechatUserInfo.unionid) {
        testUser.wechat_unionid = wechatUserInfo.unionid;
      }
      await testUser.save();

      // 验证
      expect(testUser.avatar).to.equal(wechatUserInfo.headimgurl);
      
      const updatedUser = await User.findById(testUser._id);
      expect(updatedUser.avatar).to.equal(wechatUserInfo.headimgurl);
    });
  });

  describe('5. toJSON 方法验证', () => {
    it('toJSON 应该包含 avatar 字段', async () => {
      const avatarUrl = 'https://thirdwx.qlogo.cn/mmopen/test123.jpg';
      
      testUser = new User({
        username: 'test_user_' + Date.now(),
        wechat_openid: 'test_openid_' + Date.now(),
        avatar: avatarUrl,
        business_type: '个人',
        credits_balance: 100
      });
      await testUser.save();

      const userJSON = testUser.toJSON();
      expect(userJSON).to.have.property('avatar', avatarUrl);
    });

    it('toJSON 不应该包含 password_hash', async () => {
      testUser = new User({
        username: 'test_user_' + Date.now(),
        wechat_openid: 'test_openid_' + Date.now(),
        avatar: 'https://test.com/avatar.jpg',
        business_type: '个人',
        credits_balance: 100
      });
      await testUser.save();

      const userJSON = testUser.toJSON();
      expect(userJSON).to.not.have.property('password_hash');
    });
  });

  describe('6. 字段命名一致性验证', () => {
    it('确认模型使用 avatar 而不是 avatar_url', async () => {
      const avatarUrl = 'https://thirdwx.qlogo.cn/mmopen/test123.jpg';
      
      testUser = new User({
        username: 'test_user_' + Date.now(),
        wechat_openid: 'test_openid_' + Date.now(),
        avatar: avatarUrl,
        business_type: '个人',
        credits_balance: 100
      });
      await testUser.save();

      // 尝试访问 avatar_url 字段应该返回 undefined
      expect(testUser.avatar_url).to.be.undefined;
      
      // avatar 字段应该有值
      expect(testUser.avatar).to.equal(avatarUrl);
    });
  });
});

// 导出测试
module.exports = { };

