/**
 * 常见数据验证模式
 * 为API提供标准化的数据验证规则
 * 
 * 创建人: AI助手
 * 日期: 2025-11-17
 */

// 用户相关验证模式
const userSchemas = {
  // 用户注册
  register: {
    username: {
      type: 'string',
      required: true,
      minLength: 2,
      maxLength: 50
    },
    phone: {
      type: 'string',
      required: false,
      pattern: /^1[3-9]\d{9}$/
    },
    password: {
      type: 'string',
      required: false,
      minLength: 6
    }
  },
  
  // 用户登录
  login: {
    username: {
      type: 'string',
      required: true
    },
    password: {
      type: 'string',
      required: true
    }
  },
  
  // 手机号登录
  phoneLogin: {
    phone: {
      type: 'string',
      required: true,
      pattern: /^1[3-9]\d{9}$/
    },
    code: {
      type: 'string',
      required: true,
      minLength: 6,
      maxLength: 6
    }
  },
  
  // 更新用户信息
  updateProfile: {
    username: {
      type: 'string',
      required: false,
      minLength: 2,
      maxLength: 50
    },
    avatar: {
      type: 'string',
      required: false
    },
    gender: {
      type: 'string',
      required: false,
      pattern: /^(男|女|未知)$/
    },
    business_type: {
      type: 'string',
      required: false
    }
  },
  
  // 发送短信验证码
  sendSMS: {
    phone: {
      type: 'string',
      required: true,
      pattern: /^1[3-9]\d{9}$/
    }
  }
};

// 分页相关验证模式
const paginationSchemas = {
  // 分页参数
  pagination: {
    page: {
      type: 'number',
      required: false,
      min: 1,
      defaultValue: 1
    },
    limit: {
      type: 'number',
      required: false,
      min: 1,
      max: 100,
      defaultValue: 20
    },
    sort: {
      type: 'string',
      required: false
    }
  },
  
  // 搜索参数
  search: {
    search: {
      type: 'string',
      required: false
    }
  }
};

// 订阅相关验证模式
const subscriptionSchemas = {
  // 创建订阅套餐
  createPlan: {
    name: {
      type: 'string',
      required: true,
      minLength: 1,
      maxLength: 100
    },
    description: {
      type: 'string',
      required: false,
      maxLength: 500
    },
    price: {
      type: 'number',
      required: true,
      min: 0
    },
    duration_days: {
      type: 'number',
      required: true,
      min: 1,
      integer: true
    },
    benefits: {
      type: 'object',
      required: false,
      schema: {
        monthly_credits: {
          type: 'number',
          required: false,
          min: 0,
          defaultValue: 0
        },
        priority_processing: {
          type: 'boolean',
          required: false,
          defaultValue: false
        },
        advanced_features: {
          type: 'boolean',
          required: false,
          defaultValue: false
        },
        support_level: {
          type: 'string',
          required: false,
          defaultValue: 'basic'
        }
      }
    },
    features: {
      type: 'array',
      required: false
    },
    active: {
      type: 'boolean',
      required: false,
      defaultValue: true
    },
    sort_order: {
      type: 'number',
      required: false,
      min: 0,
      defaultValue: 0
    },
    popular: {
      type: 'boolean',
      required: false,
      defaultValue: false
    },
    trial_days: {
      type: 'number',
      required: false,
      min: 0,
      defaultValue: 0
    }
  },
  
  // 更新订阅套餐
  updatePlan: {
    // 与创建套餐相同的模式，但所有字段都不是必需的
    name: {
      type: 'string',
      required: false,
      minLength: 1,
      maxLength: 100
    },
    description: {
      type: 'string',
      required: false,
      maxLength: 500
    },
    price: {
      type: 'number',
      required: false,
      min: 0
    },
    duration_months: {
      type: 'number',
      required: false,
      min: 1,
      integer: true
    },
    benefits: {
      type: 'object',
      required: false,
      schema: {
        monthly_credits: {
          type: 'number',
          required: false,
          min: 0
        },
        priority_processing: {
          type: 'boolean',
          required: false
        },
        advanced_features: {
          type: 'boolean',
          required: false
        },
        support_level: {
          type: 'string',
          required: false
        }
      }
    },
    features: {
      type: 'array',
      required: false
    },
    active: {
      type: 'boolean',
      required: false
    },
    sort_order: {
      type: 'number',
      required: false,
      min: 0
    },
    popular: {
      type: 'boolean',
      required: false
    },
    trial_days: {
      type: 'number',
      required: false,
      min: 0
    }
  },
  
  // 创建订阅
  createSubscription: {
    plan_id: {
      type: 'objectId',
      required: true
    },
    payment_method: {
      type: 'string',
      required: false,
      defaultValue: 'alipay'
    }
  }
};

// 积分相关验证模式
const creditSchemas = {
  // 创建积分套餐
  createPackage: {
    name: {
      type: 'string',
      required: true,
      minLength: 1,
      maxLength: 100
    },
    description: {
      type: 'string',
      required: false,
      maxLength: 500
    },
    credits: {
      type: 'number',
      required: true,
      min: 1,
      integer: true
    },
    price: {
      type: 'number',
      required: true,
      min: 0
    },
    bonus_credits: {
      type: 'number',
      required: false,
      min: 0,
      defaultValue: 0
    },
    active: {
      type: 'boolean',
      required: false,
      defaultValue: true
    },
    sort_order: {
      type: 'number',
      required: false,
      min: 0,
      defaultValue: 0
    },
    popular: {
      type: 'boolean',
      required: false,
      defaultValue: false
    }
  },
  
  // 更新积分套餐
  updatePackage: {
    name: {
      type: 'string',
      required: false,
      minLength: 1,
      maxLength: 100
    },
    description: {
      type: 'string',
      required: false,
      maxLength: 500
    },
    credits: {
      type: 'number',
      required: false,
      min: 1,
      integer: true
    },
    price: {
      type: 'number',
      required: false,
      min: 0
    },
    bonus_credits: {
      type: 'number',
      required: false,
      min: 0
    },
    active: {
      type: 'boolean',
      required: false
    },
    sort_order: {
      type: 'number',
      required: false,
      min: 0
    },
    popular: {
      type: 'boolean',
      required: false
    }
  },
  
  // 购买积分
  purchaseCredits: {
    package_id: {
      type: 'objectId',
      required: true
    },
    payment_method: {
      type: 'string',
      required: false,
      defaultValue: 'alipay'
    }
  },
  
  // 调整用户积分
  adjustCredits: {
    amount: {
      type: 'number',
      required: true
    },
    reason: {
      type: 'string',
      required: true,
      minLength: 1,
      maxLength: 200
    },
    type: {
      type: 'string',
      required: true,
      pattern: /^(add|subtract)$/
    }
  }
};

// 支付相关验证模式
const paymentSchemas = {
  // 创建支付订单
  createOrder: {
    package_id: {
      type: 'objectId',
      required: true
    },
    product_type: {
      type: 'string',
      required: false,
      pattern: /^subscription$/, // 🔒 已删除：credit_package 已废弃，积分只通过订阅获得
      defaultValue: 'subscription'
    },
    payment_method: {
      type: 'string',
      required: false,
      defaultValue: 'alipay'
    }
  },
  
  // 查询订单状态
  queryOrder: {
    order_no: {
      type: 'string',
      required: true,
      minLength: 1
    }
  }
};

// 参数相关验证模式
const paramSchemas = {
  // ID参数
  id: {
    id: {
      type: 'objectId',
      required: true
    }
  }
};

// 组合验证模式
const combinedSchemas = {
  // 带分页的搜索
  paginatedSearch: {
    ...paginationSchemas.pagination,
    ...paginationSchemas.search
  },
  
  // 管理员用户列表查询
  adminUserList: {
    ...paginationSchemas.pagination,
    ...paginationSchemas.search,
    role: {
      type: 'string',
      required: false
    },
    status: {
      type: 'string',
      required: false,
      pattern: /^(active|inactive|banned)$/
    }
  }
};

module.exports = {
  userSchemas,
  paginationSchemas,
  subscriptionSchemas,
  creditSchemas,
  paymentSchemas,
  paramSchemas,
  combinedSchemas
};