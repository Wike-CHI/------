const User = require('../models/User');
const CreditRecord = require('../models/CreditRecord');

// 获取当前用户的推广码（简化接口）
exports.getMyReferralCode = async (req, res) => {
  try {
    const userId = req.user.id || req.user._id;
    let user = await User.findById(userId).select('referral_code');
    
    if (!user) {
      return res.status(404).json({ success: false, message: '用户不存在' });
    }
    
    // 如果用户还没有推广码，生成一个
    if (!user.referral_code) {
      user.referral_code = await User.generateReferralCode();
      await user.save();
    }
    
    res.json({
      success: true,
      data: {
        referralCode: user.referral_code,
        code: user.referral_code  // 兼容不同的字段名
      }
    });
  } catch (error) {
    console.error('获取推广码失败:', error);
    res.status(500).json({ success: false, message: '获取推广码失败' });
  }
};

// 获取用户推广数据
exports.getUserReferralData = async (req, res) => {
  try {
    // 优先使用路由参数，如果没有则使用认证用户ID
    const userId = req.params.userId || req.user.id || req.user._id;
    
    if (!userId) {
      return res.status(400).json({ success: false, message: '用户ID不能为空' });
    }
    
    const user = await User.findById(userId).select('referral_code referral_stats');
    
    if (!user) {
      return res.status(404).json({ success: false, message: '用户不存在' });
    }
    
    // 确保 stats 对象存在且包含必需的字段
    const stats = {
      total_referrals: user.referral_stats?.total_referrals || 0,
      total_earnings: user.referral_stats?.total_earnings || 0
    };
    
    res.json({
      success: true,
      data: {
        referral_code: user.referral_code || null,
        stats: stats
      }
    });
  } catch (error) {
    console.error('获取用户推广数据失败:', error);
    res.status(500).json({ success: false, message: '获取推广数据失败', error: error.message });
  }
};

// 获取推广列表
exports.getReferralList = async (req, res) => {
  try {
    const userId = req.user.id || req.user._id;
    const { page = 1, limit = 20 } = req.query;
    
    const referrals = await User.find({ referred_by: userId })
      .select('username avatar created_at')
      .sort({ created_at: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));
    
    const total = await User.countDocuments({ referred_by: userId });
    
    res.json({
      success: true,
      data: {
        items: referrals,
        total,
        page: parseInt(page),
        limit: parseInt(limit)
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: '获取推广列表失败' });
  }
};

// 获取推广积分记录
exports.getReferralCredits = async (req, res) => {
  try {
    const userId = req.user.id || req.user._id;
    const { page = 1, limit = 20 } = req.query;
    
    const records = await CreditRecord.find({
      user_id: userId,
      type: { $in: ['bonus', 'referral_reward'] },
      description: { $regex: /推广|邀请|注册奖励/ }
    })
      .sort({ created_at: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));
    
    const total = await CreditRecord.countDocuments({
      user_id: userId,
      type: { $in: ['bonus', 'referral_reward'] },
      description: { $regex: /推广|邀请|注册奖励/ }
    });
    
    res.json({
      success: true,
      data: {
        items: records,
        total,
        page: parseInt(page),
        limit: parseInt(limit)
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: '获取积分记录失败' });
  }
};

// 验证推广码
exports.validateCode = async (req, res) => {
  try {
    const { code } = req.body;
    
    if (!code) {
      return res.status(400).json({ success: false, message: '推广码不能为空' });
    }
    
    const user = await User.findOne({ referral_code: code }).select('username avatar');
    
    if (!user) {
      return res.json({ success: false, valid: false, message: '推广码无效' });
    }
    
    res.json({
      success: true,
      valid: true,
      referrer: {
        username: user.username,
        avatar: user.avatar
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: '验证推广码失败' });
  }
};

