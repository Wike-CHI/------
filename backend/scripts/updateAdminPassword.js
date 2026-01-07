/**
 * 更新管理员密码脚本
 * 用于更新现有管理员账号的密码
 * 
 * 使用方法：
 *   node scripts/updateAdminPassword.js admin aifacainaodong
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const AdminUser = require('../models/AdminUser');

async function updateAdminPassword() {
  try {
    // 连接数据库
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/naodongai');
    console.log('✅ MongoDB 连接成功');

    // 从命令行参数读取
    const args = process.argv.slice(2);
    const username = args[0] || 'admin';
    const newPassword = args[1] || 'aifacainaodong';

    if (!newPassword || newPassword.length < 6) {
      console.error('❌ 密码长度至少需要6个字符');
      process.exit(1);
    }

    // 查找管理员用户
    const adminUser = await AdminUser.findOne({ username });
    
    if (!adminUser) {
      console.error(`❌ 管理员用户 "${username}" 不存在`);
      process.exit(1);
    }

    // 更新密码（会触发pre-save中间件自动加密）
    adminUser.password_hash = newPassword;
    await adminUser.save();

    console.log(`✅ 管理员用户 "${username}" 密码更新成功`);
    console.log(`   新密码: ${newPassword}`);
    console.log(`   角色: ${adminUser.role}`);
    console.log(`   激活状态: ${adminUser.is_active ? '是' : '否'}`);
  } catch (error) {
    console.error('❌ 更新管理员密码失败:', error.message);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    console.log('✅ 数据库连接已关闭');
  }
}

updateAdminPassword();

