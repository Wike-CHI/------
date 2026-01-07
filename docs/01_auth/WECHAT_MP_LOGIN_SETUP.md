# 微信公众号关注登录配置指南

## 📋 前置要求

1. **注册并认证微信公众号（服务号）**
   - 访问：https://mp.weixin.qq.com/
   - 注册服务号（需要企业认证）
   - 获取 `AppID` 和 `AppSecret`

2. **配置服务器域名**
   - 在微信公众号后台 → 设置 → 公众号设置 → 功能设置
   - 配置服务器域名（需要备案域名）

## ⚙️ 环境变量配置

在 `backend/.env` 文件中添加：

```env
# 微信公众号配置（用于关注登录）
WECHAT_MP_APP_ID=your_mp_app_id
WECHAT_MP_APP_SECRET=your_mp_app_secret
WECHAT_MP_TOKEN=your_mp_token  # 用于消息验证（自定义，建议使用随机字符串）
WECHAT_MP_ENCODING_AES_KEY=your_encoding_aes_key  # 可选，用于消息加密
```

**生产环境配置**：

```env
WECHAT_MP_APP_ID=your_mp_app_id
WECHAT_MP_APP_SECRET=your_mp_app_secret
WECHAT_MP_TOKEN=your_mp_token
WECHAT_MP_ENCODING_AES_KEY=your_encoding_aes_key
```

## 🔧 微信公众号后台配置

### 1. 配置服务器URL

在微信公众号后台 → 开发 → 基本配置 → 服务器配置：

- **URL**: `https://yourdomain.com/api/wechat-mp/message`
- **Token**: 与 `.env` 中的 `WECHAT_MP_TOKEN` 保持一致
- **EncodingAESKey**: 与 `.env` 中的 `WECHAT_MP_ENCODING_AES_KEY` 保持一致（可选）
- **消息加解密方式**: 选择"安全模式"或"兼容模式"

### 2. 验证服务器配置

点击"提交"后，微信服务器会发送GET请求到您的服务器URL，验证签名。验证成功后，服务器配置即生效。

## 🔄 登录流程

```
1. 用户点击"微信关注登录"
   ↓
2. 前端调用后端接口生成带参数的二维码
   ↓
3. 用户使用微信扫码关注服务号
   ↓
4. 微信服务器推送关注事件到后端
   ↓
5. 后端处理关注事件，完成登录
   ↓
6. 前端轮询检测登录状态
   ↓
7. 登录成功，返回用户信息和token
```

## 📡 API接口

### 1. 生成登录二维码

**接口**: `POST /api/auth/wechat-mp/qrcode`

**请求参数**:
```json
{
  "referral_code": "可选，邀请码"
}
```

**返回数据**:
```json
{
  "success": true,
  "data": {
    "sceneId": "123456",
    "qrCodeUrl": "https://mp.weixin.qq.com/cgi-bin/showqrcode?ticket=xxx",
    "expireSeconds": 2592000
  }
}
```

### 2. 轮询检测登录状态

**接口**: `GET /api/auth/wechat-mp/status/:sceneId`

**返回数据**:
```json
{
  "success": true,
  "status": "pending" | "confirmed",
  "data": {
    "openid": "用户openid",
    "user": {
      "id": "用户ID",
      "username": "用户名",
      "phone": "手机号",
      "avatar": "头像URL",
      "credits": 100
    },
    "token": "JWT token",
    "refreshToken": "刷新token",
    "requires_phone_binding": false
  }
}
```

### 3. 微信消息接收接口（由微信服务器调用）

**接口**: 
- `GET /api/wechat-mp/message` - 验证服务器配置
- `POST /api/wechat-mp/message` - 接收消息和事件

## 📝 注意事项

1. **Token安全**: `WECHAT_MP_TOKEN` 应该使用随机字符串，不要使用容易被猜到的值
2. **消息加密**: 如果启用消息加密，需要配置 `WECHAT_MP_ENCODING_AES_KEY`
3. **Redis依赖**: 登录状态存储在Redis中，确保Redis服务正常运行
4. **二维码有效期**: 临时二维码有效期最长30天，建议定期刷新
5. **服务器配置**: 确保服务器URL可以通过HTTPS访问（微信要求）

## 🔍 故障排查

1. **验证服务器配置失败**
   - 检查 `WECHAT_MP_TOKEN` 是否与微信公众号后台配置一致
   - 检查服务器URL是否正确配置
   - 检查服务器是否可以通过HTTPS访问

2. **无法接收关注事件**
   - 检查服务器配置是否已启用
   - 检查消息加解密方式是否正确
   - 查看服务器日志，确认是否收到微信推送

3. **登录状态无法获取**
   - 检查Redis服务是否正常运行
   - 检查sceneId是否正确传递
   - 查看后端日志，确认关注事件是否已处理

## 📚 参考文档

- [微信公众平台开发文档](https://developers.weixin.qq.com/doc/offiaccount/Getting_Started/Overview.html)
- [接收消息和事件](https://developers.weixin.qq.com/doc/offiaccount/Message_Management/Receiving_standard_messages.html)
- [生成带参数的二维码](https://developers.weixin.qq.com/doc/offiaccount/Account_Management/Generating_a_Parametric_QR_Code.html)

