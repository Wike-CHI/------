const mongoose = require('mongoose');
const User = require('../models/User');
const CreditRecord = require('../models/CreditRecord');

async function checkAllUsers() {
  try {
    await mongoose.connect('mongodb://localhost:27017/naodongAI');
    
    console.log('✅ 数据库连接成功');
    
    // 统计用户总数
    const totalUsers = await User.countDocuments({});
    console.log('\n📊 用户统计:');
    console.log('总用户数:', totalUsers);
    
    if (totalUsers === 0) {
      console.log('❌ 数据库中没有用户');
      await mongoose.connection.close();
      process.exit(0);
    }
    
    // 查找所有用户
    const users = await User.find({})
      .select('username phone email credits_balance created_at')
      .sort({ created_at: -1 });
    
    console.log('\n👥 所有用户列表:');
    users.forEach((user, index) => {
      console.log(`${index + 1}. ID: ${user._id}`);
      console.log(`   用户名: ${user.username}`);
      console.log(`   手机: ${user.phone || '未设置'}`);
      console.log(`   积分: ${user.credits_balance}`);
      console.log(`   注册时间: ${user.created_at.toLocaleString('zh-CN')}`);
      console.log('');
    });
    
    // 统计积分记录
    const totalRecords = await CreditRecord.countDocuments({});
    console.log('📊 积分记录总数:', totalRecords);
    
    // 按用户统计积分记录
    const recordsByUser = await CreditRecord.aggregate([
      {
        $group: {
          _id: '$user_id',
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } }
    ]);
    
    console.log('\n📈 各用户积分记录数:');
    for (const record of recordsByUser) {
      const user = await User.findById(record._id).select('username');
      console.log(`  - ${user ? user.username : '未知用户'} (${record._id}): ${record.count}条记录`);
    }
    
    await mongoose.connection.close();
    process.exit(0);
  } catch (error) {
    console.error('❌ 错误:', error);
    process.exit(1);
  }
}

checkAllUsers();

