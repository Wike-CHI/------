# 美丽发生（Kairos）后端 API 文档

## 概述

本文档描述美丽发生 (kairos)AI 平台的 API 接口规范，供前端开发人员对接使用。

### 服务器地址

- **开发环境**: `http://localhost:10015`
- **生产环境**: `https://api.kairos.xingjuai.icu`

### 基础URL

所有 API 接口的基础路径为 `/api/`

### 响应格式

所有接口返回 JSON 格式数据，统一响应结构如下：

```json
{
  "success": true,
  "data": {},
  "message": "操作成功"
}
```

失败响应：

```json
{
  "success": false,
  "error": "错误信息",
  "code": "ERROR_CODE"
}
```

### HTTP 状态码说明

- `200`: 成功
- `400`: 请求参数错误
- `401`: 未授权（Token 缺失或无效）
- `403`: 禁止访问（权限不足）
- `404`: 资源不存在
- `402`: 积分不足
- `500`: 服务器内部错误

---

## 认证机制

### Token 说明

系统使用 JWT (JSON Web Token) 进行身份认证：

- **Access Token**: 有效期 3 小时，用于日常接口鉴权
- **Refresh Token**: 有效期 7 天，用于自动登录和刷新 Access Token

### Token 获取

用户登录成功后，服务端返回 `token` 和 `refreshToken`。

### Token 使用

所有需要认证的接口，请在 HTTP 请求头中携带 Token：

```
Authorization: Bearer <access_token>
```

### 刷新 Token

当 Access Token 过期时，使用 Refresh Token 获取新的 Token 对。

---

## 1. 认证模块 (/api/auth)

### 1.1 手机号验证码登录

**接口路径**: `POST /api/auth/phone-login`

**请求参数**:

| 参数名        | 类型   | 必填 | 说明                                   |
| ------------- | ------ | ---- | -------------------------------------- |
| phone         | string | 是   | 手机号，格式：1[3-9]xxxxxxxx           |
| code          | string | 是   | 6位数字验证码                          |
| username      | string | 否   | 用户名（注册时可选，不提供则自动生成） |
| referral_code | string | 否   | 推广码                                 |

**请求示例**:

```json
{
  "phone": "13800138000",
  "code": "123456",
  "username": "我的用户名",
  "referral_code": "ABC12345"
}
```

**成功响应**:

```json
{
  "success": true,
  "message": "登录成功",
  "data": {
    "user": {
      "id": "507f1f77bcf86cd799439011",
      "phone": "13800138000",
      "username": "我的用户名",
      "avatar": "https://example.com/avatar.jpg",
      "gender": "男",
      "credits_balance": 100,
      "referral_code": "ABC12345"
    },
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "expires_in": 10800,
    "refresh_expires_in": 604800
  }
}
```

### 1.2 发送短信验证码

**接口路径**: `POST /api/auth/send-sms-code`

**请求参数**:

| 参数名 | 类型   | 必填 | 说明                         |
| ------ | ------ | ---- | ---------------------------- |
| phone  | string | 是   | 手机号，格式：1[3-9]xxxxxxxx |

**请求示例**:

```json
{
  "phone": "13800138000"
}
```

**成功响应**:

```json
{
  "success": true,
  "message": "验证码已发送",
  "data": {
    "expires_in": 300
  }
}
```

### 1.3 获取当前用户信息

**接口路径**: `GET /api/auth/me`

**认证要求**: 需要 Token

**成功响应**:

```json
{
  "success": true,
  "data": {
    "user": {
      "id": "507f1f77bcf86cd799439011",
      "phone": "13800138000",
      "username": "我的用户名",
      "avatar": "https://example.com/avatar.jpg",
      "gender": "男",
      "credits_balance": 100,
      "referral_code": "ABC12345"
    }
  }
}
```

### 1.4 刷新 Token

**接口路径**: `POST /api/auth/refresh`

**请求参数**:

| 参数名       | 类型   | 必填 | 说明     |
| ------------ | ------ | ---- | -------- |
| refreshToken | string | 是   | 刷新令牌 |

**请求示例**:

```json
{
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

**成功响应**:

```json
{
  "success": true,
  "data": {
    "token": "新的Access Token",
    "refreshToken": "新的Refresh Token",
    "expires_in": 10800,
    "refresh_expires_in": 604800
  }
}
```

### 1.5 登出

**接口路径**: `POST /api/auth/logout`

**认证要求**: 需要 Token（可选）

**请求头**:

```
Authorization: Bearer <access_token>
```

**成功响应**:

```json
{
  "success": true,
  "message": "登出成功"
}
```

### 1.6 获取会话列表

**接口路径**: `GET /api/auth/sessions`

**认证要求**: 需要 Token（普通用户）

**成功响应**:

```json
{
  "success": true,
  "message": "获取会话列表成功",
  "data": {
    "sessions": [
      {
        "jti": "abc123...",
        "ipAddress": "192.168.1.1",
        "userAgent": "Mozilla/5.0...",
        "createdAt": "2025-01-06T10:00:00.000Z",
        "lastActivity": "2025-01-06T12:00:00.000Z"
      }
    ],
    "count": 1,
    "max_sessions": 3
  }
}
```

### 1.7 删除会话（强制下线）

**接口路径**: `POST /api/auth/sessions/remove`

**认证要求**: 需要 Token（普通用户）

**请求参数**:

| 参数名 | 类型   | 必填 | 说明   |
| ------ | ------ | ---- | ------ |
| jti    | string | 是   | 会话ID |

**请求示例**:

```json
{
  "jti": "abc123..."
}
```

### 1.8 心跳保活

**接口路径**: `POST /api/auth/heartbeat`

**认证要求**: 需要 Token

**成功响应**:

```json
{
  "success": true,
  "message": "心跳成功"
}
```

### 1.9 微信公众号扫码登录

**接口路径**: `GET /api/auth/wechat-mp/qrcode`

**请求参数**:

| 参数名        | 类型   | 必填 | 说明   |
| ------------- | ------ | ---- | ------ |
| referral_code | string | 否   | 推广码 |

**成功响应**:

```json
{
  "success": true,
  "data": {
    "qrcodeUrl": "https://weixin.qq.com/l/xxxx",
    "sceneId": 12345
  }
}
```

### 1.10 检查扫码登录状态

**接口路径**: `GET /api/auth/wechat-mp/status/:sceneId`

**成功响应**:

```json
{
  "success": true,
  "data": {
    "status": "success",
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "userInfo": {
      "id": "507f1f77bcf86cd799439011",
      "username": "微信用户"
    },
    "expires_in": 10800,
    "refresh_expires_in": 604800
  }
}
```

**status 状态说明**:

- `waiting`: 等待扫码
- `success`: 登录成功
- `expired`: 二维码已过期
- `bind_success`: 绑定成功

### 1.11 绑定微信二维码

**接口路径**: `GET /api/auth/wechat-mp/bind-qrcode`

**认证要求**: 需要 Token

**成功响应**:

```json
{
  "success": true,
  "data": {
    "qrcodeUrl": "https://weixin.qq.com/l/xxxx",
    "sceneId": 12345
  }
}
```

---

## 2. AI 生成模块 (/api/ai)

### 2.1 创建生成任务

**接口路径**: `POST /api/ai/generate/:toolKey`

**认证要求**: 需要 Token

**Content-Type**: `multipart/form-data`

**请求参数**:

| 参数名   | 类型   | 必填 | 说明                              |
| -------- | ------ | ---- | --------------------------------- |
| toolKey  | string | 是   | 工具标识，如 `ai-remove-bg`     |
| prompt   | string | 否   | 提示词（文本生成工具必填）        |
| options  | JSON   | 否   | 生成选项，如 `{"n": 1}`         |
| metadata | JSON   | 否   | 元数据，如 `{"style": "卡通"}`  |
| images   | File[] | 条件 | 图片文件（某些工具必填，最多4张） |

**成功响应**:

```json
{
  "success": true,
  "data": {
    "images": [
      {
        "url": "http://localhost:10015/generated/xxx.png",
        "public_url": "https://cdn.example.com/xxx.png",
        "file_name": "xxx.png",
        "width": 1024,
        "height": 1024,
        "mime_type": "image/png"
      }
    ],
    "text_outputs": [],
    "timing_ms": 5000,
    "tool": {
      "id": "ai-remove-bg",
      name": "AI抠图",
      "creditCost": 10
    },
    "credits_used": 10
  }
}
```

**错误响应**:

```json
{
  "success": false,
  "error": "积分不足，需要 10，当前余额 5",
  "code": "INSUFFICIENT_CREDITS"
}
```

### 2.2 生成预览（不消耗积分）

**接口路径**: `POST /api/ai/preview/:toolKey`

**认证要求**: 需要 Token

**请求参数**: 同生成接口

**成功响应**:

```json
{
  "success": true,
  "data": {
    "preview": true,
    "message": "这是预览模式，实际生成需要有足够积分",
    "tool": {
      "id": "ai-remove-bg",
      "name": "预览工具"
    },
    "images": [
      {
        "index": 0,
        "file_name": "test.jpg",
        "size": 1024000,
        "mime_type": "image/jpeg",
        "preview_note": "预览模式：订阅套餐后可生成实际图片"
      }
    ]
  }
}
```

### 2.3 获取生成历史

**接口路径**: `GET /api/ai/history`

**认证要求**: 需要 Token

**查询参数**:

| 参数名 | 类型   | 必填 | 说明                                          |
| ------ | ------ | ---- | --------------------------------------------- |
| page   | number | 否   | 页码，默认1                                   |
| limit  | number | 否   | 每页数量，默认20                              |
| toolId | string | 否   | 工具ID筛选                                    |
| status | string | 否   | 状态筛选：pending/processing/completed/failed |
| days   | number | 否   | 最近天数筛选                                  |

**成功响应**:

```json
{
  "success": true,
  "data": {
    "records": [
      {
        "_id": "507f1f77bcf86cd799439011",
        "tool_key": "ai-remove-bg",
        "tool_id": {
          "name": "AI抠图",
          "credit_cost": 10
        },
        "status": "completed",
        "credits_used": 10,
        "output_data": {
          "images": [
            {
              "url": "http://localhost:10015/generated/xxx.png",
              "public_url": "https://cdn.example.com/xxx.png"
            }
          ]
        },
        "created_at": "2025-01-06T10:00:00.000Z",
        "metadata": {
          "prompt": "移除背景",
          "resolution": "1024x1024"
        }
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 100,
      "totalPages": 5
    }
  }
}
```

### 2.4 获取单条生成记录

**接口路径**: `GET /api/ai/history/:recordId`

**认证要求**: 需要 Token

**成功响应**:

```json
{
  "success": true,
  "data": {
    "_id": "507f1f77bcf86cd799439011",
    "tool_key": "ai-remove-bg",
    "input_data": {
      "prompt": "移除背景",
      "images": ["base64..."]
    },
    "output_data": {
      "images": [
        {
          "url": "http://localhost:10015/generated/xxx.png",
          "public_url": "https://cdn.example.com/xxx.png",
          "width": 1024,
          "height": 1024
        }
      ]
    },
    "status": "completed",
    "credits_used": 10,
    "processing_time": 5000,
    "created_at": "2025-01-06T10:00:00.000Z"
  }
}
```

### 2.5 删除生成记录

**接口路径**: `DELETE /api/ai/history/:recordId`

**认证要求**: 需要 Token

**成功响应**:

```json
{
  "success": true,
  "message": "记录已删除"
}
```

### 2.6 获取生成统计

**接口路径**: `GET /api/ai/stats`

**认证要求**: 需要 Token

**成功响应**:

```json
{
  "success": true,
  "data": {
    "total_generations": 100,
    "completed_generations": 90,
    "failed_generations": 10,
    "total_credits_used": 1000,
    "average_processing_time": 5000,
    "by_tool": [
      {
        "tool_key": "ai-remove-bg",
        "count": 50,
        "credits": 500
      }
    ],
    "by_status": {
      "completed": 90,
      "failed": 10
    }
  }
}
```

### 2.7 获取用户任务列表

**接口路径**: `GET /api/ai/tasks`

**认证要求**: 需要 Token

**查询参数**:

| 参数名 | 类型   | 必填 | 说明             |
| ------ | ------ | ---- | ---------------- |
| limit  | number | 否   | 返回数量，默认50 |

**成功响应**:

```json
{
  "success": true,
  "data": {
    "tasks": [
      {
        "id": "507f1f77bcf86cd799439011",
        "toolId": "ai-remove-bg",
        "toolName": "AI抠图",
        "resultImage": "http://localhost:10015/generated/xxx.png",
        "createdAt": "2025-01-06T10:00:00.000Z",
        "creditsCost": 10,
        "status": "completed"
      }
    ]
  }
}
```

---

## 3. 积分模块 (/api/credits)

### 3.1 获取积分余额

**接口路径**: `GET /api/credits/balance`

**认证要求**: 需要 Token

**成功响应**:

```json
{
  "success": true,
  "data": {
    "balance": 100,
    "available": 80,
    "frozen": 20,
    "has_active_subscription": true
  }
}
```

### 3.2 获取积分记录

**接口路径**: `GET /api/credits`

**认证要求**: 需要 Token

**查询参数**:

| 参数名 | 类型   | 必填 | 说明             |
| ------ | ------ | ---- | ---------------- |
| page   | number | 否   | 页码，默认1      |
| limit  | number | 否   | 每页数量，默认20 |

**成功响应**:

```json
{
  "success": true,
  "data": {
    "records": [
      {
        "_id": "507f1f77bcf86cd799439011",
        "type": "subscription",
        "amount": 100,
        "balance_before": 0,
        "balance_after": 100,
        "description": "订阅赠送积分",
        "created_at": "2025-01-06T10:00:00.000Z"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 100
    }
  }
}
```

**type 类型说明**:

- `subscription`: 订阅积分
- `reward`: 奖励积分
- `bonus`: 积分奖励
- `consumption`: 消费积分
- `penalty`: 扣除积分

### 3.3 获取积分统计

**接口路径**: `GET /api/credits/stats`

**认证要求**: 需要 Token

**成功响应**:

```json
{
  "success": true,
  "data": {
    "total_earned": 1000,
    "total_spent": 500,
    "total_frozen": 100,
    "this_month_earned": 200,
    "this_month_spent": 150
  }
}
```

### 3.4 获取积分类型统计

**接口路径**: `GET /api/credits/type-stats`

**认证要求**: 需要 Token

**成功响应**:

```json
{
  "success": true,
  "data": {
    "subscription": {
      "available": 80,
      "frozen": 20,
      "total": 100
    },
    "reward": {
      "available": 50,
      "frozen": 0,
      "total": 50
    }
  }
}
```

### 3.5 获取积分排行榜

**接口路径**: `GET /api/credits/leaderboard`

**认证要求**: 需要 Token

**成功响应**:

```json
{
  "success": true,
  "data": {
    "rankings": [
      {
        "userId": "507f1f77bcf86cd799439011",
        "username": "用户1",
        "avatar": "https://example.com/avatar.jpg",
        "credits_balance": 10000,
        "rank": 1
      }
    ],
    "currentUserRank": 5
  }
}
```

### 3.6 获取用户积分详情（管理员）

**接口路径**: `GET /api/credits/:userId/details`

**认证要求**: 需要 Token（管理员或用户本人）

**成功响应**:

```json
{
  "success": true,
  "data": {
    "available": 80,
    "frozen": 20,
    "has_active_subscription": true,
    "details": {
      "active": [
        {
          "_id": "507f1f77bcf86cd799439011",
          "points": 50,
          "credit_source": "subscription",
          "created_at": "2025-01-01T00:00:00.000Z"
        }
      ],
      "frozen": [
        {
          "_id": "507f1f77bcf86cd799439012",
          "points": 20,
          "credit_source": "subscription",
          "frozen_at": "2025-01-05T00:00:00.000Z"
        }
      ]
    }
  }
}
```

---

## 4. 订阅模块 (/api/subscriptions)

### 4.1 获取订阅套餐列表

**接口路径**: `GET /api/subscriptions/plans`

**认证要求**: 可选

**成功响应**:

```json
{
  "success": true,
  "data": {
    "monthly": [
      {
        "_id": "507f1f77bcf86cd799439011",
        "name": "月度会员",
        "description": "30天会员权益",
        "price": 29.9,
        "duration_days": 30,
        "benefits": {
          "monthly_credits": 100,
          "priority_processing": true,
          "advanced_features": false,
          "support_level": "standard"
        },
        "features": ["AI生图", "优先处理"],
        "active": true,
        "sort_order": 1,
        "popular": false
      }
    ],
    "yearly": [
      {
        "_id": "507f1f77bcf86cd799439012",
        "name": "年度会员",
        "description": "365天会员权益",
        "price": 299,
        "duration_days": 365,
        "benefits": {
          "monthly_credits": 1200,
          "priority_processing": true,
          "advanced_features": true,
          "support_level": "premium"
        },
        "features": ["AI生图", "优先处理", "高级功能", "专属客服"],
        "active": true,
        "sort_order": 0,
        "popular": true
      }
    ]
  }
}
```

### 4.2 获取当前订阅

**接口路径**: `GET /api/subscriptions/current`

**认证要求**: 需要 Token

**成功响应**:

```json
{
  "success": true,
  "data": {
    "hasSubscription": true,
    "subscription": {
      "_id": "507f1f77bcf86cd799439011",
      "plan_id": {
        "name": "年度会员",
        "price": 299
      },
      "status": "active",
      "start_date": "2025-01-01T00:00:00.000Z",
      "end_date": "2026-01-01T00:00:00.000Z",
      "days_remaining": 360,
      "credits_granted": 1200,
      "credits_used": 500,
      "credits_remaining": 700
    }
  }
}
```

### 4.3 创建订阅订单

**接口路径**: `POST /api/subscriptions/create-order`

**认证要求**: 需要 Token

**请求参数**:

| 参数名         | 类型   | 必填 | 说明                  |
| -------------- | ------ | ---- | --------------------- |
| plan_id        | string | 是   | 套餐ID                |
| payment_method | string | 否   | 支付方式，默认 alipay |

**请求示例**:

```json
{
  "plan_id": "507f1f77bcf86cd799439011",
  "payment_method": "alipay"
}
```

**成功响应**:

```json
{
  "success": true,
  "data": {
    "order_id": "ORDER202501060001",
    "order_no": "202501060001",
    "amount": 299,
    "status": "pending",
    "alipay_url": "https://alipay.com/pay?...",
    "expires_at": "2025-01-06T10:30:00.000Z"
  }
}
```

### 4.4 查询订单状态

**接口路径**: `GET /api/subscriptions/order/:orderNo`

**认证要求**: 需要 Token

**成功响应**:

```json
{
  "success": true,
  "data": {
    "order_id": "ORDER202501060001",
    "order_no": "202501060001",
    "plan": {
      "name": "年度会员",
      "price": 299
    },
    "amount": 299,
    "status": "paid",
    "created_at": "2025-01-06T10:00:00.000Z",
    "paid_at": "2025-01-06T10:05:00.000Z"
  }
}
```

**order 状态说明**:

- `pending`: 待支付
- `paid`: 已支付
- `expired`: 已过期
- `failed`: 支付失败
- `refunded`: 已退款

### 4.5 获取订单列表

**接口路径**: `GET /api/subscriptions/orders`

**认证要求**: 需要 Token

**查询参数**:

| 参数名 | 类型   | 必填 | 说明             |
| ------ | ------ | ---- | ---------------- |
| page   | number | 否   | 页码，默认1      |
| limit  | number | 否   | 每页数量，默认20 |
| status | string | 否   | 状态筛选         |

**成功响应**:

```json
{
  "success": true,
  "data": {
    "orders": [
      {
        "order_id": "ORDER202501060001",
        "plan_name": "年度会员",
        "amount": 299,
        "status": "paid",
        "created_at": "2025-01-06T10:00:00.000Z"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 5
    }
  }
}
```

---

## 5. 推广模块 (/api/referral)

### 5.1 获取推广信息

**接口路径**: `GET /api/referral/info`

**认证要求**: 需要 Token

**成功响应**:

```json
{
  "success": true,
  "data": {
    "referral_code": "ABC12345",
    "total_referrals": 5,
    "total_earnings": 500,
    "recent_referrals": [
      {
        "username": "新用户1",
        "reward": 50,
        "created_at": "2025-01-05T10:00:00.000Z"
      }
    ],
    "first_purchase_reward": 100,
    "register_reward_referee": 50,
    "register_reward_referrer": 50
  }
}
```

### 5.2 验证推广码

**接口路径**: `GET /api/referral/verify`

**查询参数**:

| 参数名 | 类型   | 必填 | 说明   |
| ------ | ------ | ---- | ------ |
| code   | string | 是   | 推广码 |

**成功响应**:

```json
{
  "success": true,
  "data": {
    "valid": true,
    "referrer": {
      "username": "推广者"
    }
  }
}
```

---

## 6. 工具模块 (/api/ai-tools)

### 6.1 获取工具列表

**接口路径**: `GET /api/ai-tools`

**认证要求**: 可选

**查询参数**:

| 参数名   | 类型   | 必填 | 说明       |
| -------- | ------ | ---- | ---------- |
| category | string | 否   | 分类筛选   |
| search   | string | 否   | 搜索关键词 |

**成功响应**:

```json
{
  "success": true,
  "data": {
    "tools": [
      {
        "_id": "507f1f77bcf86cd799439011",
        "key": "ai-remove-bg",
        "name": "AI抠图",
        "description": "使用AI技术自动移除图片背景",
        "category": "image",
        "credit_cost": 10,
        "input_schema": {
          "type": "object",
          "required": ["prompt"],
          "properties": {
            "prompt": {
              "type": "string",
              "description": "描述你想要的效果"
            }
          }
        },
        "supported_formats": ["jpg", "jpeg", "png", "webp"],
        "max_image_size": 10485760,
        "max_images": 1
      }
    ],
    "categories": ["image", "video", "text"]
  }
}
```

### 6.2 获取单个工具详情

**接口路径**: `GET /api/ai-tools/:toolKey`

**认证要求**: 可选

**成功响应**:

```json
{
  "success": true,
  "data": {
    "tool": {
      "_id": "507f1f77bcf86cd799439011",
      "key": "ai-remove-bg",
      "name": "AI抠图",
      "description": "使用AI技术自动移除图片背景",
      "credit_cost": 10,
      "input_schema": {...},
      "examples": [
        {
          "input": {"prompt": "白色背景"},
          "output": "生成结果"
        }
      ]
    }
  }
}
```

---

## 7. 预设模块 (/api/presets)

### 7.1 获取预设列表

**接口路径**: `GET /api/presets`

**认证要求**: 可选

**查询参数**:

| 参数名   | 类型   | 必填 | 说明     |
| -------- | ------ | ---- | -------- |
| tool_key | string | 否   | 工具筛选 |
| page     | number | 否   | 页码     |
| limit    | number | 否   | 每页数量 |

**成功响应**:

```json
{
  "success": true,
  "data": {
    "presets": [
      {
        "_id": "507f1f77bcf86cd799439011",
        "name": "默认风格",
        "description": "适用于大多数场景",
        "tool_key": "ai-remove-bg",
        "config": {
          "options": {
            "n": 1
          },
          "metadata": {
            "style": "默认"
          }
        },
        "is_official": true,
        "usage_count": 100
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 50
    }
  }
}
```

---

## 8. 文件上传模块 (/api/files)

### 8.1 上传图片

**接口路径**: `POST /api/files/upload`

**认证要求**: 需要 Token

**Content-Type**: `multipart/form-data`

**请求参数**:

| 参数名 | 类型   | 必填 | 说明                 |
| ------ | ------ | ---- | -------------------- |
| file   | File   | 是   | 图片文件             |
| type   | string | 否   | 文件类型，默认 image |

**限制**:

- 文件大小: 最大 10MB
- 文件类型: JPEG, PNG, WebP
- 数量: 每次最多 4 个文件

**成功响应**:

```json
{
  "success": true,
  "data": {
    "files": [
      {
        "url": "http://localhost:10015/uploads/images/xxx.jpg",
        "public_url": "https://cdn.example.com/xxx.jpg",
        "file_name": "xxx.jpg",
        "mime_type": "image/jpeg",
        "size": 1024000,
        "width": 1024,
        "height": 1024
      }
    ]
  }
}
```

---

## 9. 用户模块 (/api/user)

### 9.1 更新用户资料

**接口路径**: `PUT /api/user/profile`

**认证要求**: 需要 Token

**请求参数**:

| 参数名        | 类型   | 必填 | 说明             |
| ------------- | ------ | ---- | ---------------- |
| username      | string | 否   | 用户名，2-50字符 |
| avatar        | string | 否   | 头像URL          |
| gender        | string | 否   | 性别：男/女/未知 |
| business_type | string | 否   | 经营类目         |

**注意**: 首次修改后30天内不能再次修改。

**成功响应**:

```json
{
  "success": true,
  "message": "资料更新成功",
  "data": {
    "canUpdate": true,
    "remainingDays": 30
  }
}
```

### 9.2 获取用户公开信息

**接口路径**: `GET /api/user/:userId/public`

**认证要求**: 可选

**成功响应**:

```json
{
  "success": true,
  "data": {
    "userId": "507f1f77bcf86cd799439011",
    "username": "用户名",
    "avatar": "https://example.com/avatar.jpg"
  }
}
```

---

## 10. 管理员模块

### 10.1 管理员登录

**接口路径**: `POST /api/auth/admin-login`

**请求参数**:

| 参数名   | 类型   | 必填 | 说明                           |
| -------- | ------ | ---- | ------------------------------ |
| username | string | 条件 | 用户名（用户名密码登录时必填） |
| password | string | 条件 | 密码（用户名密码登录时必填）   |
| phone    | string | 条件 | 手机号（验证码登录时必填）     |
| code     | string | 条件 | 验证码（验证码登录时必填）     |

### 10.2 获取在线用户列表

**接口路径**: `GET /api/admin/online-users`

**认证要求**: 需要 Token（管理员）

**查询参数**:

| 参数名 | 类型   | 必填 | 说明     |
| ------ | ------ | ---- | -------- |
| page   | number | 否   | 页码     |
| limit  | number | 否   | 每页数量 |

### 10.3 获取仪表盘数据

**接口路径**: `GET /api/admin/dashboard/stats`

**认证要求**: 需要 Token（管理员）

### 10.4 用户管理

**接口路径**: `GET /api/admin/users`

**认证要求**: 需要 Token（管理员）

---

## 11. 支付模块 (/api/payments)

### 11.1 支付宝网页支付

**接口路径**: `POST /api/payments/alipay/web`

**认证要求**: 需要 Token

**请求参数**:

| 参数名   | 类型   | 必填 | 说明   |
| -------- | ------ | ---- | ------ |
| order_id | string | 是   | 订单ID |

**成功响应**:

```json
{
  "success": true,
  "data": {
    "pay_url": "https://alipay.com/pay?..."
  }
}
```

### 11.2 支付宝 App 支付

**接口路径**: `POST /api/payments/alipay/app`

**认证要求**: 需要 Token

**请求参数**:

| 参数名   | 类型   | 必填 | 说明   |
| -------- | ------ | ---- | ------ |
| order_id | string | 是   | 订单ID |

**成功响应**:

```json
{
  "success": true,
  "data": {
    "order_str": "alipay_sdk=...&..."
  }
}
```

---

## 12. 缓存管理模块 (/api/cache)

### 12.1 清除用户缓存

**接口路径**: `DELETE /api/cache/user`

**认证要求**: 需要 Token

**请求参数**:

| 参数名  | 类型   | 必填 | 说明   |
| ------- | ------ | ---- | ------ |
| user_id | string | 是   | 用户ID |

---

## 错误码说明

| 错误码               | 说明         |
| -------------------- | ------------ |
| TOKEN_MISSING        | Token 缺失   |
| TOKEN_EXPIRED        | Token 已过期 |
| TOKEN_INVALID        | Token 无效   |
| INSUFFICIENT_CREDITS | 积分不足     |
| ACCOUNT_BANNED       | 账户已被封禁 |
| NOT_FOUND            | 资源不存在   |
| PERMISSION_DENIED    | 权限不足     |
| RATE_LIMIT_EXCEEDED  | 请求过于频繁 |
| VALIDATION_ERROR     | 参数验证失败 |

---

## 版本历史

| 版本  | 日期       | 说明     |
| ----- | ---------- | -------- |
| 1.0.0 | 2025-01-06 | 初始版本 |

---

## 附录

### A. 工具分类

- `image`: 图片处理
- `video`: 视频处理
- `text`: 文本生成

### B. 积分类型

- `subscription`: 订阅积分（与订阅有效期绑定）
- `reward`: 奖励积分（永久有效）

### C. 订阅状态

- `active`: 有效
- `expired`: 已过期
- `cancelled`: 已取消
