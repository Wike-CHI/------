const mongoose = require('mongoose');
const User = require('../models/User');

async function listUsers() {
  try {
    await mongoose.connect('mongodb://localhost:27017/ai-image-gen', {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });
    
    console.log('✅ 数据库连接成功');
    
    // 查找所有用户
    const users = await User.find({})
      .select('username phone email credits_balance created_at')
      .sort({ created_at: -1 })
      .limit(10);
    
    console.log('\n👥 最近10个用户:');
    users.forEach((user, index) => {
      console.log(`${index + 1}. 用户名: ${user.username}, 手机: ${user.phone || '未设置'}, 积分: ${user.credits_balance}, 注册时间: ${user.created_at.toLocaleString('zh-CN')}`);
    });
    
    // 查找包含"wike"或"Wike"的用户（不区分大小写）
    const wikeUsers = await User.find({ username: /wike/i })
      .select('username phone email credits_balance created_at');
    
    console.log('\n🔍 搜索包含"wike"的用户:');
    if (wikeUsers.length > 0) {
      wikeUsers.forEach((user, index) => {
        console.log(`${index + 1}. ID: ${user._id}, 用户名: ${user.username}, 手机: ${user.phone || '未设置'}, 积分: ${user.credits_balance}`);
      });
    } else {
      console.log('未找到包含"wike"的用户');
    }
    
    await mongoose.connection.close();
    process.exit(0);
  } catch (error) {
    console.error('❌ 错误:', error);
    process.exit(1);
  }
}

listUsers();

