# 推广系统使用指南

## 系统概述

推广系统允许用户通过邀请新用户注册来获得积分奖励。系统会在用户首次注册时自动生成唯一的推广码。

---

## 后端接口

### 1. 获取当前用户的推广码

**接口**: `GET /api/referral/my-referral-code`

**认证**: 需要 Bearer Token

**响应示例**:
```json
{
  "success": true,
  "data": {
    "referralCode": "ABC12345",
    "code": "ABC12345"
  }
}
```

**说明**:
- 如果用户还没有推广码，接口会自动生成一个
- 推广码格式：8位大写字母和数字组合
- 推广码全局唯一

---

### 2. 获取用户推广数据

**接口**: `GET /api/referral/user/:userId`

**认证**: 需要 Bearer Token

**响应示例**:
```json
{
  "success": true,
  "data": {
    "referral_code": "ABC12345",
    "stats": {
      "total_referrals": 10,
      "total_earnings": 500
    }
  }
}
```

---

### 3. 获取推广列表

**接口**: `GET /api/referral/list/:userId`

**认证**: 需要 Bearer Token

**参数**:
- `page`: 页码（默认1）
- `limit`: 每页数量（默认20）

**响应示例**:
```json
{
  "success": true,
  "data": {
    "items": [
      {
        "_id": "user_id",
        "username": "用户名",
        "avatar": "头像URL",
        "created_at": "2025-11-17T00:00:00.000Z"
      }
    ],
    "total": 10,
    "page": 1,
    "limit": 20
  }
}
```

---

### 4. 获取推广积分记录

**接口**: `GET /api/referral/credits/:userId`

**认证**: 需要 Bearer Token

**参数**:
- `page`: 页码（默认1）
- `limit`: 每页数量（默认20）

**响应示例**:
```json
{
  "success": true,
  "data": {
    "items": [
      {
        "user_id": "user_id",
        "amount": 50,
        "type": "referral_reward",
        "description": "推广奖励：邀请用户xxx",
        "created_at": "2025-11-17T00:00:00.000Z"
      }
    ],
    "total": 5,
    "page": 1,
    "limit": 20
  }
}
```

---

### 5. 验证推广码

**接口**: `POST /api/referral/code/validate`

**认证**: 不需要

**请求体**:
```json
{
  "code": "ABC12345"
}
```

**响应示例**:
```json
{
  "success": true,
  "valid": true,
  "referrer": {
    "username": "推广者用户名",
    "avatar": "头像URL"
  }
}
```

---

## 奖励规则

### 1. 新用户注册奖励
- **奖励对象**: 新用户
- **奖励积分**: 50积分
- **触发条件**: 注册时填写有效的推广码

### 2. 推广者注册奖励
- **奖励对象**: 推广者
- **奖励积分**: 50积分
- **触发条件**: 被邀请用户成功注册

### 3. 首次购买奖励 ✅
- **奖励对象**: 推广者
- **奖励积分**: 100积分
- **触发条件**: 被邀请用户首次购买积分套餐或订阅
- **实现位置**: `backend/controllers/paymentController.js` - `processPaymentSuccess()`
- **触发时机**: 支付成功回调处理完成后自动发放

### 推广者总收益
- 邀请1位新用户注册：**50积分**
- 新用户首次购买：**100积分**
- **总计：150积分 / 每位付费用户**

---

## 推广码生成规则

### 生成时机
1. 微信登录新用户注册时自动生成
2. 首次调用 `/api/referral/my-referral-code` 接口时自动生成

### 生成规则
- **长度**: 8位
- **字符集**: ABCDEFGHJKLMNPQRSTUVWXYZ23456789（排除易混淆字符I、O、1、0）
- **唯一性**: 全局唯一，数据库索引保证
- **示例**: `ABC12345`, `XYZ98765`

### 生成代码
```javascript
// 位置: backend/models/User.js
userSchema.statics.generateReferralCode = async function() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  let exists = true;
  
  while (exists) {
    code = '';
    for (let i = 0; i < 8; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    exists = await this.findOne({ referral_code: code });
  }
  
  return code;
};
```

---

## 数据模型

### User Schema 推广相关字段

```javascript
{
  referral_code: {
    type: String,
    unique: true,
    sparse: true  // 允许null值，只对非null值保证唯一
  },
  referred_by: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  referral_stats: {
    total_referrals: { type: Number, default: 0 },
    total_earnings: { type: Number, default: 0 }
  }
}
```

---

## 前端集成

### 1. InviteRewardModal 组件

**位置**: `/frontend/components/User/InviteRewardModal.jsx`

**功能**:
- 显示用户的邀请码
- 复制邀请码到剪贴板（支持跨浏览器）
- 显示活动规则

**使用示例**:
```jsx
import InviteRewardModal from '../User/InviteRewardModal';

<InviteRewardModal
  open={inviteModalVisible}
  onClose={() => setInviteModalVisible(false)}
  user={user}
  onShowLogin={() => setLoginModalVisible(true)}
/>
```

### 2. Header 邀请有礼按钮

**位置**: `/frontend/components/Layout/Header.jsx`

**特性**:
- 橙色渐变设计
- 用户登录后显示
- 点击打开 InviteRewardModal

### 3. Profile 页面邀请码显示

**位置**: `/frontend/pages/Profile.jsx`

**特性**:
- 账户信息Tab中显示邀请码（只读）
- 从 `user.referral_code` 获取

---

## API调用示例

### 前端调用推广码接口

```javascript
// 位置: frontend/services/referralApi.js
import { referralCodeApi } from '../../services/referralApi';

// 获取当前用户邀请码
const response = await referralCodeApi.getMyReferralCode();
if (response.success && response.data) {
  const inviteCode = response.data.referralCode || response.data.code;
  console.log('邀请码:', inviteCode);
}
```

---

## 测试流程

### 1. 测试邀请码生成

```bash
# 登录后调用接口
curl -X GET https://kairos.xingjuai.icu/api/referral/my-referral-code \
  -H "Authorization: Bearer YOUR_TOKEN"

# 期望响应
{
  "success": true,
  "data": {
    "referralCode": "ABC12345",
    "code": "ABC12345"
  }
}
```

### 2. 测试邀请码复制功能

1. 登录系统
2. 点击Header的"邀请有礼"按钮
3. 查看弹窗显示的邀请码
4. 点击"去邀请"按钮
5. 确认提示"邀请码已复制到剪贴板"
6. 粘贴验证是否复制成功

### 3. 测试推广奖励

1. 用户A登录获取邀请码（如：ABC12345）
2. 用户B使用微信登录，在URL中添加state参数：
   ```
   https://kairos.xingjuai.icu/api/auth/wechat/callback?code=xxx&state=ABC12345
   ```
3. 验证：
   - 用户A获得50积分（推广奖励）
   - 用户B获得50积分（注册奖励）
   - 用户A的推广统计增加1

### 4. 测试推广列表

```bash
curl -X GET https://kairos.xingjuai.icu/api/referral/list/USER_ID?page=1&limit=10 \
  -H "Authorization: Bearer YOUR_TOKEN"
```

---

## 故障排查

### 问题1: 404 错误 - Cannot GET /api/referral/my-referral-code

**原因**: 后端接口未部署或路由配置错误

**解决方案**:
1. 确认 `backend/routes/referral.js` 包含新路由
2. 确认 `backend/controllers/referralController.js` 包含 `getMyReferralCode` 方法
3. 重启后端服务: `pm2 restart kairos-backend`
4. 检查后端日志: `pm2 logs kairos-backend`

### 问题2: 邀请码未显示

**原因**: 用户对象未包含 referral_code 字段

**解决方案**:
1. 检查用户登录响应是否包含 referral_code
2. 调用 `/api/referral/my-referral-code` 接口生成推广码
3. 刷新用户信息

### 问题3: 推广奖励未发放

**原因**: 推广关系未正确建立

**解决方案**:
1. 检查新用户的 `referred_by` 字段是否正确
2. 检查推广码是否有效
3. 查看后端日志中的推广奖励处理信息

---

## 数据库查询示例

### 查询用户推广码
```javascript
db.users.findOne(
  { _id: ObjectId("USER_ID") },
  { referral_code: 1, referral_stats: 1 }
)
```

### 查询被某用户推广的所有用户
```javascript
db.users.find(
  { referred_by: ObjectId("USER_ID") },
  { username: 1, created_at: 1 }
)
```

### 查询推广积分记录
```javascript
db.creditrecords.find({
  user_id: ObjectId("USER_ID"),
  type: { $in: ['bonus', 'referral_reward'] }
}).sort({ created_at: -1 })
```

---

## 安全考虑

1. **推广码唯一性**: 数据库索引保证唯一性
2. **自我推广防护**: 不能使用自己的推广码
3. **重复推广防护**: 同一用户只能被推广一次
4. **推广码验证**: 注册时验证推广码有效性
5. **奖励防刷**: 推广奖励只在首次注册时发放

---

## 未来优化建议

1. **推广等级系统**: 根据推广数量设置不同奖励等级
2. **推广排行榜**: 显示推广最多的用户
3. **推广活动**: 定期推广活动，提高奖励
4. **推广链接**: 生成专属推广链接，自动携带推广码
5. **推广数据可视化**: 推广数据图表展示
6. **二级推广**: 推广者的下线再推广，也能获得奖励

---

## 相关文件

### 后端
- `backend/routes/referral.js` - 推广路由配置
- `backend/controllers/referralController.js` - 推广控制器
- `backend/services/referralService.js` - 推广服务
- `backend/models/User.js` - 用户模型（包含推广字段）

### 前端
- `frontend/components/User/InviteRewardModal.jsx` - 邀请弹窗组件
- `frontend/components/Layout/Header.jsx` - Header组件（包含邀请按钮）
- `frontend/pages/Profile.jsx` - 个人中心（显示邀请码）
- `frontend/services/referralApi.js` - 推广API服务

---

## 更新日志

### 2025-11-17
- ✅ 创建 `/api/referral/my-referral-code` 接口
- ✅ 前端添加 InviteRewardModal 组件
- ✅ Header 添加"邀请有礼"按钮
- ✅ Profile 页面显示邀请码
- ✅ 支持自动生成推广码
- ✅ 跨浏览器复制功能（包括iOS）
- ✅ **实现首次购买奖励（100积分）**

---

## 技术支持

如有问题，请查看：
1. 后端日志: `pm2 logs naodong-backend`
2. 前端控制台错误信息
3. 数据库用户记录的 referral_code 字段
4. API响应数据格式

推广系统已完全集成并可用！🎉

