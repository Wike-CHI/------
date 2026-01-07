/**
 * 用户查询和统计模块
 */

const User = require('../../models/User');
const CreditRecord = require('../../models/CreditRecord');
const Subscription = require('../../models/Subscription');
const AIGeneration = require('../../models/AIGeneration');
const AITool = require('../../models/AiTool');
const mongoose = require('mongoose');
const { normalizeUser } = require('../../middleware/dataNormalization');
const logger = require('../../utils/logger');
const { checkUserPermission } = require('./helpers');

// 获取用户积分记录
const getUserCreditRecords = async (req, res) => {
  try {
    const { id } = req.params;
    const { page = 1, limit = 10000, type = '', all = false } = req.query; // 默认limit改为10000，支持all参数
    
    // 检查权限
    const permissionCheck = checkUserPermission(req, id);
    if (!permissionCheck.allowed) {
      return res.status(permissionCheck.error.statusCode).json({
        success: false,
        message: '无权查看此用户的积分记录'
      });
    }

    const query = { user_id: id };
    if (type) {
      query.type = type;
    }

    let records, total;
    
    // 如果请求全部记录，不进行分页
    if (all === 'true' || parseInt(limit) >= 10000) {
      records = await CreditRecord.find(query)
        .sort({ created_at: -1 })
        .populate('user_id', 'username');
      total = records.length;
    } else {
      const skip = (page - 1) * limit;
      [records, total] = await Promise.all([
        CreditRecord.find(query)
          .sort({ created_at: -1 })
          .skip(skip)
          .limit(parseInt(limit))
          .populate('user_id', 'username'),
        CreditRecord.countDocuments(query)
      ]);
    }

    res.json({
      success: true,
      data: {
        records,
        pagination: {
          current_page: parseInt(page),
          total_pages: Math.ceil(total / (parseInt(limit) || 10000)),
          total_items: total,
          items_per_page: parseInt(limit) || total
        }
      }
    });
  } catch (error) {
    logger.error('Get user credit records error:', error);
    res.status(500).json({
      success: false,
      message: '获取积分记录失败'
    });
  }
};

// 获取用户生成历史
const getUserGenerations = async (req, res) => {
  try {
    const { id } = req.params;
    const { page = 1, limit = 20, status = '' } = req.query;
    
    // 检查权限
    const permissionCheck = checkUserPermission(req, id);
    if (!permissionCheck.allowed) {
      return res.status(permissionCheck.error.statusCode).json({
        success: false,
        message: '无权查看此用户的生成记录'
      });
    }

    const query = { user_id: id };
    if (status) {
      query.status = status;
    }

    const skip = (page - 1) * limit;
    
    const [generations, total] = await Promise.all([
      AIGeneration.find(query)
        .populate('tool_id', 'name type')
        .sort({ created_at: -1 })
        .skip(skip)
        .limit(parseInt(limit)),
      AIGeneration.countDocuments(query)
    ]);

    res.json({
      success: true,
      data: {
        generations,
        pagination: {
          current_page: parseInt(page),
          total_pages: Math.ceil(total / limit),
          total_items: total,
          items_per_page: parseInt(limit)
        }
      }
    });
  } catch (error) {
    logger.error('Get user generations error:', error);
    res.status(500).json({
      success: false,
      message: '获取生成记录失败'
    });
  }
};

// 获取用户统计信息
const getUserStats = async (req, res) => {
  try {
    const { days = 30 } = req.query;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));

    const stats = await User.aggregate([
      {
        $facet: {
          // 总用户数
          total: [
            { $count: "count" }
          ],
          // 移除活跃用户数统计：不再支持状态管理
          // 新注册用户（按天）
          newUsers: [
            {
              $match: {
                created_at: { $gte: startDate }
              }
            },
            {
              $group: {
                _id: {
                  $dateToString: {
                    format: "%Y-%m-%d",
                    date: "$created_at"
                  }
                },
                count: { $sum: 1 }
              }
            },
            { $sort: { "_id": 1 } }
          ],
          // 用户角色分布
          roleDistribution: [
            {
              $group: {
                _id: "$role",
                count: { $sum: 1 }
              }
            }
          ],
          // 积分分布
          creditDistribution: [
            {
              $bucket: {
                groupBy: "$credit_balance",
                boundaries: [0, 100, 500, 1000, 5000, 10000],
                default: "10000+",
                output: {
                  count: { $sum: 1 },
                  avg_credits: { $avg: "$credit_balance" }
                }
              }
            }
          ]
        }
      }
    ]);

    res.json({
      success: true,
      data: stats[0]
    });
  } catch (error) {
    logger.error('Get user stats error:', error);
    res.status(500).json({
      success: false,
      message: '获取用户统计失败'
    });
  }
};

// 获取用户订阅信息
const getUserSubscription = async (req, res) => {
  try {
    const { id } = req.params;
    
    // 检查权限
    const permissionCheck = checkUserPermission(req, id);
    if (!permissionCheck.allowed) {
      return res.status(permissionCheck.error.statusCode).json({
        success: false,
        message: '无权查看此用户的订阅信息'
      });
    }

    // 使用与 getUsers 相同的逻辑：获取最新的订阅记录（不限制状态）
    const latestSubscription = await Subscription.findOne({
      user_id: id
    })
      .populate('plan_id', 'name')
      .sort({ created_at: -1 });

    // 格式化订阅信息（与 getUsers 中的格式保持一致）
    let subscriptionData = null;
    if (latestSubscription) {
      subscriptionData = {
        start_date: latestSubscription.start_date,
        end_date: latestSubscription.end_date,
        status: latestSubscription.status,
        plan_name: latestSubscription.plan_id?.name || ''
      };
    }
    
    res.json({
      success: true,
      data: { subscription: subscriptionData }
    });
  } catch (error) {
    logger.error('Get user subscription error:', error);
    res.status(500).json({
      success: false,
      message: '获取订阅信息失败'
    });
  }
};

// 获取当前用户的订单记录（积分消耗记录）
const getUserOrders = async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    
    // 只获取消耗类型的积分记录（订单记录）
    const records = await CreditRecord.find({
      user_id: userId,
      type: 'consumption'
    })
      .sort({ created_at: -1 })
      .limit(100) // 限制返回最近100条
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

    // 格式化数据以匹配前端期望的格式
    const orders = records.map(record => {
      // 优先使用 populate 后的工具名称
      let toolName = '未知工具';
      
      if (record.metadata?.tool_id) {
        // 如果 tool_id 被正确 populate，使用 name 字段
        if (record.metadata.tool_id.name) {
          toolName = record.metadata.tool_id.name;
        } else if (record.metadata.tool_id.identifier) {
          // 如果 name 不存在，尝试从 identifier 映射到中文名称
          const identifierToName = {
            'white-background': '白底图',
            'pose-change': '模特换姿',
            'model-dress': '模特试衣',
            'fashion-design': '服装设计',
            'comic-illustration': '漫画插画',
            'style-to-sketch': '款生线稿',
            'fabric-tryon': '线稿生款',
            'print-design': '印花上稿',
            'pattern-extract': '印花提取',
            'ai-video': 'AI视频'
          };
          toolName = identifierToName[record.metadata.tool_id.identifier] || record.metadata.tool_id.identifier;
        }
      }
      
      // 如果 tool_id 没有被 populate 或为空，尝试从 description 中提取
      if (toolName === '未知工具' && record.description) {
        // 检查 description 是否包含工具标识符，如果是则映射
        const identifierToName = {
          'white-background': '白底图',
          'pose-change': '模特换姿',
          'model-dress': '模特试衣',
          'fashion-design': '服装设计',
          'comic-illustration': '漫画插画',
          'style-to-sketch': '款生线稿',
          'fabric-tryon': '线稿生款',
          'print-design': '印花上稿',
          'pattern-extract': '印花提取',
          'ai-video': 'AI视频'
        };
        
        // 检查 description 是否包含标识符（支持多种格式）
        for (const [identifier, name] of Object.entries(identifierToName)) {
          // 检查 description 是否包含标识符（支持 "white-background 生成扣减" 或 "white-background生成扣减" 等格式）
          if (record.description && (
            record.description.includes(identifier) || 
            record.description.toLowerCase().includes(identifier)
          )) {
            toolName = name;
            break;
          }
        }
        
        // 如果仍然没有找到，尝试从 description 中提取工具名称（去除"生成扣减"等后缀）
        if (toolName === '未知工具' && record.description) {
          // 尝试提取 description 中的工具名称部分
          const desc = record.description.trim();
          // 如果 description 格式是 "工具名称 生成扣减" 或 "工具名称生成扣减"
          if (desc.includes('生成')) {
            const namePart = desc.split('生成')[0].trim();
            if (namePart) {
              // 检查是否是已知的工具名称
              const knownNames = Object.values(identifierToName);
              if (knownNames.includes(namePart)) {
                toolName = namePart;
              } else {
                // 如果不是已知名称，但看起来像是工具名称，直接使用
                toolName = namePart;
              }
            }
          } else if (!desc.includes('消耗') && !desc.includes('扣减')) {
            // 如果 description 不包含"生成"、"消耗"、"扣减"，可能是工具名称
            toolName = desc;
          }
        }
      }
      
      const imageCount = record.metadata?.image_count || 1;
      
      return {
        id: record._id.toString(),
        project: `${toolName}生成-${imageCount}张`,
        credits: Math.abs(record.amount), // 消耗的积分（取绝对值）
        time: record.created_at.toLocaleString('zh-CN', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
        }).replace(/\//g, '-')
      };
    });

    res.json({
      success: true,
      data: orders
    });
  } catch (error) {
    logger.error('Get user orders error:', error);
    res.status(500).json({
      success: false,
      message: '获取订单记录失败'
    });
  }
};

// 获取当前用户的生成作品记录
const getUserWorks = async (req, res) => {
  try {
    const startTime = Date.now();
    const userId = req.user._id || req.user.id;
    
    // 计算7天前的时间（只返回7天内的可下载作品）
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    
    // 获取用户的生成记录（只返回7天内的已完成记录）
    // 使用复合索引优化查询：{ user_id: 1, status: 1, created_at: -1 }
    let generations = await AIGeneration.find({
      user_id: userId,
      status: 'completed',
      created_at: { $gte: sevenDaysAgo } // 只返回7天内的记录
    })
      .sort({ created_at: -1 })
      .limit(200) // 限制返回最近200条
      .lean();
    
    const queryTime = Date.now() - startTime;
    if (queryTime > 1000) {
      logger.warn(`[getUserWorks] 查询耗时 ${queryTime}ms，用户ID: ${userId}`);
    }
    
    // 手动 populate tool_id（如果 populate 失败，手动查询）
    const toolIds = generations
      .map(gen => gen.tool_id)
      .filter(id => id && mongoose.Types.ObjectId.isValid(id));
    
    const tools = toolIds.length > 0 
      ? await AITool.find({ _id: { $in: toolIds } }).select('name identifier').lean()
      : [];
    
    const toolMap = {};
    tools.forEach(tool => {
      toolMap[tool._id.toString()] = tool;
    });
    
    // 将工具信息添加到生成记录中
    generations = generations.map(gen => {
      if (gen.tool_id && toolMap[gen.tool_id.toString()]) {
        gen.tool_id = toolMap[gen.tool_id.toString()];
      }
      return gen;
    });

    // 格式化数据以匹配前端期望的格式
    const works = generations.map(gen => {
      const toolName = gen.tool_id?.name || gen.tool_key || '未知工具';
      const images = gen.output_data?.images || [];
      const firstImage = images[0] || {};
      
      // 统一获取图片URL：优先使用 public_url，其次使用 url
      // 注意：public_url 应该是相对路径（如 /generated/xxx.jpg），前端会自动拼接域名
      // 【重要】所有base64图片都应该被后端保存为文件，不应该直接返回base64字符串
      const getImageUrl = (img) => {
        if (!img) return '';
        
        // 优先使用 public_url（应该是相对路径）
        if (img.public_url) {
          // 如果 public_url 是完整URL（http/https），直接返回
          if (img.public_url.startsWith('http://') || img.public_url.startsWith('https://')) {
            return img.public_url;
          }
          // 如果是相对路径，直接返回（前端会拼接域名）
          if (img.public_url.startsWith('/')) {
            return img.public_url;
          }
          // 【警告】如果发现base64字符串，记录警告（理论上不应该出现）
          if (img.public_url.startsWith('data:image')) {
            logger.warn('[getUserWorks] 发现base64图片URL，应该已被保存为文件:', img.public_url.substring(0, 50) + '...');
            return img.public_url;
          }
          // 其他情况，添加前导斜杠
          return `/${img.public_url}`;
        }
        
        // 其次使用 url
        if (img.url) {
          // 如果 url 是完整URL，直接返回
          if (img.url.startsWith('http://') || img.url.startsWith('https://')) {
            return img.url;
          }
          // 如果是base64（理论上不应该出现），记录警告
          if (img.url.startsWith('data:image')) {
            logger.warn('[getUserWorks] 发现base64图片URL，应该已被保存为文件:', img.url.substring(0, 50) + '...');
            return img.url;
          }
          // 如果是相对路径，直接返回
          if (img.url.startsWith('/')) {
            return img.url;
          }
          // 其他情况，添加前导斜杠
          return `/${img.url}`;
        }
        
        return '';
      };
      
      const firstImageUrl = getImageUrl(firstImage);
      
      return {
        id: gen._id.toString(),
        name: `${toolName}-${gen._id.toString().slice(-6)}`,
        tool: toolName,
        image: firstImageUrl, // 统一使用 image 字段，前端会根据情况处理
        time: gen.created_at.toLocaleString('zh-CN', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
        }).replace(/\//g, '-'),
        status: gen.status === 'completed' ? '已完成' : '处理中',
        // 同时提供 images 数组以兼容旧版前端
        images: images.map(img => {
          const url = getImageUrl(img);
          return {
            public_url: url,
            url: url // 两个字段使用相同值，确保兼容性
          };
        })
      };
    });

    res.json({
      success: true,
      data: works
    });
  } catch (error) {
    logger.error('Get user works error:', error);
    res.status(500).json({
      success: false,
      message: '获取作品记录失败'
    });
  }
};

module.exports = {
  getUserCreditRecords,
  getUserGenerations,
  getUserStats,
  getUserSubscription,
  getUserOrders,
  getUserWorks
};

