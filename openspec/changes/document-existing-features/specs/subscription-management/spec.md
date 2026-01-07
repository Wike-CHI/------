## ADDED Requirements

### Requirement: 订阅套餐定义

系统 SHALL 定义多种订阅套餐。

每个套餐包含以下属性：
- 套餐名称（name）
- 积分数量（credits）
- 有效天数（duration_days）
- 价格（price）

系统 SHALL 支持年费会员和月度会员两种套餐。

#### Scenario: 查询可用套餐

- **WHEN** 用户请求查询订阅套餐
- **THEN** 系统返回所有可用套餐列表
- **THEN** 每条套餐记录包含：ID、名称、积分数量、天数、价格

### Requirement: 订阅开通

系统 SHALL 支持用户购买订阅套餐。

系统 SHALL 在购买成功后自动发放积分。

系统 SHALL 记录订阅订单信息。

#### Scenario: 购买订阅

- **WHEN** 用户选择订阅套餐并完成支付
- **THEN** 系统创建订阅记录
- **THEN** 系统设置订阅状态为 active
- **THEN** 系统设置订阅开始日期和结束日期
- **THEN** 系统发放对应积分给用户
- **THEN** 系统更新用户可用积分余额
- **THEN** 系统记录积分变动

#### Scenario: 已有订阅时购买新订阅

- **WHEN** 用户在订阅有效期内购买新订阅
- **THEN** 系统计算新订阅的开始日期（延续当前订阅结束日期）
- **THEN** 系统发放新订阅积分
- **THEN** 系统更新订阅结束日期

### Requirement: 订阅状态管理

系统 SHALL 维护订阅的多种状态：
- active：有效
- expired：已过期
- cancelled：已取消

系统 SHALL 每天凌晨 1 点检查订阅过期状态。

#### Scenario: 订阅过期检查

- **WHEN** 定时任务触发
- **THEN** 系统查找状态为 active 但 end_date 已过期的订阅
- **THEN** 系统更新订阅状态为 expired
- **THEN** 系统冻结用户积分
- **THEN** 系统发送订阅过期通知

#### Scenario: 查询当前订阅

- **WHEN** 用户请求查询当前订阅
- **THEN** 系统查找状态为 active 且 end_date 大于当前时间的订阅
- **THEN** 如果存在多个订阅，返回最早结束的订阅
- **THEN** 如果不存在有效订阅，返回 null

### Requirement: 积分发放机制

系统 SHALL 在订阅开通时发放积分。

系统 SHALL 发放的积分与订阅有效期绑定。

系统 SHALL 支持不同套餐发放不同数量的积分。

#### Scenario: 发放订阅积分

- **WHEN** 用户购买订阅套餐
- **THEN** 系统根据套餐配置创建积分记录
- **THEN** 系统设置积分来源为 subscription
- **THEN** 系统关联订阅 ID
- **THEN** 系统更新用户总积分余额
- **THEN** 系统记录积分发放流水

#### Scenario: 年费会员积分发放

- **WHEN** 用户购买年费会员（365 天）
- **THEN** 系统发放年费套餐对应的积分
- **THEN** 系统设置积分与订阅关联
- **THEN** 积分在订阅有效期内可用

#### Scenario: 月度会员积分发放

- **WHEN** 用户购买月度会员（30 天）
- **THEN** 系统发放月度套餐对应的积分
- **THEN** 系统设置积分与订阅关联
- **THEN** 积分在订阅有效期内可用

