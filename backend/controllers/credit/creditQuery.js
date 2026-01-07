/**
 * 积分记录查询模块
 */

const mongoose = require('mongoose');
const CreditRecord = require('../../models/CreditRecord');
const AITool = require('../../models/AiTool');
const logger = require('../../utils/logger');
const { normalizeUserId } = require('./helpers');

// 获取积分记录列表
const getCreditRecords = async (req, res) => {
  try {
    const { page = 1, limit = 20, type = '', all = false } = req.query;

    const rawUserId = req.userType === 'admin' && req.query.user_id
      ? req.query.user_id
      : req.user?._id;

    const userIdValidation = normalizeUserId(rawUserId);
    if (!userIdValidation.valid) {
      return res.status(userIdValidation.error.statusCode).json(userIdValidation.error);
    }

    const query = { user_id: userIdValidation.objectId };
    if (type) {
      query.type = type;
    }

    let records, total;
    
    // 如果请求全部记录，不进行分页
    if (all === 'true' || all === true || parseInt(limit) >= 10000) {
      records = await CreditRecord.find(query)
        .sort({ created_at: -1 });
      total = records.length;
    } else {
      const skip = (page - 1) * limit;
      [records, total] = await Promise.all([
        CreditRecord.find(query)
          .sort({ created_at: -1 })
          .skip(skip)
          .limit(parseInt(limit)),
        CreditRecord.countDocuments(query)
      ]);
    }

    res.json({
      success: true,
      data: {
        records,
        pagination: {
          current_page: parseInt(page),
          total_pages: Math.ceil(total / (parseInt(limit) || total)),
          total_items: total,
          items_per_page: parseInt(limit) || total
        }
      }
    });
  } catch (error) {
    logger.error('Get credit records error:', error);
    res.status(500).json({
      success: false,
      message: '获取积分记录失败'
    });
  }
};

// 导出积分记录
const exportCreditRecords = async (req, res) => {
  try {
    const records = await CreditRecord.find()
      .sort({ created_at: -1 })
      .populate('user_id', 'username');
    
    res.json({
      success: true,
      data: records
    });
  } catch (error) {
    logger.error('Export credit records error:', error);
    res.status(500).json({
      success: false,
      message: '导出积分记录失败'
    });
  }
};

// 获取积分交易记录（订单记录）- 管理员接口
const getCreditTransactions = async (req, res) => {
  try {
    const { page = 1, limit = 20, type = '', user_id = '' } = req.query;

    const query = {};
    
    // 如果指定了类型，只查询该类型
    if (type) {
      query.type = type;
    } else {
      // 默认只显示消耗类型的记录（订单记录）
      query.type = 'consumption';
    }
    
    // 排除修改套餐导致的积分变动记录
    // 这些记录的描述包含"订阅套餐积分调整"或"套餐积分调整"
    query.description = { 
      $not: { 
        $regex: /订阅套餐积分调整|套餐积分调整/ 
      } 
    };
    
    // 如果指定了用户ID，只查询该用户的记录
    if (user_id) {
      query.user_id = new mongoose.Types.ObjectId(user_id);
    }

    const skip = (page - 1) * limit;
    
    const [recordsData, total] = await Promise.all([
      CreditRecord.find(query)
        .populate('user_id', 'username wechat_nickname wechat_openid phone')
        .sort({ created_at: -1 })
        .skip(skip)
        .limit(parseInt(limit))
        .lean(), // 使用 lean() 提高性能
      CreditRecord.countDocuments(query)
    ]);
    
    // 手动 populate metadata.tool_id（Mongoose 不能直接 populate 嵌套字段）
    const toolIds = recordsData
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
    const records = recordsData.map(record => {
      if (record.metadata?.tool_id) {
        const toolId = record.metadata.tool_id.toString();
        if (toolMap[toolId]) {
          record.metadata.tool_id = toolMap[toolId];
        }
      }
      return record;
    });

    // 格式化数据
    const transactions = records.map(record => {
      const user = record.user_id;
      const tool = record.metadata?.tool_id;
      const toolName = tool?.name || record.description || '未知工具';
      const imageCount = record.metadata?.image_count || 1;
      
      return {
        _id: record._id,
        id: record._id.toString(),
        user: {
          _id: user?._id,
          username: user?.username || user?.wechat_nickname || '-',
          wechat_nickname: user?.wechat_nickname || null,
          wechat_openid: user?.wechat_openid || null,
          phone: user?.phone
        },
        type: record.type,
        amount: Math.abs(record.amount),
        balance: record.balance_after,
        description: record.description || `${toolName}生成-${imageCount}张`,
        tool_name: toolName,
        image_count: imageCount,
        created_at: record.created_at,
        createdAt: record.created_at,
        metadata: record.metadata
      };
    });

    res.json({
      success: true,
      data: {
        transactions,
        pagination: {
          current_page: parseInt(page),
          total_pages: Math.ceil(total / limit),
          total_items: total,
          items_per_page: parseInt(limit)
        }
      }
    });
  } catch (error) {
    logger.error('Get credit transactions error:', error);
    res.status(500).json({
      success: false,
      message: '获取交易记录失败'
    });
  }
};

module.exports = {
  getCreditRecords,
  exportCreditRecords,
  getCreditTransactions
};

