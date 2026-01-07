// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const AdminUser = require('../models/AdminUser');

// 默认要创建的管理员用户列表（遵循"如无必要 勿增实体"原则，统一管理）
const DEFAULT_ADMIN_USERS = [
  { username: 'admin', password: 'aifacainaodong', role: 'super_admin' }
];

/**
 * 创建管理员用户（支持批量创建）
 * 使用方法：
 *   node createAdminUser.js                    # 创建默认用户列表
 *   node createAdminUser.js username password [role]  # 创建单个用户
 */
async function createAdminUsers() {
  try {
    // 连接数据库
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/naodongai');
    console.log('✅ MongoDB 连接成功');

    // 从命令行参数读取（如果提供）
    const args = process.argv.slice(2);
    const usersToCreate = [];

    if (args.length >= 2) {
      // 命令行参数模式：创建单个用户
      usersToCreate.push({
        username: args[0],
        password: args[1],
        role: args[2] || 'super_admin'
      });
      console.log(`📝 从命令行参数创建用户: ${args[0]}`);
    } else {
      // 默认模式：创建配置列表中的所有用户
      usersToCreate.push(...DEFAULT_ADMIN_USERS);
      console.log(`📝 创建默认管理员用户列表 (${DEFAULT_ADMIN_USERS.length}个)`);
    }

    // 批量创建用户
    let createdCount = 0;
    let skippedCount = 0;

    for (const userConfig of usersToCreate) {
      try {
        // 检查是否已存在
        const existingAdmin = await AdminUser.findOne({ username: userConfig.username });
        if (existingAdmin) {
          console.log(`⚠️  管理员用户 "${userConfig.username}" 已存在`);
          console.log(`   角色: ${existingAdmin.role}, 激活: ${existingAdmin.is_active}`);
          skippedCount++;
          continue;
        }

        // 创建管理员用户
        const adminUser = new AdminUser({
          username: userConfig.username,
          password_hash: userConfig.password, // 这将在保存时被加密
          role: userConfig.role,
          permissions: ['*'], // 所有权限
          is_active: true
        });

        await adminUser.save();
        console.log(`✅ 管理员用户 "${userConfig.username}" 创建成功`);
        console.log(`   角色: ${adminUser.role}`);
        if (args.length >= 2) {
          console.log(`   密码: ${userConfig.password}`);
        }
        createdCount++;
      } catch (userError) {
        if (userError.code === 11000) {
          console.error(`❌ 用户名 "${userConfig.username}" 已存在（重复键错误）`);
          skippedCount++;
        } else {
          console.error(`❌ 创建用户 "${userConfig.username}" 失败:`, userError.message);
        }
      }
    }

    // 总结
    console.log('\n📊 创建总结:');
    console.log(`   ✅ 成功创建: ${createdCount} 个用户`);
    console.log(`   ⚠️  已跳过: ${skippedCount} 个用户（已存在）`);
  } catch (error) {
    console.error('❌ 创建管理员用户失败:', error.message);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    console.log('✅ 数据库连接已关闭');
  }
}

createAdminUsers();