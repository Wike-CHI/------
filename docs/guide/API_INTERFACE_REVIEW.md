# 后端 API 接口完整文档

> 本文档用于前后端对接，列出所有 214 个接口的完整信息。

## 权限说明

| 认证要求 | 说明 |
|---------|------|
| **无需认证** | 任何人都可以访问 |
| **可选认证** | 有 token 则验证，无 token 也放行 |
| **JWT** | 需要有效的用户或管理员 token |
| **JWT + requireAdmin** | 需要管理员权限 |

---

## 一、认证模块 (auth.js) - 22 个接口

| # | 方法 | 接口路径 | 认证 | 中间件 | 业务说明 |
|---|------|---------|------|-------|---------|
| 1 | POST | `/auth/register` | 无 | registerLimiter, validate | 用户注册 |
| 2 | POST | `/auth/login` | 无 | loginLimiter, validate | 用户登录 |
| 3 | POST | `/auth/admin-login` | 无 | validate | 管理员登录 |
| 4 | GET | `/auth/me` | JWT | authenticateToken | 获取当前用户信息 |
| 5 | POST | `/auth/refresh` | 无 | - | 刷新访问令牌 |
| 6 | GET | `/auth/csrf-token` | JWT | authenticateToken | 获取 CSRF 令牌 |
| 7 | POST | `/auth/change-password` | JWT | authenticateToken, requireCSRF | 修改密码 |
| 8 | POST | `/auth/logout` | 可选 | optionalAuth | 用户登出 |
| 9 | GET | `/auth/sessions` | JWT | authenticateToken | 获取用户会话列表 |
| 10 | POST | `/auth/sessions/remove` | JWT | authenticateToken | 移除特定会话 |
| 11 | POST | `/auth/send-sms-code` | 无 | captchaLimiter, validate | 发送短信验证码 |
| 12 | POST | `/auth/sms/send` | 无 | captchaLimiter, validate | 发送短信验证码（别名） |
| 13 | POST | `/auth/phone-login` | 无 | loginLimiter, validate | 手机号验证码登录 |
| 14 | GET | `/auth/wechat-mp/qrcode` | 无 | - | 获取微信公众号关注登录二维码 |
| 15 | POST | `/auth/wechat-mp/qrcode` | 无 | - | 获取微信公众号关注登录二维码（POST） |
| 16 | GET | `/auth/wechat-mp/status/:sceneId` | 无 | - | 查询微信公众号登录状态 |
| 17 | GET | `/auth/wechat-mp/bind-qrcode` | JWT | authenticateToken | 获取绑定微信二维码 |
| 18 | POST | `/auth/wechat-mp/bind-qrcode` | JWT | authenticateToken | 获取绑定微信二维码（POST） |
| 19 | GET | `/auth/wechat-mp/bind-status/:sceneId` | JWT | authenticateToken | 查询微信绑定状态 |
| 20 | GET | `/auth/wechat-qrcode` | 无 | - | 获取微信公众号登录二维码（兼容路由） |
| 21 | POST | `/auth/wechat-qrcode` | 无 | - | 获取微信公众号登录二维码（兼容路由） |
| 22 | GET | `/auth/check-phone` | 无 | - | 检查手机号是否已注册 |
| 23 | POST | `/auth/heartbeat` | JWT | authenticateToken | 心跳保活 |

---

## 二、用户管理模块 (users.js) - 12 个接口

| # | 方法 | 接口路径 | 认证 | 业务说明 |
|---|------|---------|------|---------|
| 1 | GET | `/api/users` | JWT + requireAdmin | 获取用户列表（管理员） |
| 2 | GET | `/api/users/stats` | JWT + requireAdmin | 获取用户统计 |
| 3 | POST | `/api/users/batch` | JWT + requireAdmin | 批量操作用户 |
| 4 | GET | `/api/users/:id` | JWT + requireUserOrAdmin | 获取用户详情 |
| 5 | GET | `/api/users/:id/profile-update-permission` | JWT + requireUserOrAdmin | 检查是否可修改资料 |
| 6 | PUT | `/api/users/:id` | JWT + requireUserOrAdmin | 更新用户信息 |
| 7 | POST | `/api/users/:id/avatar` | JWT + requireUserOrAdmin | 上传用户头像 |
| 8 | DELETE | `/api/users/:id` | JWT + requireAdmin | 软删除用户 |
| 9 | GET | `/api/users/:id/credits` | JWT + requireUserOrAdmin | 获取用户积分记录 |
| 10 | GET | `/api/users/:id/generations` | JWT + requireUserOrAdmin | 获取用户 AI 生成历史 |
| 11 | POST | `/api/users/:id/adjust-credits` | JWT + requireAdmin | 管理员调整用户积分 |
| 12 | GET | `/api/users/:id/subscription` | JWT + requireUserOrAdmin | 获取用户订阅信息 |

---

## 三、个人中心模块 (user.js) - 5 个接口

| # | 方法 | 接口路径 | 认证 | 业务说明 |
|---|------|---------|------|---------|
| 1 | GET | `/api/user/orders` | JWT | 获取当前用户订单记录 |
| 2 | GET | `/api/user/works` | JWT | 获取当前用户生成作品 |
| 3 | POST | `/api/user/bind-phone` | JWT | 绑定手机号（首次微信登录） |
| 4 | POST | `/api/user/verify-current-phone` | JWT | 验证当前手机号 |
| 5 | POST | `/api/user/update-phone` | JWT | 更新手机号 |

---

## 四、AI 工具模块 (aiTools.js) - 14 个接口

| # | 方法 | 接口路径 | 认证 | 业务说明 |
|---|------|---------|------|---------|
| 1 | GET | `/api/ai-tools/enabled` | 无 | 获取启用的 AI 工具列表（公开） |
| 2 | GET | `/api/ai-tools` | JWT + requireAdmin | 获取 AI 工具列表（管理员） |
| 3 | GET | `/api/ai-tools/:id` | 可选 | 获取 AI 工具详情 |
| 4 | POST | `/api/ai-tools` | JWT + requireAdmin | 创建 AI 工具 |
| 5 | PUT | `/api/ai-tools/:id` | JWT + requireAdmin | 更新 AI 工具 |
| 6 | DELETE | `/api/ai-tools/:id` | JWT + requireAdmin | 删除 AI 工具 |
| 7 | POST | `/api/ai-tools/:id/toggle` | JWT + requireAdmin | 切换工具启用状态 |
| 8 | GET | `/api/ai-tools/meta/types` | 无 | 获取工具类型列表 |
| 9 | GET | `/api/ai-tools/meta/categories` | 无 | 获取工具分类列表 |
| 10 | GET | `/api/ai-tools/meta/stats` | JWT + requireAdmin | 获取工具统计 |
| 11 | POST | `/api/ai-tools/:id/test` | JWT + requireAdmin | 测试工具可用性 |
| 12 | POST | `/api/ai-tools/batch` | JWT + requireAdmin | 批量操作工具 |
| 13 | POST | `/api/ai-tools/:id/preview-prompt` | JWT + requireAdmin | 预览提示词 |
| 14 | GET | `/api/ai-tools/meta/builtin-prompts` | JWT + requireAdmin | 获取内置提示词模板 |

---

## 五、AI 模型模块 (aiModels.js) - 13 个接口

| # | 方法 | 接口路径 | 认证 | 业务说明 |
|---|------|---------|------|---------|
| 1 | GET | `/api/ai-models` | JWT + requireAdmin | 获取 AI 模型列表 |
| 2 | GET | `/api/ai-models/:id` | JWT + requireAdmin | 获取 AI 模型详情 |
| 3 | POST | `/api/ai-models` | JWT + requireAdmin | 创建 AI 模型 |
| 4 | PUT | `/api/ai-models/:id` | JWT + requireAdmin | 更新 AI 模型 |
| 5 | DELETE | `/api/ai-models/:id` | JWT + requireAdmin | 删除 AI 模型 |
| 6 | GET | `/api/ai-models/meta/vendors` | JWT + requireAdmin | 获取厂商列表 |
| 7 | GET | `/api/ai-models/meta/stats` | JWT + requireAdmin | 获取模型统计 |
| 8 | GET | `/api/ai-models/meta/template-presets` | JWT + requireAdmin | 获取模板预设 |
| 9 | GET | `/api/ai-models/tool/:tool_id/bindings` | JWT + requireAdmin | 获取工具绑定的模型列表 |
| 10 | POST | `/api/ai-models/tool/:tool_id/bind` | JWT + requireAdmin | 为工具绑定模型 |
| 11 | PUT | `/api/ai-models/binding/:binding_id` | JWT + requireAdmin | 更新工具模型绑定 |
| 12 | DELETE | `/api/ai-models/binding/:binding_id` | JWT + requireAdmin | 解绑模型 |
| 13 | POST | `/api/ai-models/binding/:binding_id/set-default` | JWT + requireAdmin | 设置默认模型 |

---

## 六、积分模块 (credits.js) - 22 个接口

| # | 方法 | 接口路径 | 认证 | 业务说明 |
|---|------|---------|------|---------|
| 1 | GET | `/api/credits` | JWT | 获取积分记录列表 |
| 2 | GET | `/api/credits/history` | JWT | 获取积分历史 |
| 3 | GET | `/api/credits/balance` | JWT | 获取积分余额 |
| 4 | POST | `/api/credits/adjust` | JWT + requireAdmin | 管理员调整用户积分 |
| 5 | POST | `/api/credits/batch-adjust` | JWT + requireAdmin | 批量调整用户积分 |
| 6 | GET | `/api/credits/stats` | JWT | 获取积分统计 |
| 7 | GET | `/api/credits/type-stats` | JWT | 获取积分类型统计 |
| 8 | GET | `/api/credits/leaderboard` | JWT | 获取积分排行榜 |
| 9 | GET | `/api/credits/export` | JWT | 导出积分记录 |
| 10 | GET | `/api/credits/transactions` | JWT + requireAdmin | 获取交易记录（管理员） |
| 11 | GET | `/api/credits/flows` | JWT + requireAdmin | 获取所有用户积分流水 |
| 12 | GET | `/api/credits/frozen/list` | JWT + requireAdmin | 获取冻结积分列表 |
| 13 | GET | `/api/credits/reward/stats` | JWT + requireAdmin | 获取奖励积分统计 |
| 14 | GET | `/api/credits/subscription/stats` | JWT + requireAdmin | 获取订阅积分统计 |
| 15 | GET | `/api/credits/:userId/details` | JWT + requireUserOrAdmin | 获取用户积分详情 |
| 16 | GET | `/api/credits/:userId/reward` | JWT + requireUserOrAdmin | 获取用户奖励积分 |
| 17 | POST | `/api/credits/:userId/reward/grant` | JWT + requireAdmin | 发放奖励积分 |
| 18 | POST | `/api/credits/:userId/reward/deduct` | JWT + requireAdmin | 扣除奖励积分 |
| 19 | GET | `/api/credits/:userId/subscription` | JWT + requireUserOrAdmin | 获取用户订阅积分 |
| 20 | POST | `/api/credits/:userId/subscription/grant` | JWT + requireAdmin | 发放订阅积分 |
| 21 | POST | `/api/credits/:userId/subscription/deduct` | JWT + requireAdmin | 扣除订阅积分 |
| 22 | GET | `/api/credits/:userId/frozen` | JWT + requireUserOrAdmin | 获取用户冻结积分 |
| 23 | POST | `/api/credits/:userId/freeze` | JWT + requireAdmin | 冻结用户积分 |
| 24 | POST | `/api/credits/:userId/unfreeze` | JWT + requireAdmin | 解冻用户积分 |

---

## 七、支付模块 (payments.js) - 11 个接口

| # | 方法 | 接口路径 | 认证 | 业务说明 |
|---|------|---------|------|---------|
| 1 | POST | `/api/payments/alipay/create` | JWT | 创建支付宝 PC 端订单 |
| 2 | POST | `/api/payments/alipay/qrcode/create` | JWT | 创建支付宝扫码订单 |
| 3 | GET | `/api/payments/alipay/query/:orderNo` | JWT | 查询交易状态 |
| 4 | POST | `/api/payments/alipay/notify` | 无 | 支付宝支付回调 |
| 5 | POST | `/api/payments/alipay/gateway` | 无 | 支付宝应用网关 |
| 6 | GET | `/api/payments/alipay/gateway` | 无 | 支付宝应用网关 |
| 7 | GET | `/api/payments/orders/:orderNo/status` | JWT | 查询支付订单状态 |
| 8 | GET | `/api/payments/orders` | JWT | 获取用户支付订单列表 |
| 9 | GET | `/api/payments/admin/orders` | JWT + requireAdmin | 获取所有支付订单（管理员） |
| 10 | GET | `/api/payments/admin/stats` | JWT + requireAdmin | 获取支付订单统计 |

---

## 八、订阅模块 (subscriptions.js) - 18 个接口

| # | 方法 | 接口路径 | 认证 | 业务说明 |
|---|------|---------|------|---------|
| 1 | GET | `/api/subscriptions/admin/stats` | JWT + requireAdmin | 获取订阅管理统计 |
| 2 | GET | `/api/subscriptions/admin/expiring-users` | JWT + requireAdmin | 获取订阅即将到期用户 |
| 3 | GET | `/api/subscriptions/admin/frozen-credits-expiring` | JWT + requireAdmin | 获取冻结积分即将清理用户 |
| 4 | POST | `/api/subscriptions/admin/scheduled-task` | JWT + requireAdmin | 管理定时任务 |
| 5 | POST | `/api/subscriptions/admin/notify-expiry` | JWT + requireAdmin | 发送到期通知 |
| 6 | POST | `/api/subscriptions/admin/notify-credit-freeze` | JWT + requireAdmin | 发送冻结积分通知 |
| 7 | POST | `/api/subscriptions/admin/clean-user-frozen-credits/:userId` | JWT + requireAdmin | 清理用户冻结积分 |
| 8 | GET | `/api/subscriptions/admin/notification-config` | JWT + requireAdmin | 获取通知配置 |
| 9 | PUT | `/api/subscriptions/admin/notification-config` | JWT + requireAdmin | 更新通知配置 |
| 10 | GET | `/api/subscriptions/plans` | 可选 | 获取订阅套餐列表 |
| 11 | POST | `/api/subscriptions/plans` | JWT + requireAdmin | 创建订阅套餐 |
| 12 | PUT | `/api/subscriptions/plans/:id` | JWT + requireAdmin | 更新订阅套餐 |
| 13 | DELETE | `/api/subscriptions/plans/:id` | JWT + requireAdmin | 删除订阅套餐 |
| 14 | GET | `/api/subscriptions/current` | JWT | 获取当前用户订阅信息 |
| 15 | GET | `/api/subscriptions/meta/expiring` | JWT + requireAdmin | 获取即将到期订阅 |
| 16 | POST | `/api/subscriptions/batch` | JWT + requireAdmin | 批量操作订阅 |
| 17 | POST | `/api/subscriptions` | JWT | 创建订阅 |
| 18 | POST | `/api/subscriptions/:id/cancel` | JWT | 取消订阅 |
| 19 | POST | `/api/subscriptions/:id/renew` | JWT | 续费订阅 |

---

## 九、推广模块 (referral.js) - 5 个接口

| # | 方法 | 接口路径 | 认证 | 业务说明 |
|---|------|---------|------|---------|
| 1 | GET | `/api/referral/my-referral-code` | JWT | 获取当前用户推广码 |
| 2 | GET | `/api/referral/user/:userId` | JWT | 获取用户推广数据 |
| 3 | GET | `/api/referral/list/:userId` | JWT | 获取推广列表 |
| 4 | GET | `/api/referral/credits/:userId` | JWT | 获取推广积分记录 |
| 5 | POST | `/api/referral/code/validate` | 无 | 验证推广码 |

---

## 十、文件管理模块 (files.js) - 4 个接口

| # | 方法 | 接口路径 | 认证 | 业务说明 |
|---|------|---------|------|---------|
| 1 | POST | `/api/files/upload/image` | JWT + requireAdmin | 上传图片（管理员） |
| 2 | POST | `/api/files/upload` | JWT + requireAdmin | 上传文件（管理员） |
| 3 | GET | `/api/files/site-resource/:filename` | 无 | 获取网站资源 |
| 4 | GET | `/api/files/placeholder/:filename` | 无 | 获取占位图 |

---

## 十一、AI 生成模块 (aiGeneration.js) - 8 个接口

| # | 方法 | 接口路径 | 认证 | 业务说明 |
|---|------|---------|------|---------|
| 1 | POST | `/api/ai-generation/generate/:toolKey` | JWT | 使用工具生成图片 |
| 2 | GET | `/api/ai-generation/health` | 无 | AI 生成服务健康检查 |
| 3 | POST | `/api/ai-generation/preview/:toolKey` | JWT | 预览生成效果 |
| 4 | GET | `/api/ai-generation/history` | JWT | 获取生成历史 |
| 5 | GET | `/api/ai-generation/history/:recordId` | JWT | 获取生成记录详情 |
| 6 | DELETE | `/api/ai-generation/history/:recordId` | JWT | 删除生成记录 |
| 7 | GET | `/api/ai-generation/stats` | JWT | 获取生成统计 |
| 8 | GET | `/api/ai-generation/tasks` | JWT | 获取用户任务列表 |

---

## 十二、管理员仪表板模块 (admin/dashboard.js) - 3 个接口

| # | 方法 | 接口路径 | 认证 | 业务说明 |
|---|------|---------|------|---------|
| 1 | GET | `/api/admin/dashboard/stats` | JWT + requireAdmin | 获取仪表板统计 |
| 2 | GET | `/api/admin/dashboard/charts` | JWT + requireAdmin | 获取图表数据 |
| 3 | GET | `/api/admin/dashboard/activities` | JWT + requireAdmin | 获取最近活动 |

---

## 十三、管理员推广管理模块 (admin/referral.js) - 7 个接口

| # | 方法 | 接口路径 | 认证 | 业务说明 |
|---|------|---------|------|---------|
| 1 | GET | `/api/admin/referral/overview` | JWT + requireAdmin | 获取推广数据概览 |
| 2 | GET | `/api/admin/referral/list` | JWT + requireAdmin | 获取推广关系列表 |
| 3 | GET | `/api/admin/referral/invite-records` | JWT + requireAdmin | 获取邀请记录列表 |
| 4 | GET | `/api/admin/referral/top-referrers` | JWT + requireAdmin | 获取推广排行榜 |
| 5 | GET | `/api/admin/referral/user/:userId` | JWT + requireAdmin | 获取用户推广详情 |
| 6 | DELETE | `/api/admin/referral/relation/:userId` | JWT + requireAdmin | 删除推广关系 |
| 7 | GET | `/api/admin/referral/chart-data` | JWT + requireAdmin | 获取图表数据 |

---

## 十四、管理员在线用户模块 (admin/online.js) - 2 个接口

| # | 方法 | 接口路径 | 认证 | 业务说明 |
|---|------|---------|------|---------|
| 1 | GET | `/api/admin/online/stats` | JWT + requireAdmin | 获取在线用户统计 |
| 2 | GET | `/api/admin/online` | JWT + requireAdmin | 获取在线用户列表 |

---

## 十五、缓存管理模块 (cache.js) - 16 个接口

| # | 方法 | 接口路径 | 认证 | 业务说明 |
|---|------|---------|------|---------|
| 1 | GET | `/api/cache/health` | 无 | 缓存健康检查 |
| 2 | GET | `/api/cache/stats/today` | JWT + requireAdmin | 获取今日实时统计 |
| 3 | GET | `/api/cache/leaderboard/generations` | JWT + requireAdmin | 获取生成排行榜 |
| 4 | GET | `/api/cache/leaderboard/credits` | JWT + requireAdmin | 获取积分消耗排行榜 |
| 5 | POST | `/api/cache/refresh/platform-config` | JWT + requireAdmin | 刷新平台配置缓存 |
| 6 | POST | `/api/cache/refresh/model-config` | JWT + requireAdmin | 刷新模型配置缓存 |
| 7 | POST | `/api/cache/refresh/tools-list` | JWT + requireAdmin | 刷新工具列表缓存 |
| 8 | POST | `/api/cache/clear` | JWT + requireAdmin | 清除缓存 |
| 9 | GET | `/api/cache/stats` | JWT + requireAdmin | 获取缓存统计信息 |
| 10 | GET | `/api/cache/stats/:namespace` | JWT + requireAdmin | 获取命名空间缓存统计 |
| 11 | GET | `/api/cache/performance` | JWT + requireAdmin | 获取缓存性能报告 |
| 12 | POST | `/api/cache/stats/reset` | JWT + requireAdmin | 重置缓存统计 |
| 13 | GET | `/api/cache/warmup/status` | JWT + requireAdmin | 获取缓存预热状态 |
| 14 | POST | `/api/cache/warmup` | JWT + requireAdmin | 手动触发缓存预热 |
| 15 | GET | `/api/cache/namespaces` | JWT + requireAdmin | 获取缓存命名空间列表 |

---

## 十六、缓存统计模块 (cacheStats.js) - 7 个接口

| # | 方法 | 接口路径 | 认证 | 业务说明 |
|---|------|---------|------|---------|
| 1 | GET | `/api/cache/stats` | JWT + requireAdmin | 获取缓存统计信息 |
| 2 | GET | `/api/cache/stats/:namespace` | JWT + requireAdmin | 获取指定命名空间统计 |
| 3 | GET | `/api/cache/performance` | JWT + requireAdmin | 获取缓存性能报告 |
| 4 | POST | `/api/cache/reset` | JWT + requireAdmin | 重置缓存统计 |
| 5 | GET | `/api/cache/warmup/status` | JWT + requireAdmin | 获取缓存预热状态 |
| 6 | POST | `/api/cache/warmup` | JWT + requireAdmin | 手动触发缓存预热 |
| 7 | GET | `/api/cache/namespaces` | JWT + requireAdmin | 获取缓存命名空间列表 |

---

## 十七、积分套餐模块 (creditPackages.js) - 5 个接口

| # | 方法 | 接口路径 | 认证 | 业务说明 |
|---|------|---------|------|---------|
| 1 | GET | `/api/credit-packages` | JWT | 获取积分套餐列表 |
| 2 | POST | `/api/credit-packages` | JWT + requireAdmin | 创建积分套餐 |
| 3 | PUT | `/api/credit-packages/:id` | JWT + requireAdmin | 更新积分套餐 |
| 4 | DELETE | `/api/credit-packages/:id` | JWT + requireAdmin | 删除积分套餐 |
| 5 | POST | `/api/credit-packages/purchase` | JWT | 购买积分套餐 |

---

## 十八、预设模块 (presets.js) - 8 个接口

| # | 方法 | 接口路径 | 认证 | 业务说明 |
|---|------|---------|------|---------|
| 1 | GET | `/api/presets` | 无 | 获取预设列表（公开） |
| 2 | GET | `/api/presets/admin` | JWT + requireAdmin | 获取所有预设（管理员） |
| 3 | GET | `/api/presets/:id` | JWT + requireAdmin | 获取单个预设 |
| 4 | POST | `/api/presets` | JWT + requireAdmin | 创建预设 |
| 5 | PUT | `/api/presets/:id` | JWT + requireAdmin | 更新预设 |
| 6 | DELETE | `/api/presets/:id` | JWT + requireAdmin | 删除预设 |
| 7 | PATCH | `/api/presets/order` | JWT + requireAdmin | 批量更新预设顺序 |
| 8 | POST | `/api/presets/batch-delete` | JWT + requireAdmin | 批量删除预设 |

---

## 十九、提示词模板模块 (promptTemplates.js) - 7 个接口

| # | 方法 | 接口路径 | 认证 | 业务说明 |
|---|------|---------|------|---------|
| 1 | GET | `/api/prompt-templates` | JWT + requireAdmin | 获取模板库列表 |
| 2 | GET | `/api/prompt-templates/:id` | JWT + requireAdmin | 获取模板详情 |
| 3 | POST | `/api/prompt-templates` | JWT + requireAdmin | 创建模板 |
| 4 | PUT | `/api/prompt-templates/:id` | JWT + requireAdmin | 更新模板 |
| 5 | DELETE | `/api/prompt-templates/:id` | JWT + requireAdmin | 删除模板 |
| 6 | POST | `/api/prompt-templates/:templateId/apply` | JWT + requireAdmin | 应用模板到工具 |
| 7 | GET | `/api/prompt-templates/meta/categories` | JWT + requireAdmin | 获取分类列表 |

---

## 二十、提示词版本模块 (promptVersions.js) - 5 个接口

| # | 方法 | 接口路径 | 认证 | 业务说明 |
|---|------|---------|------|---------|
| 1 | GET | `/api/prompt-versions/tool/:toolId` | JWT + requireAdmin | 获取工具版本历史 |
| 2 | GET | `/api/prompt-versions/:versionId` | JWT + requireAdmin | 获取版本详情 |
| 3 | POST | `/api/prompt-versions/tool/:toolId` | JWT + requireAdmin | 创建新版本 |
| 4 | POST | `/api/prompt-versions/tool/:toolId/rollback` | JWT + requireAdmin | 回滚到指定版本 |
| 5 | GET | `/api/prompt-versions/tool/:toolId/compare` | JWT + requireAdmin | 比较两个版本 |

---

## 二十一、系统配置模块 (system.js) - 13 个接口

| # | 方法 | 接口路径 | 认证 | 业务说明 |
|---|------|---------|------|---------|
| 1 | GET | `/api/system/stats` | JWT + requireAdmin | 获取系统统计信息 |
| 2 | GET | `/api/system/config` | JWT + requireAdmin | 获取系统配置 |
| 3 | POST | `/api/system/config` | JWT + requireAdmin | 更新系统配置 |
| 4 | POST | `/api/system/config/batch` | JWT + requireAdmin | 批量更新系统配置 |
| 5 | POST | `/api/system/config/reset` | JWT + requireAdmin | 重置系统配置 |
| 6 | GET | `/api/system/privacy-policy` | 无 | 获取隐私协议 |
| 7 | GET | `/api/system/service-agreement` | 无 | 获取服务协议 |
| 8 | GET | `/api/system/referral-rules` | 无 | 获取邀请规则说明 |
| 9 | GET | `/api/system/site-config` | 无 | 获取网站基础配置 |
| 10 | POST | `/api/system/database/backup` | JWT + requireAdmin | 备份数据库 |
| 11 | POST | `/api/system/database/optimize` | JWT + requireAdmin | 优化数据库 |
| 12 | POST | `/api/system/database/rebuild-indexes` | JWT + requireAdmin | 重建索引 |
| 13 | GET | `/api/system/database/stats` | JWT + requireAdmin | 获取数据库统计 |

---

## 二十二、API 密钥模块 (apiKeys.js) - 7 个接口

| # | 方法 | 接口路径 | 认证 | 业务说明 |
|---|------|---------|------|---------|
| 1 | GET | `/api/api-keys` | JWT + requireAdmin | 获取 API 密钥列表 |
| 2 | GET | `/api/api-keys/:id` | JWT + requireAdmin | 获取 API 密钥详情 |
| 3 | POST | `/api/api-keys` | JWT + requireAdmin | 创建 API 密钥 |
| 4 | PUT | `/api/api-keys/:id` | JWT + requireAdmin | 更新 API 密钥 |
| 5 | DELETE | `/api/api-keys/:id` | JWT + requireAdmin | 删除 API 密钥 |
| 6 | POST | `/api/api-keys/:id/set-default` | JWT + requireAdmin | 设置默认密钥 |
| 7 | POST | `/api/api-keys/:id/test` | JWT + requireAdmin | 测试 API 密钥 |

---

## 二十三、AI 统计模块 (aiStats.js) - 4 个接口

| # | 方法 | 接口路径 | 认证 | 业务说明 |
|---|------|---------|------|---------|
| 1 | GET | `/api/ai-stats/tool-usage` | JWT + requireAdmin | 获取工具使用统计 |
| 2 | GET | `/api/ai-stats/user-credits/:userId` | JWT + requireAdmin | 获取用户积分消费统计 |
| 3 | GET | `/api/ai-stats/all-user-credits` | JWT + requireAdmin | 获取所有用户积分统计 |
| 4 | GET | `/api/ai-stats/personal` | JWT | 获取当前用户个人统计 |

---

## 二十四、A/B 测试模块 (abTests.js) - 7 个接口

| # | 方法 | 接口路径 | 认证 | 业务说明 |
|---|------|---------|------|---------|
| 1 | GET | `/api/ab-tests/tool/:toolId` | JWT + requireAdmin | 获取工具 A/B 测试列表 |
| 2 | GET | `/api/ab-tests/:testId` | JWT + requireAdmin | 获取测试详情 |
| 3 | POST | `/api/ab-tests/tool/:toolId` | JWT + requireAdmin | 创建 A/B 测试 |
| 4 | POST | `/api/ab-tests/:testId/start` | JWT + requireAdmin | 开始测试 |
| 5 | POST | `/api/ab-tests/:testId/complete` | JWT + requireAdmin | 结束测试 |
| 6 | POST | `/api/ab-tests/:testId/pause` | JWT + requireAdmin | 暂停测试 |
| 7 | GET | `/api/ab-tests/:testId/stats` | JWT + requireAdmin | 获取测试统计 |

---

## 接口统计汇总

| 模块 | 接口数量 |
|------|---------|
| 认证模块 | 23 |
| 用户管理模块 | 12 |
| 个人中心模块 | 5 |
| AI 工具模块 | 14 |
| AI 模型模块 | 13 |
| 积分模块 | 24 |
| 支付模块 | 10 |
| 订阅模块 | 19 |
| 推广模块 | 5 |
| 文件管理模块 | 4 |
| AI 生成模块 | 8 |
| 管理员仪表板模块 | 3 |
| 管理员推广管理模块 | 7 |
| 管理员在线用户模块 | 2 |
| 缓存管理模块 | 15 |
| 缓存统计模块 | 7 |
| 积分套餐模块 | 5 |
| 预设模块 | 8 |
| 提示词模板模块 | 7 |
| 提示词版本模块 | 5 |
| 系统配置模块 | 13 |
| API 密钥模块 | 7 |
| AI 统计模块 | 4 |
| A/B 测试模块 | 7 |
| **总计** | **214** |

---

## 分类快速索引

### 业务接口（前端用户使用）
- 认证: `/auth/*`
- 个人中心: `/api/user/*`
- AI 生成: `/api/ai-generation/*`
- 积分: `/api/credits/*` (用户部分)
- 订阅: `/api/subscriptions/*` (用户部分)
- 支付: `/api/payments/*` (用户部分)
- 推广: `/api/referral/*`
- 预设查询: `/api/presets` (GET)
- AI 工具公开查询: `/api/ai-tools/enabled`, `/api/ai-tools/:id`
- 公开配置: `/api/system/privacy-policy`, `/api/system/service-agreement`, `/api/system/site-config`

### 管理后台接口（后台管理员使用）
- 用户管理: `/api/users/*`, `/api/users/:id/*`
- AI 工具管理: `/api/ai-tools/*` (非 enabled 和 :id GET)
- AI 模型: `/api/ai-models/*`
- 积分管理: `/api/credits/transactions`, `/api/credits/flows` 等
- 订阅管理: `/api/subscriptions/admin/*`, `/api/subscriptions/plans` (POST/PUT/DELETE)
- 支付管理: `/api/payments/admin/*`
- 文件上传: `/api/files/upload/*`
- 预设管理: `/api/presets/*` (admin 路由)
- 系统配置: `/api/system/*` (除公开配置外)
- 缓存管理: `/api/cache/*`
- 管理员专用: `/api/admin/*`
- 其他管理: `/api/ai-stats/*`, `/api/ab-tests/*`, `/api/prompt-templates/*`, `/api/api-keys/*`
