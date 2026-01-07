const CreditPackage = require('../models/CreditPackage');
const User = require('../models/User');
const CreditRecord = require('../models/CreditRecord');
// 🔒 已删除：不再需要 Subscription，积分套餐对所有用户开放

// 获取积分套餐列表（所有用户都可以查看和购买）
const getCreditPackages = async (req, res) => {
  try {
    // 管理员可以看到所有积分套餐（包括未启用的），普通用户只能看到启用的
    const isAdmin = req.userType === 'admin';
    const query = isAdmin ? {} : { active: true };
    
    const packages = await CreditPackage.find(query).sort({ sort_order: 1, price: 1 });

    // 🔒 修复：所有用户都可以购买积分套餐，不需要订阅限制
      res.json({
        success: true,
        data: {
          packages,
        notice: null // 不再显示订阅限制提示
        }
      });
  } catch (error) {
    console.error('Get credit packages error:', error);
    res.status(500).json({
      success: false,
      message: '获取积分套餐失败'
    });
  }
};

// 管理员创建积分套餐
const createCreditPackage = async (req, res) => {
  try {
    const packageData = req.body;
    
    const creditPackage = new CreditPackage(packageData);
    await creditPackage.save();

    res.status(201).json({
      success: true,
      message: '积分套餐创建成功',
      data: { package: creditPackage }
    });
  } catch (error) {
    console.error('Create credit package error:', error);
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        message: '数据验证失败',
        errors: Object.values(error.errors).map(err => err.message)
      });
    }
    res.status(500).json({
      success: false,
      message: '创建积分套餐失败'
    });
  }
};

// 管理员更新积分套餐
const updateCreditPackage = async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = req.body;

    const creditPackage = await CreditPackage.findByIdAndUpdate(
      id,
      { $set: updateData },
      { new: true, runValidators: true }
    );

    if (!creditPackage) {
      return res.status(404).json({
        success: false,
        message: '积分套餐不存在'
      });
    }

    res.json({
      success: true,
      message: '积分套餐更新成功',
      data: { package: creditPackage }
    });
  } catch (error) {
    console.error('Update credit package error:', error);
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        message: '数据验证失败',
        errors: Object.values(error.errors).map(err => err.message)
      });
    }
    res.status(500).json({
      success: false,
      message: '更新积分套餐失败'
    });
  }
};

// 管理员删除积分套餐
const deleteCreditPackage = async (req, res) => {
  try {
    const { id } = req.params;

    const creditPackage = await CreditPackage.findByIdAndDelete(id);
    if (!creditPackage) {
      return res.status(404).json({
        success: false,
        message: '积分套餐不存在'
      });
    }

    res.json({
      success: true,
      message: '积分套餐删除成功'
    });
  } catch (error) {
    console.error('Delete credit package error:', error);
    res.status(500).json({
      success: false,
      message: '删除积分套餐失败'
    });
  }
};

// 购买积分套餐（所有用户都可以购买，不需要订阅限制）
const purchaseCreditPackage = async (req, res) => {
  try {
    const { package_id, payment_method, transaction_id } = req.body;
    const userId = req.userType === 'admin' ? req.user.id : req.user._id;

    console.log('📦 开始购买积分套餐:', { userId, package_id, payment_method });

    // 🔒 修复：已删除订阅限制，所有用户都可以购买积分套餐
    // 积分套餐是独立的购买行为，与订阅无关

    // 2. 获取积分套餐信息
    const creditPackage = await CreditPackage.findById(package_id);
    
    if (!creditPackage) {
      console.log('❌ 积分套餐不存在:', package_id);
      return res.status(404).json({
        success: false,
        error: 'PACKAGE_NOT_FOUND',
        message: '积分套餐不存在',
        details: { package_id }
      });
    }

    if (!creditPackage.active) {
      console.log('❌ 积分套餐已停用:', package_id);
      return res.status(400).json({
        success: false,
        error: 'PACKAGE_INACTIVE',
        message: '该积分套餐已停用，无法购买',
        details: { 
          package_id, 
          package_name: creditPackage.name 
        }
      });
    }

    console.log('✅ 积分套餐信息:', {
      name: creditPackage.name,
      credits: creditPackage.credits,
      bonus_credits: creditPackage.bonus_credits,
      price: creditPackage.price
    });

    // 3. 获取用户信息
    const user = await User.findById(userId);
    
    if (!user) {
      console.log('❌ 用户不存在:', userId);
      return res.status(404).json({
        success: false,
        error: 'USER_NOT_FOUND',
        message: '用户不存在',
        details: { user_id: userId }
      });
    }

    // 4. 计算总积分（基础积分 + 奖励积分）
    const totalCredits = creditPackage.credits + (creditPackage.bonus_credits || 0);
    console.log('🎁 获得积分:', {
      base_credits: creditPackage.credits,
      bonus_credits: creditPackage.bonus_credits || 0,
      total_credits: totalCredits
    });

    // 5. 使用新的积分系统发放奖励积分（积分套餐是永久积分）
    const CreditService = require('../services/creditService');
    let creditRecord = null;
    
    if (totalCredits > 0) {
      try {
        // 积分套餐购买获得的是永久奖励积分
        const userCredit = await CreditService.grantRewardCredits(
          userId,
          totalCredits,
          {
            description: `购买积分套餐: ${creditPackage.name}`,
            metadata: {
              credit_package_id: creditPackage._id,
              package_name: creditPackage.name,
              base_credits: creditPackage.credits,
              bonus_credits: creditPackage.bonus_credits || 0,
              payment_method,
              transaction_id,
              purchase_time: new Date()
            }
          }
        );
        
        // 获取最新的 CreditRecord（由 grantRewardCredits 创建）
        creditRecord = await CreditRecord.findOne({
          user_id: userId,
          'metadata.credit_package_id': creditPackage._id
        }).sort({ created_at: -1 });
        
        console.log('✅ 积分套餐购买积分发放成功:', {
          userId,
          creditsAdded: totalCredits,
          userCreditId: userCredit._id
        });
      } catch (creditError) {
        console.error('❌ 积分套餐购买积分发放失败:', creditError);
        throw new Error('积分发放失败: ' + creditError.message);
      }
    }
    
    // 获取更新后的用户信息
    const updatedUser = await User.findById(userId);
    const balanceAfter = updatedUser.credits_balance;

    console.log('✅ 积分购买成功:', {
      user_id: userId,
      package_name: creditPackage.name,
      total_credits: totalCredits,
      new_balance: balanceAfter
    });

    // 8. 返回成功响应
    res.status(201).json({
      success: true,
      message: `积分购买成功！获得 ${totalCredits} 积分（基础 ${creditPackage.credits} + 奖励 ${creditPackage.bonus_credits || 0}）`,
      data: {
        user: {
          id: updatedUser._id,
          username: updatedUser.username,
          credits_balance: balanceAfter
        },
        credit_record: {
          id: creditRecord._id,
          amount: totalCredits,
          type: 'recharge',
          created_at: creditRecord.created_at
        },
        package: {
          id: creditPackage._id,
          name: creditPackage.name,
          credits: creditPackage.credits,
          bonus_credits: creditPackage.bonus_credits || 0
        },
        purchased_credits: totalCredits
      }
    });
  } catch (error) {
    console.error('❌ 购买积分套餐失败:', error);
    
    // 详细的错误信息
    let errorMessage = '购买积分套餐失败';
    let errorCode = 'PURCHASE_ERROR';
    let errorDetails = null;

    if (error.name === 'ValidationError') {
      errorMessage = '数据验证失败';
      errorCode = 'VALIDATION_ERROR';
      errorDetails = Object.values(error.errors || {}).map(err => ({
        field: err.path,
        message: err.message
      }));
    } else if (error.name === 'CastError') {
      errorMessage = '无效的ID格式';
      errorCode = 'INVALID_ID';
      errorDetails = { field: error.path, value: error.value };
    } else {
      errorDetails = {
        error_type: error.name || 'Unknown',
        error_message: error.message
      };
    }

    res.status(500).json({
      success: false,
      error: errorCode,
      message: errorMessage,
      details: errorDetails
    });
  }
};

module.exports = {
  getCreditPackages,
  createCreditPackage,
  updateCreditPackage,
  deleteCreditPackage,
  purchaseCreditPackage
};