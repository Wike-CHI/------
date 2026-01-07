const mongoose = require('mongoose');
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
// 连接数据库
const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('MongoDB连接成功');
  } catch (error) {
    console.error('MongoDB连接失败:', error);
    process.exit(1);
  }
};

// 订阅计划配置
const subscriptionPlans = [
  {
    name: '月度基础版（体验）',
    description: '30天 VIP会员权限（体验）',
    price: 0.01,
    duration_days: 30,
    benefits: {
      monthly_credits: 500
    },
    active: true,
    sort_order: 1,
    billing_cycle: 'monthly',
    popular: false
  },
  {
    name: '月度进阶版',
    description: '30天 VIP会员权限',
    price: 199,
    duration_days: 30,
    benefits: {
      monthly_credits: 1800
    },
    active: true,
    sort_order: 2,
    billing_cycle: 'monthly',
    popular: true
  },
  {
    name: '月度专业版',
    description: '30天 VIP会员权限',
    price: 399,
    duration_days: 30,
    benefits: {
      monthly_credits: 4000
    },
    active: true,
    sort_order: 3,
    billing_cycle: 'monthly',
    popular: false
  },
  {
    name: '年度基础版（体验）',
    description: '365天 VIP会员权限（体验）',
    price: 1,
    duration_days: 365,
    benefits: {
      monthly_credits: 14000
    },
    active: true,
    sort_order: 4,
    billing_cycle: 'yearly',
    popular: false
  },
  {
    name: '年度进阶版',
    description: '365天 VIP会员权限',
    price: 1999,
    duration_days: 365,
    benefits: {
      monthly_credits: 80000
    },
    active: true,
    sort_order: 5,
    billing_cycle: 'yearly',
    popular: true
  },
  {
    name: '年度专业版',
    description: '365天 VIP会员权限',
    price: 5999,
    duration_days: 365,
    benefits: {
      monthly_credits: 120000
    },
    active: true,
    sort_order: 6,
    billing_cycle: 'yearly',
    popular: false
  }
];

// 添加订阅计划到数据库
const addSubscriptionPlans = async () => {
  try {
    const SubscriptionPlan = require('../models/SubscriptionPlan');
    
    console.log('开始添加订阅计划...\n');
    
    for (const planData of subscriptionPlans) {
      // 检查计划是否已存在
      const existingPlan = await SubscriptionPlan.findOne({ name: planData.name });
      
      if (existingPlan) {
        console.log(`✓ 订阅计划 "${planData.name}" 已存在，跳过`);
        continue;
      }
      
      // 创建新订阅计划
      const plan = new SubscriptionPlan(planData);
      await plan.save();
      
      console.log(`✓ 成功添加订阅计划: ${planData.name}`);
      console.log(`  - 价格: ¥${planData.price}`);
      const durationText = planData.duration_days >= 365 
        ? `${Math.floor(planData.duration_days / 365)}年` 
        : planData.duration_days >= 30 
        ? `${Math.floor(planData.duration_days / 30)}个月` 
        : `${planData.duration_days}天`;
      console.log(`  - 时长: ${durationText}`);
      console.log(`  - 每月积分: ${planData.benefits.monthly_credits}`);
      // 注意：积分不再按月数计算，直接使用 monthly_credits，有效期完全跟随订阅时长（subscription.end_date）
      console.log(`  - 积分: ${planData.benefits.monthly_credits} (有效期跟随订阅时长)`);
      console.log('');
    }
    
    console.log('所有订阅计划添加完成！');
    
    // 显示统计
    const totalPlans = await SubscriptionPlan.countDocuments();
    const activePlans = await SubscriptionPlan.countDocuments({ active: true });
    const popularPlans = await SubscriptionPlan.countDocuments({ popular: true });
    console.log(`\n当前系统订阅计划统计:`);
    console.log(`  总计划数: ${totalPlans}`);
    console.log(`  启用计划数: ${activePlans}`);
    console.log(`  热门计划数: ${popularPlans}`);
    
    // 显示所有计划
    const allPlans = await SubscriptionPlan.find().sort({ sort_order: 1 });
    console.log('\n所有订阅计划列表:');
    allPlans.forEach(plan => {
      // 注意：积分不再按月数计算，直接使用 monthly_credits，有效期完全跟随订阅时长（subscription.end_date）
      const expiryText = '跟随订阅时长';
      const popularTag = plan.popular ? ' [热门]' : '';
        const durationText = plan.duration_days >= 365 
          ? `${Math.floor(plan.duration_days / 365)}年` 
          : plan.duration_days >= 30 
          ? `${Math.floor(plan.duration_days / 30)}个月` 
          : `${plan.duration_days}天`;
        console.log(`  - ${plan.name}${popularTag}: ¥${plan.price} (${durationText}, 积分: ${plan.benefits.monthly_credits}, 有效期: ${expiryText})`);
    });
    
  } catch (error) {
    console.error('添加订阅计划失败:', error);
    throw error;
  }
};

// 主函数
const main = async () => {
  try {
    await connectDB();
    await addSubscriptionPlans();
    console.log('\n✓ 脚本执行成功！');
    process.exit(0);
  } catch (error) {
    console.error('\n✗ 脚本执行失败:', error);
    process.exit(1);
  }
};

// 执行脚本
main();
