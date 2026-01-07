const User = require('../../models/User');
const CreditRecord = require('../../models/CreditRecord');
const PaymentOrder = require('../../models/PaymentOrder');

// 获取推广数据概览
exports.getOverview = async (req, res) => {
  try {
    // 总邀请数（总被推广人数）
    const totalInvites = await User.countDocuments({
      referred_by: { $ne: null }
    });
    
    // 总积分奖励（推广相关）
    const creditsResult = await CreditRecord.aggregate([
      {
        $match: {
          type: { $in: ['bonus', 'referral_reward'] },
          description: { $regex: /推广|邀请|注册奖励|消费奖励/ }
        }
      },
      {
        $group: {
          _id: null,
          total: { $sum: '$amount' }
        }
      }
    ]);
    const totalCredits = creditsResult.length > 0 ? creditsResult[0].total : 0;
    
    // 被邀请人总充值数（只记录一次，即每个被邀请人只计算一次首次充值）
    const refereesWithFirstPurchase = await PaymentOrder.aggregate([
      {
        $match: {
          payment_status: 'paid'
        }
      },
      {
        $lookup: {
          from: 'users',
          localField: 'user_id',
          foreignField: '_id',
          as: 'user'
        }
      },
      {
        $unwind: '$user'
      },
      {
        $match: {
          'user.referred_by': { $ne: null }
        }
      },
      {
        $sort: { paid_at: 1 }
      },
      {
        $group: {
          _id: '$user_id',
          firstPurchaseAmount: { $first: '$amount' },
          firstPurchaseDate: { $first: '$paid_at' }
        }
      },
      {
        $group: {
          _id: null,
          totalAmount: { $sum: '$firstPurchaseAmount' },
          count: { $sum: 1 }
        }
      }
    ]);
    const totalRechargeAmount = refereesWithFirstPurchase.length > 0 ? refereesWithFirstPurchase[0].totalAmount : 0;
    const totalRechargeCount = refereesWithFirstPurchase.length > 0 ? refereesWithFirstPurchase[0].count : 0;
    
    // 总注册数（仅统计填写了邀请码的注册用户，即被邀请注册的人数）
    const totalRegistrations = await User.countDocuments({
      referred_by: { $ne: null }
    });
    
    // 所有注册用户数（包括未填写邀请码的）
    const totalAllUsers = await User.countDocuments({});
    
    res.json({
      success: true,
      data: {
        totalInvites,           // 总邀请数（被邀请注册的人数）
        totalCredits,           // 总积分奖励
        totalRechargeAmount,    // 被邀请人总充值数（金额）
        totalRechargeCount,     // 被邀请人总充值数（人数）
        totalRegistrations,     // 总注册数（仅填写了邀请码的注册用户）
        totalAllUsers           // 所有注册用户数（包括未填写邀请码的）
      }
    });
  } catch (error) {
    console.error('Get referral overview error:', error);
    res.status(500).json({ success: false, message: '获取数据概览失败' });
  }
};

// 获取推广关系列表
exports.getReferralList = async (req, res) => {
  try {
    const { page = 1, limit = 20, search } = req.query;
    
    // 只获取有推广他人的用户（推广者）
    const query = { 'referral_stats.total_referrals': { $gt: 0 } };
    
    // 搜索功能
    if (search) {
      query.$or = [
        { username: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
        { referral_code: { $regex: search, $options: 'i' } }
      ];
    }
    
    const referrers = await User.find(query)
      .select('username phone referral_code referral_stats credits_balance created_at')
      .sort({ 'referral_stats.total_referrals': -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));
    
    // 获取每个推广者的统计信息
    const referrersWithStats = await Promise.all(
      referrers.map(async (referrer) => {
        // 获取总邀请数
        const totalInvites = await User.countDocuments({ referred_by: referrer._id });
        
        // 获取注册奖励总额（推广人注册奖励）
        const registerRewardsResult = await CreditRecord.aggregate([
          {
            $match: {
              user_id: referrer._id,
              type: { $in: ['bonus', 'referral_reward'] },
              'metadata.reward_type': 'register_referrer'
            }
          },
          {
            $group: {
              _id: null,
              total: { $sum: '$amount' }
            }
          }
        ]);
        const registerRewards = registerRewardsResult.length > 0 ? registerRewardsResult[0].total : 0;
        
        // 获取消费奖励总额（首次充值奖励）
        const purchaseRewardsResult = await CreditRecord.aggregate([
          {
            $match: {
              user_id: referrer._id,
              type: { $in: ['bonus', 'referral_reward'] },
              'metadata.reward_type': 'first_purchase'
            }
          },
          {
            $group: {
              _id: null,
              total: { $sum: '$amount' }
            }
          }
        ]);
        const purchaseRewards = purchaseRewardsResult.length > 0 ? purchaseRewardsResult[0].total : 0;
        
        // 总发放奖励
        const totalRewards = registerRewards + purchaseRewards;
        
        return {
          ...referrer.toObject(),
          totalInvites,           // 总邀请数
          registerRewards,       // 注册奖励总额
          purchaseRewards,       // 消费奖励总额
          totalRewards           // 总发放奖励
        };
      })
    );
    
    const total = await User.countDocuments(query);
    
    res.json({
      success: true,
      data: {
        items: referrersWithStats,
        total,
        page: parseInt(page),
        limit: parseInt(limit)
      }
    });
  } catch (error) {
    console.error('Get referral list error:', error);
    res.status(500).json({ success: false, message: '获取推广列表失败' });
  }
};

// 获取推广排行榜
exports.getTopReferrers = async (req, res) => {
  try {
    const { limit = 10 } = req.query;
    
    const topReferrers = await User.find({ 'referral_stats.total_referrals': { $gt: 0 } })
      .select('username phone referral_code referral_stats')
      .sort({ 'referral_stats.total_referrals': -1 })
      .limit(parseInt(limit));
    
    res.json({
      success: true,
      data: topReferrers
    });
  } catch (error) {
    res.status(500).json({ success: false, message: '获取排行榜失败' });
  }
};

// 获取用户推广详情
exports.getUserReferralDetail = async (req, res) => {
  try {
    const { userId } = req.params;
    
    const user = await User.findById(userId)
      .select('username phone referral_code referral_stats referred_by')
      .populate('referred_by', 'username phone');
    
    if (!user) {
      return res.status(404).json({ success: false, message: '用户不存在' });
    }
    
    // 获取该用户推广的用户列表
    const referees = await User.find({ referred_by: userId })
      .select('username phone created_at credits_balance')
      .sort({ created_at: -1 });
    
    // 获取推广积分记录
    const creditRecords = await CreditRecord.find({
      user_id: userId,
      type: { $in: ['bonus', 'referral_reward'] },
      description: { $regex: /推广|邀请/ }
    }).sort({ created_at: -1 }).limit(20);
    
    res.json({
      success: true,
      data: {
        user,
        referees,
        creditRecords
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: '获取用户详情失败' });
  }
};

// 删除推广关系
exports.deleteReferralRelation = async (req, res) => {
  try {
    const { userId } = req.params;
    
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: '用户不存在' });
    }
    
    if (!user.referred_by) {
      return res.status(400).json({ success: false, message: '该用户没有推广关系' });
    }
    
    // 获取推广者
    const referrer = await User.findById(user.referred_by);
    if (referrer) {
      // 更新推广者统计
      referrer.referral_stats.total_referrals = Math.max(0, referrer.referral_stats.total_referrals - 1);
      await referrer.save();
    }
    
    // 删除推广关系
    user.referred_by = null;
    await user.save();
    
    res.json({
      success: true,
      message: '推广关系已删除'
    });
  } catch (error) {
    res.status(500).json({ success: false, message: '删除推广关系失败' });
  }
};

// 获取邀请记录详细列表
exports.getInviteRecords = async (req, res) => {
  try {
    const { page = 1, limit = 20, search } = req.query;
    
    // 获取所有有推广关系的用户（被邀请人）
    let query = { referred_by: { $ne: null } };
    
    // 搜索功能
    if (search) {
      query.$or = [
        { username: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
      ];
    }
    
    const total = await User.countDocuments(query);
    
    // 获取被邀请人列表
    const referees = await User.find(query)
      .select('username phone referred_by created_at')
      .populate('referred_by', 'username phone referral_code')
      .sort({ created_at: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));
    
    // 获取每个被邀请人的奖励积分
    const recordsWithRewards = await Promise.all(
      referees.map(async (referee) => {
        if (!referee.referred_by || !referee.referred_by._id) {
          return null;
        }
        
        // 获取该被邀请人给邀请人带来的奖励积分
        // 查询条件：邀请人的积分记录，且与被邀请人相关的奖励
        const rewardRecords = await CreditRecord.find({
          user_id: referee.referred_by._id,
          type: { $in: ['bonus', 'referral_reward'] },
          $or: [
            { 'metadata.referee_id': referee._id.toString() },
            { 'metadata.referee_id': referee._id },
            { description: { $regex: referee.username || referee._id.toString() } }
          ]
        }).select('amount description created_at metadata');
        
        // 计算总奖励积分
        const totalReward = rewardRecords.reduce((sum, record) => sum + (record.amount || 0), 0);
        
        return {
          id: referee._id,
          referrer: {
            id: referee.referred_by._id,
            username: referee.referred_by.username || '未知',
            phone: referee.referred_by.phone || '-',
            referral_code: referee.referred_by.referral_code || '-'
          },
          referee: {
            id: referee._id,
            username: referee.username || '未知',
            phone: referee.phone || '-',
          },
          rewardCredits: totalReward,
          registerTime: referee.created_at
        };
      })
    );
    
    // 过滤掉null值
    const validRecords = recordsWithRewards.filter(record => record !== null);
    
    res.json({
      success: true,
      data: {
        items: validRecords,
        total,
        page: parseInt(page),
        limit: parseInt(limit)
      }
    });
  } catch (error) {
    console.error('Get invite records error:', error);
    res.status(500).json({ success: false, message: '获取邀请记录失败' });
  }
};

// 获取推广统计图表数据
exports.getChartData = async (req, res) => {
  try {
    const { days = 7 } = req.query;
    
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));
    startDate.setHours(0, 0, 0, 0);
    
    // 按日期聚合推广数据
    const dailyData = await User.aggregate([
      {
        $match: {
          referred_by: { $ne: null },
          created_at: { $gte: startDate }
        }
      },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$created_at' }
          },
          count: { $sum: 1 }
        }
      },
      {
        $sort: { _id: 1 }
      }
    ]);
    
    // 按日期聚合积分发放数据
    const dailyCredits = await CreditRecord.aggregate([
      {
        $match: {
          type: { $in: ['bonus', 'referral_reward'] },
          description: { $regex: /推广|邀请|注册奖励/ },
          created_at: { $gte: startDate }
        }
      },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$created_at' }
          },
          total: { $sum: '$amount' }
        }
      },
      {
        $sort: { _id: 1 }
      }
    ]);
    
    res.json({
      success: true,
      data: {
        referrals: dailyData,
        credits: dailyCredits
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: '获取图表数据失败' });
  }
};

