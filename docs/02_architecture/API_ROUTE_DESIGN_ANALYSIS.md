# API 路由设计分析报告

## 当前路由设计问题

### 1. 路由分散问题
**问题**：奖励积分和订阅积分的操作路由分散在 `/api/admin/users/:id/` 下，不够统一。

**当前设计**：
```
POST /api/admin/users/:id/grant-reward-credits      # 发放奖励积分
POST /api/admin/users/:id/grant-subscription-credits # 发放订阅积分
POST /api/admin/users/:id/deduct-reward-credits    # 扣除奖励积分
POST /api/admin/users/:id/deduct-subscription-credits # 扣除订阅积分
GET  /api/admin/users/:id/credit-details            # 获取积分详情
```

**问题分析**：
- 路由路径过长，不够简洁
- 积分相关操作应该集中在 `/api/credits` 路由下
- 缺少冻结/解冻积分的专门接口
- 缺少查询冻结积分列表的接口

### 2. 缺少的接口

#### 2.1 冻结积分相关接口
- ❌ `GET /api/credits/frozen` - 获取冻结积分列表
- ❌ `POST /api/credits/:userId/freeze` - 手动冻结积分（管理员）
- ❌ `POST /api/credits/:userId/unfreeze` - 手动解冻积分（管理员）
- ❌ `GET /api/credits/:userId/frozen` - 获取用户冻结积分详情

#### 2.2 奖励积分相关接口
- ✅ `POST /api/admin/users/:id/grant-reward-credits` - 已存在
- ✅ `POST /api/admin/users/:id/deduct-reward-credits` - 已存在
- ❌ `GET /api/credits/:userId/reward` - 获取用户奖励积分详情
- ❌ `GET /api/credits/reward/stats` - 获取奖励积分统计

#### 2.3 订阅积分相关接口
- ✅ `POST /api/admin/users/:id/grant-subscription-credits` - 已存在
- ✅ `POST /api/admin/users/:id/deduct-subscription-credits` - 已存在
- ❌ `GET /api/credits/:userId/subscription` - 获取用户订阅积分详情
- ❌ `GET /api/credits/subscription/stats` - 获取订阅积分统计

## 推荐的规范化路由设计

### 方案一：统一到 `/api/credits` 路由（推荐）

```
# 积分详情查询
GET  /api/credits/:userId/details              # 获取用户积分详情（包含奖励、订阅、冻结）
GET  /api/credits/:userId/reward               # 获取用户奖励积分详情
GET  /api/credits/:userId/subscription         # 获取用户订阅积分详情
GET  /api/credits/:userId/frozen               # 获取用户冻结积分详情

# 奖励积分操作（管理员）
POST /api/credits/:userId/reward/grant         # 发放奖励积分
POST /api/credits/:userId/reward/deduct        # 扣除奖励积分
GET  /api/credits/reward/stats                 # 获取奖励积分统计

# 订阅积分操作（管理员）
POST /api/credits/:userId/subscription/grant   # 发放订阅积分
POST /api/credits/:userId/subscription/deduct  # 扣除订阅积分
GET  /api/credits/subscription/stats           # 获取订阅积分统计

# 冻结积分操作（管理员）
POST /api/credits/:userId/freeze                # 冻结积分（手动）
POST /api/credits/:userId/unfreeze              # 解冻积分（手动）
GET  /api/credits/frozen                         # 获取所有冻结积分列表（管理员）
GET  /api/credits/frozen/expiring                # 获取即将过期的冻结积分（管理员）
```

### 方案二：保持现有结构，补充缺失接口

```
# 保持现有用户路由
POST /api/admin/users/:id/grant-reward-credits
POST /api/admin/users/:id/grant-subscription-credits
POST /api/admin/users/:id/deduct-reward-credits
POST /api/admin/users/:id/deduct-subscription-credits
GET  /api/admin/users/:id/credit-details

# 在 /api/credits 下补充冻结积分接口
POST /api/credits/:userId/freeze                # 冻结积分
POST /api/credits/:userId/unfreeze              # 解冻积分
GET  /api/credits/:userId/frozen                 # 获取用户冻结积分
GET  /api/credits/frozen                          # 获取所有冻结积分（管理员）
GET  /api/credits/frozen/expiring                # 获取即将过期的冻结积分
```

## 建议采用的方案

**推荐采用方案一**，原因：
1. 路由更加统一和规范
2. 所有积分相关操作集中管理
3. 符合 RESTful 设计原则
4. 便于后续扩展和维护

## 实施建议

1. **第一阶段**：补充缺失的冻结积分接口
2. **第二阶段**：逐步迁移现有接口到 `/api/credits` 路由
3. **第三阶段**：保持向后兼容，同时标记旧接口为 deprecated

