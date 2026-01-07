# 微信扫码登录实现方案

> **遵循奥卡姆剃刀原则**：最小化实现，使用微信官方OAuth2.0标准流程

## 📋 实现概述

本方案基于微信开放平台的OAuth2.0标准流程，使用微信官方SDK实现扫码登录，代码简洁、安全可靠。

## 🔄 登录流程

```
1. 用户点击"生成微信登录二维码"
   ↓
2. 前端动态加载微信登录SDK
   ↓
3. 使用WxLogin生成二维码（在容器中显示）
   ↓
4. 用户使用微信扫码并授权
   ↓
5. 微信重定向到 /wx/callback?code=xxx&state=xxx
   ↓
6. 前端WxCallback页面获取code
   ↓
7. 前端发送code到后端 /api/auth/wechat-login
   ↓
8. 后端使用code换取access_token和openid
   ↓
9. 后端使用access_token获取用户信息
   ↓
10. 后端查找或创建用户，生成JWT token
   ↓
11. 前端保存token，完成登录
```

## ⚙️ 配置步骤

### 1. 注册微信开放平台

1. 访问：https://open.weixin.qq.com/
2. 注册开发者账号（需要企业认证）
3. 创建网站应用
4. 获取 `AppID` 和 `AppSecret`
5. 配置授权回调域名（如：`yourdomain.com`）

### 2. 后端环境变量

在 `backend/.env` 中添加：

```env
# 微信开放平台配置
WECHAT_APP_ID=your_app_id
WECHAT_APP_SECRET=your_app_secret
WECHAT_REDIRECT_URI=http://localhost:5173/wx/callback
```

**生产环境**：
```env
WECHAT_REDIRECT_URI=https://yourdomain.com/wx/callback
```

### 3. 前端环境变量

在 `frontend/.env` 或 `frontend/.env.local` 中添加：

```env
VITE_WECHAT_APP_ID=your_app_id
```

## 📁 文件结构

```
backend/
  ├── services/
  │   └── wechatService.js          # 微信服务（OAuth2.0流程）
  ├── controllers/
  │   └── authController.js         # 微信登录控制器
  ├── routes/
  │   └── auth.js                   # 微信登录路由
  └── models/
      └── User.js                    # 用户模型（已添加wechat_openid字段）

frontend/
  ├── pages/
  │   └── WxCallback.jsx             # 微信回调页面
  ├── components/
  │   └── User/
  │       └── LoginModal.jsx        # 登录模态框（微信登录UI）
  └── App.jsx                        # 路由配置（已添加/wx/callback路由）
```

## 🔧 API接口

### 1. 微信登录回调

```
POST /api/auth/wechat-login
Content-Type: application/json

{
  "code": "微信返回的授权码",
  "state": "state参数（可选，用于CSRF防护）"
}
```

**响应**：
```json
{
  "success": true,
  "message": "登录成功",
  "data": {
    "user": {
      "_id": "user_id",
      "username": "wx_nickname_123456",
      "wechat_openid": "openid",
      "avatar_url": "头像URL",
      ...
    },
    "token": "jwt_token"
  }
}
```

### 2. 获取微信登录二维码URL（可选）

```
GET /api/auth/wechat-qrcode
```

**响应**：
```json
{
  "success": true,
  "data": {
    "qr_code_url": "https://open.weixin.qq.com/connect/qrconnect?...",
    "state": "random_state_string"
  }
}
```

## 🔒 安全特性

1. **State参数验证**：防止CSRF攻击
2. **HTTPS要求**：生产环境必须使用HTTPS
3. **Token安全**：access_token存储在服务端，不返回给前端
4. **错误处理**：完善的错误处理和用户提示

## 🎯 核心实现

### 后端服务（wechatService.js）

- `getQRCodeUrl(state)`: 生成二维码URL
- `getAccessToken(code)`: 使用code换取access_token
- `getUserInfo(accessToken, openid)`: 获取用户信息
- `refreshAccessToken(refreshToken)`: 刷新token（可选）

### 前端实现

- **动态加载SDK**：按需加载微信登录SDK，减少初始加载时间
- **二维码容器**：使用固定ID的容器，微信SDK自动生成二维码
- **回调处理**：WxCallback页面处理微信重定向，验证state并发送code到后端

## ⚠️ 注意事项

1. **企业认证**：微信开放平台需要企业认证才能创建网站应用
2. **回调域名**：必须在微信开放平台配置回调域名
3. **测试环境**：可以使用本地域名（需要配置hosts）
4. **生产环境**：必须使用备案域名和HTTPS

## 🚀 快速测试

1. 配置环境变量
2. 启动后端服务
3. 启动前端服务
4. 打开登录页面，点击"生成微信登录二维码"
5. 使用微信扫码测试

## 📝 用户模型字段

已添加以下字段到User模型：

- `wechat_openid`: 微信OpenID（唯一标识，用于判断是否绑定微信）
- `wechat_unionid`: 微信UnionID（如果绑定开放平台）
- `wechat_nickname`: 微信昵称（用户可自定义的显示名称）

## 🔄 与现有系统集成

- **自动注册**：首次微信登录自动创建用户
- **自动登录**：已存在用户直接登录
- **用户信息同步**：自动更新头像、昵称等信息
- **JWT认证**：使用统一的JWT token系统

