const mongoose = require('mongoose');
const User = require('../models/User');
const CreditRecord = require('../models/CreditRecord');

async function checkUserRecords() {
  try {
    await mongoose.connect('mongodb://localhost:27017/ai-image-gen', {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });
    
    console.log('✅ 数据库连接成功');
    
    // 查找Wike用户
    const user = await User.findOne({ username: 'Wike' });
    if (!user) {
      console.log('❌ 未找到Wike用户');
      process.exit(1);
    }
    
    console.log('\n👤 用户信息:');
    console.log('ID:', user._id);
    console.log('用户名:', user.username);
    console.log('当前积分:', user.credits_balance);
    
    // 统计所有积分记录
    const totalRecords = await CreditRecord.countDocuments({ user_id: user._id });
    console.log('\n📊 积分记录统计:');
    console.log('总记录数:', totalRecords, '条');
    
    // 按类型统计
    const typeStats = await CreditRecord.aggregate([
      { $match: { user_id: user._id } },
      {
        $group: {
          _id: '$type',
          count: { $sum: 1 },
          total_amount: { $sum: '$amount' }
        }
      },
      { $sort: { count: -1 } }
    ]);
    
    console.log('\n📈 按类型统计:');
    typeStats.forEach(stat => {
      const typeMap = {
        'consumption': '消费',
        'subscription': '订阅',
        'recharge': '充值',
        'bonus': '奖励',
        'earn': '获得',
        'penalty': '扣除',
        'referral_reward': '推荐奖励'
      };
      const typeName = typeMap[stat._id] || stat._id;
      console.log(`  - ${typeName}(${stat._id}): ${stat.count}条记录, 总积分: ${stat.total_amount}`);
    });
    
    // 获取最近20条记录
    const recentRecords = await CreditRecord.find({ user_id: user._id })
      .sort({ created_at: -1 })
      .limit(20)
      .select('type amount description created_at balance_after balance_before');
    
    console.log('\n📝 最近20条记录:');
    recentRecords.forEach((record, index) => {
      const sign = record.amount > 0 ? '+' : '';
      const desc = record.description || '无描述';
      const date = record.created_at.toLocaleString('zh-CN');
      console.log(`  ${index + 1}. [${record.type}] ${sign}${record.amount} (${record.balance_before} → ${record.balance_after}) - ${desc} - ${date}`);
    });
    
    // 获取第一页的记录（前50条）
    const firstPageRecords = await CreditRecord.find({ user_id: user._id })
      .sort({ created_at: -1 })
      .limit(50);
    
    console.log(`\n📄 第一页记录（前50条）: ${firstPageRecords.length}条`);
    
    await mongoose.connection.close();
    process.exit(0);
  } catch (error) {
    console.error('❌ 错误:', error);
    process.exit(1);
  }
}

checkUserRecords();

