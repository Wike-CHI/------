const Joi = require('joi');

// 验证中间件
const validate = (schema, property = 'body') => {
  return (req, res, next) => {
    const target = property === 'query' ? req.query : property === 'params' ? req.params : req.body;
    
    // 对于 body 验证，先删除已废弃的字段（包括嵌套对象中的字段）
    // 但保留某些路由需要的 type 字段（如 adjustUserCredits）
    if (property === 'body' && target) {
      // 检查是否是 adjustUserCredits 路由（通过检查 URL 路径和请求体字段）
      const isAdjustCreditsRoute = (
        req.path && req.path.includes('/adjust-credits') ||
        (target.amount !== undefined && (target.type === 'add' || target.type === 'deduct'))
      );
      
      const removeDeprecatedFields = (obj) => {
        if (Array.isArray(obj)) {
          obj.forEach(item => {
            if (typeof item === 'object' && item !== null) {
              // 如果是 adjustCredits 路由，保留 type 字段
              if (!isAdjustCreditsRoute) {
                delete item.type;
              }
              delete item.category;
              removeDeprecatedFields(item);
            }
          });
        } else if (typeof obj === 'object' && obj !== null) {
          // 如果是 adjustCredits 路由，保留 type 字段
          if (!isAdjustCreditsRoute) {
            delete obj.type;
          }
          delete obj.category;
          Object.keys(obj).forEach(key => {
            if (typeof obj[key] === 'object' && obj[key] !== null) {
              removeDeprecatedFields(obj[key]);
            }
          });
        }
      };
      removeDeprecatedFields(target);
    }
    
    const { error, value } = schema.validate(target, { abortEarly: false, stripUnknown: true });

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.details.map((detail) => detail.message).join(', ')
      });
    }

    if (property === 'body') {
      req.body = value;
    } else if (property === 'query') {
      req.query = value;
    } else if (property === 'params') {
      req.params = value;
    }

    next();
  };
};

// 验证模式
const schemas = {
  // 已废弃：用户注册（遵循奥卡姆剃刀原则，仅保留手机号验证码注册）
  userRegister: Joi.object({
    phone: Joi.string().pattern(/^1[3-9]\d{9}$/).required(),
    username: Joi.string().min(3).max(30).required(),
    password: Joi.string().min(6).required()
  }),

  // 已废弃：用户登录（遵循奥卡姆剃刀原则，仅保留手机号验证码登录和微信登录）
  userLogin: Joi.object({
    phone: Joi.string().pattern(/^1[3-9]\d{9}$/),
    username: Joi.string().min(2).max(50),
    password: Joi.string().required()
  }).or('phone', 'username'),

  sendSMSCode: Joi.object({
    phone: Joi.string().pattern(/^1[3-9]\d{9}$/).required()
  }),

  phoneLogin: Joi.object({
    phone: Joi.string().pattern(/^1[3-9]\d{9}$/).required(),
    code: Joi.string().pattern(/^\d{6}$/).required(),
    username: Joi.string().min(2).max(50).optional(),
    referral_code: Joi.string().length(8).optional()
    // 移除 autoLogin 参数，统一使用 90 天有效期
  }),

  userUpdate: Joi.object({
    username: Joi.string().min(2).max(50).optional().allow(null, ''),
    phone: Joi.string().pattern(/^1[3-9]\d{9}$/).optional().allow(null, ''),
    wechat_nickname: Joi.string().max(50).optional().allow(null, ''),
    business_type: Joi.string().valid('个人', '个体工商户', '企业', '事业单位', '政府机关', '其他').optional().allow(null, ''),
    avatar_url: Joi.string().pattern(/^(https?:\/\/|\/)/).optional().allow(null, ''),
    is_active: Joi.boolean().optional().allow(null),
    // 🔒 已删除：role 字段已废弃，统一基于订阅状态判断
    // role: Joi.string().valid('user', 'premium').optional().allow(null, ''),
    credits_balance: Joi.number().min(0).optional().allow(null),
    subscription_start_date: Joi.string().optional().allow(null, ''),
    subscription_end_date: Joi.string().optional().allow(null, ''),
    // 明确禁止 type 和 category 字段（但保留 adjustUserCredits 需要的 type）
    type: Joi.any().forbidden(),
    category: Joi.any().forbidden()
  }).unknown(true),

  batchUserUpdate: Joi.object({
    user_ids: Joi.array().items(Joi.string()).min(1).required(),
    action: Joi.string().valid('activate', 'deactivate', 'update_role').required(),
    data: Joi.object({
      // 🔒 已删除：role 字段已废弃，统一基于订阅状态判断
      // role: Joi.string().valid('user', 'premium').optional()
    }).optional()
  }),

  adminLogin: Joi.object({
    username: Joi.string().optional(),
    password: Joi.string().optional(),
    phone: Joi.string().pattern(/^1[3-9]\d{9}$/).optional(),
    code: Joi.string().pattern(/^\d{6}$/).optional()
  }).or('username', 'phone'), // 至少提供用户名或手机号

  changePassword: Joi.object({
    currentPassword: Joi.string().required(),
    newPassword: Joi.string().min(6).required()
  }),



  // AI工具验证模式
  aiTool: Joi.object({
    identifier: Joi.string().max(60).optional(),  // 工具标识符
    name: Joi.string().required(),
    description: Joi.string().allow(null, '').optional(),  // 允许为空字符串或null
    // type 和 category 字段已删除，明确禁止这些字段
    type: Joi.any().forbidden(),  // 明确禁止 type 字段
    category: Joi.any().forbidden(),  // 明确禁止 category 字段
    icon: Joi.string().optional(),
    tags: Joi.array().items(Joi.string()).optional(),  // 标签数组
    nav_section: Joi.string().valid('product', 'material', 'video', 'ecommerce').optional(),  // 导航分类
    credit_cost: Joi.number().min(0).required(),
    enabled: Joi.boolean().optional(),
    maintenance_mode: Joi.boolean().optional(),
    config: Joi.object().optional(),
    metadata: Joi.object().optional(),
    prompt_template: Joi.string().max(2000).allow(null, '').optional(),
    negative_prompt: Joi.string().max(500).allow(null, '').optional(),
    current_prompt_version: Joi.number().min(1).optional(),
    api_endpoint: Joi.string().allow(null, '').optional(),
    api_key: Joi.string().allow(null, '').optional(),
    api_key_id: Joi.string().allow(null, '').optional()
  }),

  // 批量AI工具更新验证模式
  batchAIToolUpdate: Joi.object({
    tool_ids: Joi.array().items(Joi.string()).min(1).required(),
    action: Joi.string().valid('enable', 'disable', 'delete', 'update_category').required(),
    data: Joi.object().optional()
  }),

  // 订阅套餐验证模式
  subscriptionPlan: Joi.object({
    name: Joi.string().required(),
    description: Joi.string().required(),
    price: Joi.number().min(0).required(),
    duration_days: Joi.number().min(1).required(),
    benefits: Joi.object({
      monthly_credits: Joi.number().min(0).required(),
      // credit_expiry_days 已删除，积分有效期完全跟随订阅时长（subscription.end_date）
      // 简化：删除priority_processing、advanced_features等复杂字段
    }).unknown(true).required(),
    features: Joi.array().items(Joi.object({
      name: Joi.string().required(),
      description: Joi.string().required(),
      enabled: Joi.boolean().optional()
    }).unknown(true).allow(null)).optional().allow(null),
    limitations: Joi.object({
      daily_generation_limit: Joi.number().min(0).allow(null).optional(),
      monthly_generation_limit: Joi.number().min(0).allow(null).optional(),
      storage_limit: Joi.string().optional()
    }).unknown(true).optional(),
    active: Joi.boolean().optional(),
    sort_order: Joi.number().optional(),
    popular: Joi.boolean().optional(),
    trial_days: Joi.number().min(0).optional(),
    discount_percentage: Joi.number().min(0).max(100).optional(),
    original_price: Joi.number().min(0).allow(null).optional(),
    currency: Joi.string().valid('CNY', 'USD', 'EUR').optional(),
    billing_cycle: Joi.string().valid('monthly', 'yearly', 'one_time').optional(),
    auto_renewal: Joi.boolean().optional(),
    cancellation_policy: Joi.string().optional(),
    // 明确禁止 type 和 category 字段
    type: Joi.any().forbidden(),
    category: Joi.any().forbidden()
  }).unknown(true),

  // 创建订阅验证模式
  createSubscription: Joi.object({
    plan_id: Joi.string().required(),
    payment_method: Joi.string().valid('alipay', 'wechat', 'stripe', 'paypal', 'admin').required(),
    transaction_id: Joi.string().required(),
    auto_renew: Joi.boolean().optional()
  }),

  // 🔒 已删除：积分套餐验证模式已废弃，积分只通过订阅获得
  // creditPackage: Joi.object({ ... }),
  // purchaseCreditPackage: Joi.object({ ... }),

  // 续费订阅验证模式
  renewSubscription: Joi.object({
    payment_method: Joi.string().valid('alipay', 'wechat', 'stripe', 'paypal', 'admin').required(),
    transaction_id: Joi.string().required()
  }),

  // 批量更新订阅验证模式
  batchSubscriptionUpdate: Joi.object({
    subscription_ids: Joi.array().items(Joi.string()).min(1).required(),
    action: Joi.string().valid('cancel', 'pause', 'resume').required()
  }),

  // 调整积分验证模式（通用，用于 POST /credits/adjust 路由）
  adjustCredits: Joi.object({
    user_id: Joi.string().required(),  // 需要user_id，因为从请求体获取
    amount: Joi.number().min(0).required(),
    type: Joi.string().valid('add', 'deduct').required(),
    description: Joi.string().optional().allow(null, '')
  }),

  // 调整用户积分验证模式（用于 POST /users/:id/adjust-credits 路由）
  adjustUserCredits: Joi.object({
    // user_id 不需要，因为从 URL 参数中获取
    amount: Joi.number().min(0).required(),
    type: Joi.string().valid('add', 'deduct').required(),
    description: Joi.string().optional().allow(null, '')
  }),

  // 批量调整积分验证模式
  batchAdjustCredits: Joi.object({
    adjustments: Joi.array().items(Joi.object({
      user_id: Joi.string().required(),
      amount: Joi.number().required(),
      type: Joi.string().valid('add', 'deduct').required(),
      description: Joi.string().optional()
    })).min(1).required()
  }),

  // ID参数验证模式
  idParam: Joi.object({
    id: Joi.string().min(1).required() // 允许任何非空字符串，不强制MongoDB ObjectId格式
  }),

  // 分页验证模式
  pagination: Joi.object({
    page: Joi.number().min(1).optional(),
    limit: Joi.number().min(1).max(100).optional()
  }).unknown(true),

  aiGenerate: Joi.object({
    prompt: Joi.string().allow('', null).optional(), // 将提示词设置为可选
    options: Joi.object({
      resolution: Joi.string().valid('0.5k', '1080p', '2k').default('1080p'),
      n: Joi.number().integer().min(1).max(4).optional(), // 图片数量：支持1-4张（不同工具有不同限制，在路由层根据toolKey进一步验证）
      quantity: Joi.number().integer().min(1).max(4).optional(), // 向后兼容，支持1-4张
      mode: Joi.string().valid('fast', 'ultra').default('fast')
    }).default({}),
    metadata: Joi.object({
      toolId: Joi.string().optional(),
      hasMain: Joi.boolean().optional(),
      hasReference: Joi.boolean().optional()
    }).default({})
  }).unknown(true),

  generateHistoryQuery: Joi.object({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(50).default(20),
    toolId: Joi.string().optional(),
    status: Joi.string().valid('pending', 'processing', 'completed', 'failed', 'cancelled').optional(),
    days: Joi.number().integer().min(1).max(90).optional()
  }),

  generationIdParam: Joi.object({
    recordId: Joi.string().hex().length(24).required()
  })
};

module.exports = { validate, schemas };