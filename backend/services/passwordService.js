/**
 * 通用的密码修改服务，用于普通用户与管理员账号
 * @param {Object} options
 * @param {import('mongoose').Model} options.model 需要操作的模型
 * @param {string} options.accountId 账户ID
 * @param {string} options.currentPassword 当前密码
 * @param {string} options.newPassword 新密码
 */
const changePasswordForAccount = async ({ model, accountId, currentPassword, newPassword }) => {
  if (!model || typeof model.findById !== 'function') {
    const error = new Error('无效的账号模型');
    error.status = 500;
    throw error;
  }

  const account = await model.findById(accountId);
  if (!account) {
    const error = new Error('用户不存在');
    error.status = 404;
    throw error;
  }

  const isValidPassword = await account.validatePassword(currentPassword);
  if (!isValidPassword) {
    const error = new Error('当前密码错误');
    error.status = 400;
    throw error;
  }

  account.password_hash = newPassword;
  await account.save();
  return account;
};

module.exports = {
  changePasswordForAccount
};
