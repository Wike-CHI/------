/**
 * 类型定义文件
 * 定义前后端共享的数据类型和接口契约
 */

/**
 * 用户对象类型
 */
const UserType = {
  id: 'string | ObjectId',
  _id: 'ObjectId',
  username: 'string (required)',
  phone: 'string | null',
  avatar_url: 'string | null',
  credits_balance: 'number (default: 0)',
  // 🔒 已删除：role 字段已废弃，统一基于订阅状态判断
  // role: "'user' | 'premium' (default: 'user')",
  is_active: 'boolean (default: true)',
  last_login: 'Date | null',
  created_at: 'Date',
  updated_at: 'Date'
};

/**
 * AI工具对象类型
 */
const AIToolType = {
  id: 'string | ObjectId',
  _id: 'ObjectId',
  identifier: 'string (required, unique)',
  name: 'string (required)',
  description: 'string (required)',
  type: "'image_generation' | 'image_editing' | 'style_transfer' | 'text_to_image' | 'image_to_image'",
  credit_cost: 'number (required, min: 1)',
  enabled: 'boolean (default: true)',
  usage_count: 'number (default: 0)',
  success_rate: 'number (0-100, default: 0)',
  prompt_template: 'string | null (max: 2000)',
  negative_prompt: 'string | null (max: 500)',
  created_at: 'Date',
  updated_at: 'Date'
};

/**
 * 订阅对象类型
 */
const SubscriptionType = {
  id: 'string | ObjectId',
  _id: 'ObjectId',
  user_id: 'ObjectId (required)',
  plan_id: 'ObjectId (required)',
  start_date: 'Date (required)',
  end_date: 'Date (required)',
  status: "'active' | 'expired' | 'cancelled' | 'suspended' | 'trial' (default: 'active')",
  amount_paid: 'number (default: 0)',
  created_at: 'Date',
  updated_at: 'Date'
};

/**
 * 积分记录对象类型
 */
const CreditRecordType = {
  id: 'string | ObjectId',
  _id: 'ObjectId',
  user_id: 'ObjectId (required)',
  type: "'consumption' | 'recharge' | 'bonus' | 'adjustment' | 'refund'",
  amount: 'number (required)',
  balance_before: 'number (required)',
  balance_after: 'number (required)',
  description: 'string',
  metadata: 'object',
  created_at: 'Date'
};

/**
 * API响应格式
 */
const ApiResponseType = {
  success: 'boolean (required)',
  data: 'any (optional)',
  message: 'string (optional)',
  error: 'string (optional)',
  code: 'string (optional)'
};

/**
 * 登录响应格式
 */
const LoginResponseType = {
  success: 'boolean',
  message: 'string',
  data: {
    token: 'string (JWT)',
    user: 'UserType'
  }
};

/**
 * 字段映射规则
 */
const FieldMappings = {
  // 用户字段映射
  user: {
    // 前端可能使用的字段 -> 后端实际字段
    'credits': 'credits_balance',
    // 🔒 已删除：membershipType 和 role 都已废弃，统一基于订阅状态判断
    // 'membershipType': 'role',
    'status': 'is_active'
  },
  
  // 订阅字段映射
  subscription: {
    'payment_amount': 'amount_paid',
    'granted_credits': 'credits_granted'
  }
};

/**
 * 验证字段类型
 */
const validateFieldType = (value, expectedType) => {
  if (expectedType.includes('|')) {
    // 联合类型
    const types = expectedType.split('|').map(t => t.trim());
    return types.some(type => {
      if (type === 'null') return value === null;
      if (type === 'ObjectId') return typeof value === 'string' || value?.constructor?.name === 'ObjectId';
      if (type.startsWith("'") && type.endsWith("'")) {
        // 枚举类型
        const enumValues = type.slice(1, -1).split("' | '");
        return enumValues.includes(value);
      }
      return typeof value === type;
    });
  }
  
  if (expectedType === 'ObjectId') {
    return typeof value === 'string' || value?.constructor?.name === 'ObjectId';
  }
  
  if (expectedType.startsWith("'") && expectedType.endsWith("'")) {
    // 枚举类型
    const enumValues = expectedType.slice(1, -1).split("' | '");
    return enumValues.includes(value);
  }
  
  return typeof value === expectedType;
};

/**
 * API密钥类型
 */
const ApiKeyType = {
  id: 'string | ObjectId',
  _id: 'ObjectId',
  name: 'string (required, 1-100 chars)',
  service: "'aihubmix' | 'openai' | 'other'",
  description: 'string | null (max: 500)',
  is_active: 'boolean (default: true)',
  is_default: 'boolean (default: false)',
  usage_count: 'number (default: 0)',
  created_at: 'Date',
  updated_at: 'Date'
};

/**
 * 订阅套餐类型
 */
const SubscriptionPlanType = {
  id: 'string | ObjectId',
  _id: 'ObjectId',
  name: 'string (required, unique, max: 100)',
  description: 'string (required, max: 500)',
  price: 'number (required, min: 0)',
  duration_days: 'number (required, min: 1)',
  benefits: {
    monthly_credits: 'number (required, min: 0)'
    // 简化：删除priority_processing、advanced_features等复杂字段
  },
  features: 'array of {name, description, enabled}',
  yearly_benefits: 'object (optional)',
  is_active: 'boolean (default: true)',
  created_at: 'Date',
  updated_at: 'Date'
};

module.exports = {
  UserType,
  AIToolType,
  SubscriptionType,
  CreditRecordType,
  SubscriptionPlanType,
  ApiKeyType,
  ApiResponseType,
  LoginResponseType,
  FieldMappings,
  validateFieldType
};

