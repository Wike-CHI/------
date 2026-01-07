const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { changePasswordForAccount } = require('../passwordService');

describe('passwordService.changePasswordForAccount', () => {
  const buildMockModel = (account = null) => ({
    findById: async (id) => {
      if (!account || id !== 'test-id') return null;
      return account;
    }
  });

  test('成功更新管理员密码', async () => {
    let persistedPassword = 'Old123!';
    const mockAccount = {
      password_hash: persistedPassword,
      validatePassword: async (pwd) => pwd === 'Old123!',
      save: async function() {
        persistedPassword = this.password_hash;
        return this;
      }
    };

    await changePasswordForAccount({
      model: buildMockModel(mockAccount),
      accountId: 'test-id',
      currentPassword: 'Old123!',
      newPassword: 'New123!'
    });

    assert.equal(persistedPassword, 'New123!');
  });

  test('当前密码错误时抛出 400', async () => {
    const mockAccount = {
      validatePassword: async () => false,
      save: async function() { return this; }
    };

    await assert.rejects(
      () => changePasswordForAccount({
        model: buildMockModel(mockAccount),
        accountId: 'test-id',
        currentPassword: 'wrong',
        newPassword: 'new'
      }),
      (error) => {
        assert.equal(error.status, 400);
        assert.equal(error.message, '当前密码错误');
        return true;
      }
    );
  });
});
