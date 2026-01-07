/**
 * 数据标准化中间件
 * 统一处理前后端数据格式和类型转换
 * 解决数据类型不一致问题
 * 
 * 创建人: AI助手
 * 日期: 2025-11-17
 */

const mongoose = require('mongoose');

/**
 * 统一API响应格式
 */
const buildApiResponse = (success, data = null, message = '', error = null, meta = null) => {
  const response = {
    success,
    timestamp: new Date().toISOString()
  };

  if (success) {
    if (data !== null) response.data = data;
    if (message) response.message = message;
    if (meta) response.meta = meta;
  } else {
    response.error = error || { message: message || '操作失败' };
    if (message) response.message = message;
  }

  return response;
};

/**
 * 标准化ID字段 - MongoDB _id 转换为 id
 */
const normalizeId = (doc) => {
  if (!doc) return null;
  if (doc._id) {
    return {
      id: doc._id.toString(),
      _id: doc._id
    };
  }
  return doc;
};

/**
 * 标准化用户数据
 */
const normalizeUser = (user) => {
  if (!user) return null;
  
  const userObj = user.toObject ? user.toObject() : user;
  const normalized = normalizeId(userObj);
  
  return {
    ...normalized,
    // 确保字段名称一致性
    username: userObj.username || '',
    phone: userObj.phone || null,
    avatar: userObj.avatar || null,
    avatar_url: userObj.avatar || null, // 保持响应字段名为 avatar_url (前端兼容)
    gender: userObj.gender || '未知',
    credits_balance: Number(userObj.credits_balance) || 0,
    role: userObj.role || 'user',
    is_active: userObj.is_active !== undefined ? Boolean(userObj.is_active) : true,
    last_login: userObj.last_login || null,
    // 微信唯一标识（OpenID）：必须返回，即使为 null 或空字符串，用于判断是否绑定微信
    wechat_openid: (userObj.wechat_openid && typeof userObj.wechat_openid === 'string' && userObj.wechat_openid.trim()) || null,
    wechat_unionid: (userObj.wechat_unionid && typeof userObj.wechat_unionid === 'string' && userObj.wechat_unionid.trim()) || null, // 微信unionid
    wechat_nickname: (userObj.wechat_nickname && typeof userObj.wechat_nickname === 'string' && userObj.wechat_nickname.trim()) || null, // 微信昵称
    business_type: userObj.business_type || null,
    created_at: userObj.created_at || null,
    updated_at: userObj.updated_at || null,
    referral_code: userObj.referral_code || null,
  };
};

/**
 * 标准化订阅套餐数据
 */
const normalizeSubscriptionPlan = (plan) => {
  if (!plan) return null;
  
  const planObj = plan.toObject ? plan.toObject() : plan;
  const normalized = normalizeId(planObj);
  
  // 确保 sales_count 被正确提取（可能来自聚合查询的结果）
  const salesCount = planObj.sales_count !== undefined 
    ? Number(planObj.sales_count) || 0
    : (normalized.sales_count !== undefined ? Number(normalized.sales_count) || 0 : 0);
  
  return {
    ...normalized,
    name: planObj.name || '',
    description: planObj.description || '',
    price: Number(planObj.price) || 0,
    duration_days: Number(planObj.duration_days) || 30,
    benefits: {
      monthly_credits: Number(planObj.benefits?.monthly_credits) || 0,
      // credit_expiry_days 已删除，积分有效期完全跟随订阅时长（subscription.end_date）
      priority_processing: Boolean(planObj.benefits?.priority_processing),
      advanced_features: Boolean(planObj.benefits?.advanced_features),
      support_level: planObj.benefits?.support_level || 'basic',
      ...(planObj.benefits || {})
    },
    features: Array.isArray(planObj.features) ? planObj.features : [],
    yearly_benefits: planObj.yearly_benefits || null,
    is_yearly: Boolean(planObj.is_yearly),
    yearly_price: planObj.yearly_price ? Number(planObj.yearly_price) : null,
    limitations: planObj.limitations || null,
    active: planObj.active !== undefined ? Boolean(planObj.active) : true,
    sort_order: Number(planObj.sort_order) || 0,
    popular: Boolean(planObj.popular),
    trial_days: Number(planObj.trial_days) || 0,
    discount_percentage: Number(planObj.discount_percentage) || 0,
    original_price: planObj.original_price ? Number(planObj.original_price) : null,
    actual_price: planObj.actual_price ? Number(planObj.actual_price) : Number(planObj.price),
    savings: planObj.savings ? Number(planObj.savings) : null,
    currency: planObj.currency || 'CNY',
    billing_cycle: planObj.billing_cycle || 'monthly',
    auto_renewal: planObj.auto_renewal !== undefined ? Boolean(planObj.auto_renewal) : true,
    cancellation_policy: planObj.cancellation_policy || '',
    sales_count: salesCount,
    created_at: planObj.created_at || null,
    updated_at: planObj.updated_at || null
  };
};

/**
 * 🔒 已删除：标准化积分套餐数据已废弃，积分只通过订阅获得
 */
// const normalizeCreditPackage = (pkg) => {
//   if (!pkg) return null;
//   
//   const pkgObj = pkg.toObject ? pkg.toObject() : pkg;
//   const normalized = normalizeId(pkgObj);
//   
//   return {
//     ...normalized,
//     name: pkgObj.name || '',
//     description: pkgObj.description || '',
//     credits: Number(pkgObj.credits) || 0,
//     price: Number(pkgObj.price) || 0,
//     bonus_credits: Number(pkgObj.bonus_credits) || 0,
//     total_credits: Number(pkgObj.total_credits) || (Number(pkgObj.credits) + Number(pkgObj.bonus_credits || 0)),
//     price_per_credit: pkgObj.price_per_credit ? Number(pkgObj.price_per_credit) : null,
//     active: pkgObj.active !== undefined ? Boolean(pkgObj.active) : true,
//     sort_order: Number(pkgObj.sort_order) || 0,
//     popular: Boolean(pkgObj.popular),
//     created_at: pkgObj.created_at || null,
//     updated_at: pkgObj.updated_at || null
//   };
// };

/**
 * 标准化订阅数据
 */
const normalizeSubscription = (subscription) => {
  if (!subscription) return null;
  
  const subObj = subscription.toObject ? subscription.toObject() : subscription;
  
  // 确保有有效的 id
  if (!subObj._id && !subObj.id) {
    console.warn('订阅对象缺少 id 字段:', subObj);
    return null;
  }
  
  const normalized = normalizeId(subObj);
  
  // 确保 id 字段存在
  if (!normalized.id && !normalized._id) {
    console.warn('标准化后的订阅对象仍然缺少 id 字段:', normalized);
    return null;
  }
  
  // 处理 plan_id：如果是对象（populate 后的结果），提取 _id；如果是字符串或 ObjectId，转换为字符串
  let planId = null;
  if (subObj.plan_id) {
    if (typeof subObj.plan_id === 'object' && subObj.plan_id._id) {
      // populate 后的对象，提取 _id
      planId = subObj.plan_id._id.toString ? subObj.plan_id._id.toString() : String(subObj.plan_id._id);
    } else if (subObj.plan_id.toString) {
      // ObjectId 对象
      planId = subObj.plan_id.toString();
    } else {
      // 字符串或其他类型
      planId = String(subObj.plan_id);
    }
  }

  // 处理 user_id：确保转换为字符串
  let userId = null;
  if (subObj.user_id) {
    if (typeof subObj.user_id === 'object' && subObj.user_id._id) {
      userId = subObj.user_id._id.toString ? subObj.user_id._id.toString() : String(subObj.user_id._id);
    } else if (subObj.user_id.toString) {
      userId = subObj.user_id.toString();
    } else {
      userId = String(subObj.user_id);
    }
  }

  return {
    ...normalized,
    id: normalized.id || normalized._id, // 确保 id 字段存在
    user_id: userId,
    plan_id: planId,
    start_date: subObj.start_date || null,
    end_date: subObj.end_date || null,
    renewal_date: subObj.renewal_date || null,
    trial_end_date: subObj.trial_end_date || null,
    cancelled_at: subObj.cancelled_at || null,
    status: subObj.status || 'active',
    auto_renewal: Boolean(subObj.auto_renewal),
    amount_paid: Number(subObj.amount_paid) || 0,
    payment_amount: Number(subObj.payment_amount || subObj.amount_paid) || 0,
    currency: subObj.currency || 'CNY',
    payment_method: subObj.payment_method || '',
    transaction_id: subObj.transaction_id || '',
    credits_granted: Number(subObj.credits_granted) || 0,
    credits_used: Number(subObj.credits_used) || 0,
    granted_credits: Number(subObj.credits_granted) || 0,
    is_yearly_member: Boolean(subObj.is_yearly_member),
    yearly_credits_granted: Number(subObj.yearly_credits_granted) || 0,
    usage_stats: subObj.usage_stats || null,
    cancellation_reason: subObj.cancellation_reason || null,
    metadata: subObj.metadata || null,
    created_at: subObj.created_at || null,
    updated_at: subObj.updated_at || null
  };
};

/**
 * 批量标准化数组
 */
const normalizeArray = (items, normalizer) => {
  if (!Array.isArray(items)) return [];
  return items.map(item => normalizer(item)).filter(Boolean);
};

/**
 * 标准化分页数据
 */
const normalizePagination = (data, page, limit, total) => {
  return {
    data: normalizeArray(data, (item) => {
      // 根据数据类型自动选择标准化函数
      if (item.constructor.modelName) {
        switch (item.constructor.modelName) {
          case 'User': return normalizeUser(item);
          case 'SubscriptionPlan': return normalizeSubscriptionPlan(item);
          // 🔒 已删除：CreditPackage 已废弃
          // case 'CreditPackage': return normalizeCreditPackage(item);
          case 'Subscription': return normalizeSubscription(item);
          default: return normalizeId(item);
        }
      }
      return item;
    }),
    pagination: {
      current_page: Number(page) || 1,
      per_page: Number(limit) || 20,
      total: Number(total) || 0,
      total_pages: Math.ceil((Number(total) || 0) / (Number(limit) || 20))
    }
  };
};

/**
 * Express中间件 - 标准化API响应
 */
const responseMiddleware = (req, res, next) => {
  // 保存原始的res.json方法
  const originalJson = res.json;
  
  // 重写res.json方法
  res.json = function(data) {
    // 如果已经是标准化格式，直接返回
    if (data && typeof data === 'object' && data.hasOwnProperty('success')) {
      return originalJson.call(this, data);
    }
    
    // 否则包装成标准格式
    const standardResponse = buildApiResponse(true, data);
    return originalJson.call(this, standardResponse);
  };
  
  // 添加标准化成功响应方法
  res.success = function(data, message = '', meta = null) {
    const response = buildApiResponse(true, data, message, null, meta);
    return originalJson.call(this, response);
  };
  
  // 添加标准化错误响应方法
  res.error = function(message = '', error = null, statusCode = 400) {
    const response = buildApiResponse(false, null, message, error);
    return this.status(statusCode).json(response);
  };
  
  // 添加标准化分页响应方法
  res.paginate = function(data, page, limit, total, message = '') {
    const paginationData = normalizePagination(data, page, limit, total);
    const response = buildApiResponse(true, paginationData.data, message, null, paginationData.pagination);
    return originalJson.call(this, response);
  };
  
  next();
};

module.exports = {
  responseMiddleware,
  buildApiResponse,
  normalizeId,
  normalizeUser,
  normalizeSubscriptionPlan,
  // 🔒 已删除：normalizeCreditPackage 已废弃
  // normalizeCreditPackage,
  normalizeSubscription,
  normalizeArray,
  normalizePagination
};