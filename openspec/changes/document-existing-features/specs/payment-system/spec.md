## ADDED Requirements

### Requirement: 订单创建

系统 SHALL 在用户选择订阅套餐时创建订单。

系统 SHALL 订单包含以下信息：
- 订单号（order_id）
- 用户 ID（user_id）
- 套餐信息（plan）
- 金额（amount）
- 状态（status：pending、paid、failed）
- 创建时间（created_at）

系统 SHALL 订单有效期为 30 分钟。

#### Scenario: 创建待支付订单

- **WHEN** 用户选择订阅套餐并确认购买
- **THEN** 系统创建订单记录
- **THEN** 系统设置订单状态为 pending
- **THEN** 系统生成唯一订单号
- **THEN** 系统设置订单过期时间为 30 分钟后
- **THEN** 系统返回订单信息

#### Scenario: 订单过期处理

- **WHEN** 订单超过 30 分钟未支付
- **THEN** 系统更新订单状态为 expired
- **THEN** 订单不能再进行支付

### Requirement: 支付宝支付

系统 SHALL 支持支付宝扫码支付。

系统 SHALL 生成支付宝订单并返回支付 URL。

系统 SHALL 支持订单查询和关闭。

#### Scenario: 获取支付链接

- **WHEN** 用户请求获取支付宝支付链接
- **THEN** 系统调用支付宝接口创建订单
- **THEN** 系统获取支付 URL
- **THEN** 系统返回支付 URL 和订单信息

#### Scenario: 支付成功回调

- **WHEN** 支付宝通知支付成功
- **THEN** 系统验证回调签名
- **THEN** 系统查询订单信息
- **THEN** 系统验证订单状态
- **THEN** 系统更新订单状态为 paid
- **THEN** 系统开通用户订阅
- **THEN** 系统发放订阅积分
- **THEN** 系统处理推广奖励（如果有关联推广人）
- **THEN** 系统返回成功响应

#### Scenario: 支付失败处理

- **WHEN** 支付宝通知支付失败
- **THEN** 系统记录支付失败信息
- **THEN** 系统更新订单状态为 failed
- **THEN** 系统通知用户支付失败

### Requirement: 订单查询

系统 SHALL 支持用户查询自己的订单。

系统 SHALL 支持管理员查询所有订单。

#### Scenario: 用户查询订单列表

- **WHEN** 用户请求查询自己的订单
- **THEN** 系统验证用户身份
- **THEN** 系统返回用户订单列表
- **THEN** 系统支持按状态、时间筛选
- **THEN** 系统支持分页

#### Scenario: 管理员查询订单列表

- **WHEN** 管理员请求查询所有订单
- **THEN** 系统验证管理员身份
- **THEN** 系统返回所有订单列表
- **THEN** 系统支持按用户、状态、时间筛选
- **THEN** 系统支持分页和导出

#### Scenario: 查询单个订单详情

- **WHEN** 用户或管理员请求查询单个订单
- **THEN** 系统验证订单存在
- **THEN** 系统验证用户权限（用户只能查自己的订单）
- **THEN** 系统返回完整订单信息

### Requirement: 退款处理

系统 SHALL 支持订单退款。

系统 SHALL 在退款时取消订阅并扣减积分。

#### Scenario: 申请退款

- **WHEN** 用户或管理员申请退款
- **THEN** 系统验证订单状态为 paid
- **THEN** 系统更新订单状态为 refunded
- **THEN** 系统取消用户订阅
- **THEN** 系统扣减已发放的积分
- **THEN** 系统记录退款流水

#### Scenario: 退款到账通知

- **WHEN** 支付宝通知退款到账
- **THEN** 系统验证退款回调签名
- **THEN** 系统查询原订单信息
- **THEN** 系统确认退款金额
- **THEN** 系统记录退款完成

