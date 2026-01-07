# 微信扫码登录配置指南

> **遵循奥卡姆剃刀原则**：最小化实现，使用微信官方OAuth2.0标准流程

## 📋 前置要求

1. **注册微信开放平台账号**

   - 访问：https://open.weixin.qq.com/
   - 注册开发者账号（需要企业认证）
2. **创建网站应用**

   - 登录微信开放平台
   - 创建网站应用
   - 获取 `AppID` 和 `AppSecret`
   - 配置授权回调域名（如：`yourdomain.com`）

## ⚙️ 环境变量配置

在 `backend/.env` 文件中添加：

```env
# 微信开放平台配置
WECHAT_APP_ID=wxd61929e760e3b534
WECHAT_APP_SECRET=c205b425e6026bc1fbb3c48b48a95d72
WECHAT_REDIRECT_URI=http://localhost:5173/wx/callback
```

**生产环境配置**：

```env
WECHAT_APP_ID=wxd61929e760e3b534
WECHAT_APP_SECRET=c205b425e6026bc1fbb3c48b48a95d72
WECHAT_REDIRECT_URI=https://yourdomain.com/wx/callback
```

**前端环境变量配置**（`frontend/.env`）：

```env
VITE_WECHAT_APP_ID=wxd61929e760e3b534
```

## 🔄 登录流程

### 1. 前端生成二维码

**方式一：使用微信官方SDK（推荐）**

```html
<!-- 引入微信登录SDK -->
<script src="https://res.wx.qq.com/connect/zh_CN/htmledition/js/wxLogin.js"></script>

<!-- 二维码容器 -->
<div id="wx-qr-container"></div>
```

```javascript
// 初始化微信登录二维码
new WxLogin({
  id: "wx-qr-container",
  appid: "your_app_id",
  scope: "snsapi_login",
  redirect_uri: encodeURIComponent("http://localhost:5173/wx/callback"),
  state: "random_state_string",
  style: "black",
  href: ""
});
```

**方式二：使用后端API获取二维码URL**

```javascript
// 获取二维码URL
const response = await fetch('/api/auth/wechat-qrcode');
const { qr_code_url, state } = await response.json();

// 使用二维码URL生成二维码（可以使用qrcode.js库）
```

### 2. 用户扫码授权

用户使用微信扫码后，微信会重定向到 `redirect_uri`，并携带 `code` 和 `state` 参数。

### 3. 前端处理回调

创建 `frontend/pages/WxCallback.jsx`：

```javascript
import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { message } from 'antd';

const WxCallback = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  useEffect(() => {
    const code = searchParams.get('code');
    const state = searchParams.get('state');

    if (!code) {
      message.error('微信授权失败');
      navigate('/login');
      return;
    }

    // 发送code到后端
    handleWechatLogin(code, state);
  }, []);

  const handleWechatLogin = async (code, state) => {
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:8080'}/api/auth/wechat-login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ code, state })
      });

      const result = await response.json();

      if (result.success && result.data) {
        // 保存token和用户信息
        localStorage.setItem('token', result.data.token);
        localStorage.setItem('user', JSON.stringify(result.data.user));
      
        message.success(result.message || '登录成功！');
        navigate('/');
      } else {
        message.error(result.message || '微信登录失败');
        navigate('/login');
      }
    } catch (error) {
      console.error('微信登录失败:', error);
      message.error('微信登录失败，请重试');
      navigate('/login');
    }
  };

  return <div>正在处理微信登录...</div>;
};

export default WxCallback;
```

### 4. 后端处理授权

后端接收到 `code` 后：

1. 使用 `code` 换取 `access_token` 和 `openid`
2. 使用 `access_token` 和 `openid` 获取用户信息
3. 查找或创建用户
4. 生成JWT token并返回

## 🔒 安全注意事项

1. **State参数验证**：使用state参数防止CSRF攻击
2. **HTTPS**：生产环境必须使用HTTPS
3. **Token存储**：access_token存储在服务端，不返回给前端
4. **错误处理**：妥善处理微信API返回的错误

## 📝 API接口

### 1. 获取微信登录二维码URL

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

### 2. 微信登录回调

```
POST /api/auth/wechat-login
Content-Type: application/json

{
  "code": "微信返回的授权码",
  "state": "state参数（可选）"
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
      "username": "用户名",
      "wechat_openid": "openid",
      "avatar_url": "头像URL",
      ...
    },
    "token": "jwt_token"
  }
}
```

## 🚀 快速开始

1. **安装依赖**（如果还没有安装 `axios`）：
   ```bash
   cd backend
   npm install axios
   ```

2. **配置环境变量**（在 `backend/.env` 中）：
   ```env
   WECHAT_APP_ID=wxd61929e760e3b534
   WECHAT_APP_SECRET=c205b425e6026bc1fbb3c48b48a95d72
   WECHAT_REDIRECT_URI=http://localhost:3000/wx/callback
   ```

3. **前端环境变量配置**（在 `frontend/.env` 中）：
   ```env
   VITE_WECHAT_APP_ID=wxd61929e760e3b534
   VITE_API_URL=http://localhost:10089
   ```

4. 在前端添加微信登录按钮和二维码容器
5. 创建回调页面处理微信重定向
6. 测试登录流程

## 📦 依赖说明

**后端不需要安装微信官方 SDK**，只需要：
- `axios`：用于调用微信 REST API（已包含在依赖中）
- `crypto`：Node.js 内置模块，用于生成随机 state

**前端需要**：
- 微信官方 SDK（通过 CDN 动态加载，无需 npm 安装）

## ⚠️ 注意事项

- 微信开放平台需要企业认证
- 回调域名必须在微信开放平台配置
- 测试环境可以使用本地域名（需要配置hosts）
- 生产环境必须使用备案域名
