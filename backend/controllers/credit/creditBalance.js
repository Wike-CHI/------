/**
 * 积分余额和流水模块
 */

const mongoose = require('mongoose');
const CreditRecord = require('../../models/CreditRecord');
const AITool = require('../../models/AiTool');
const User = require('../../models/User');
const logger = require('../../utils/logger');

// 获取积分余额
const getCreditBalance = async (req, res) => {
  // 用户配额禁用缓存
  res.set('Cache-Control', 'no-store');
  try {
    const targetUserId = req.userType === 'admin' && req.query.user_id
      ? req.query.user_id
      : req.user._id;

    if (!mongoose.Types.ObjectId.isValid(targetUserId)) {
      return res.status(400).json({
        success: false,
        message: '无效的用户ID'
      });
    }

    const user = await User.findById(targetUserId).select('credits_balance username');
    if (!user) {
      return res.status(404).json({
        success: false,
        message: '用户不存在'
      });
    }

    res.json({
      success: true,
      data: {
        user_id: user._id,
        username: user.username,
        credits_balance: user.credits_balance
      }
    });
  } catch (error) {
    logger.error('Get credit balance error:', error);
    res.status(500).json({
      success: false,
      message: '获取积分余额失败'
    });
  }
};

// 获取所有用户积分流水（订单流水页面）- 管理员接口，支持搜索
const getAllCreditFlows = async (req, res) => {
  try {
    const { 
      page = 1, 
      limit = 20, 
      type = '',           // 交易类型筛选
      search = '',         // 搜索关键词（用户名、手机号、微信ID、描述）
      startDate = '',      // 开始日期
      endDate = ''         // 结束日期
    } = req.query;

    const query = {};
    
    // 如果指定了类型，只查询该类型
    if (type) {
      query.type = type;
    }
    
    // 排除修改套餐导致的积分变动记录
    // 这些记录的描述包含"订阅套餐积分调整"或"套餐积分调整"
    query.description = { 
      $not: { 
        $regex: /订阅套餐积分调整|套餐积分调整/ 
      } 
    };
    
    // 日期范围筛选
    if (startDate || endDate) {
      query.created_at = {};
      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        query.created_at.$gte = start;
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.created_at.$lte = end;
      }
    }

    // 先查询符合条件的记录，然后populate用户信息，再在内存中过滤搜索关键词
    const skip = (page - 1) * limit;
    
    let records = await CreditRecord.find(query)
      .populate('user_id', 'username wechat_nickname wechat_openid phone')
      .sort({ created_at: -1 })
      .lean(); // 使用 lean() 提高性能
    
    // 手动 populate metadata.tool_id（Mongoose 不能直接 populate 嵌套字段）
    const toolIds = records
      .map(r => r.metadata?.tool_id)
      .filter(id => id && mongoose.Types.ObjectId.isValid(id));
    
    const tools = toolIds.length > 0 
      ? await AITool.find({ _id: { $in: toolIds } }).select('name identifier').lean()
      : [];
    
    const toolMap = {};
    tools.forEach(tool => {
      toolMap[tool._id.toString()] = tool;
    });
    
    // 将工具信息添加到记录中
    records.forEach(record => {
      if (record.metadata?.tool_id) {
        const toolId = record.metadata.tool_id.toString();
        if (toolMap[toolId]) {
          record.metadata.tool_id = toolMap[toolId];
        }
      }
    });

    // 搜索关键词过滤（用户名、手机号、微信ID、描述）
    if (search && search.trim()) {
      const searchLower = search.toLowerCase().trim();
      records = records.filter(record => {
        const user = record.user_id;
        const username = user?.username?.toLowerCase() || '';
        const phone = user?.phone?.toLowerCase() || '';
        const wechatNickname = user?.wechat_nickname?.toLowerCase() || '';
        const description = record.description?.toLowerCase() || '';
        
        return username.includes(searchLower) ||
               phone.includes(searchLower) ||
               wechatNickname.includes(searchLower) ||
               description.includes(searchLower);
      });
    }

    const total = records.length;
    
    // 分页处理
    const paginatedRecords = records.slice(skip, skip + parseInt(limit));

    // 格式化数据
    const flows = paginatedRecords.map(record => {
      const user = record.user_id;
      const tool = record.metadata?.tool_id;
      
      // 判断是获得还是消耗
      // 如果是冻结操作（amount为0且metadata.is_freeze为true），不算扣除
      const isFreeze = record.amount === 0 && record.metadata?.is_freeze === true;
      // 如果是解冻操作（amount为0且metadata.is_unfreeze为true），不算增加
      const isUnfreeze = record.amount === 0 && record.metadata?.is_unfreeze === true;
      const isEarn = record.amount > 0 && !isFreeze && !isUnfreeze;
      
      return {
        _id: record._id,
        id: record._id.toString(),
        user_id: user?._id,
        user: {
          _id: user?._id,
          username: user?.username || '-',
          phone: user?.phone || '-',
          wechat_nickname: user?.wechat_nickname || null,
          wechat_openid: user?.wechat_openid || null,
        },
        type: record.type,
        amount: Math.abs(record.amount),
        amountRaw: record.amount,  // 原始值，带正负号
        isEarn: isEarn,            // 是否是获得
        isFreeze: isFreeze,         // 是否是冻结操作（不扣除，只是状态变化）
        isUnfreeze: isUnfreeze,     // 是否是解冻操作（不增加，只是状态变化）
        balance_before: record.balance_before,
        balance_after: record.balance_after,
        description: record.description || '',
        tool_name: tool?.name || '',
        created_at: record.created_at,
        metadata: record.metadata
      };
    });

    res.json({
      success: true,
      data: {
        flows,
        pagination: {
          current_page: parseInt(page),
          total_pages: Math.ceil(total / parseInt(limit)),
          total_items: total,
          items_per_page: parseInt(limit)
        }
      }
    });
  } catch (error) {
    logger.error('Get all credit flows error:', error);
    res.status(500).json({
      success: false,
      message: '获取积分流水失败'
    });
  }
};

module.exports = {
  getCreditBalance,
  getAllCreditFlows
};

