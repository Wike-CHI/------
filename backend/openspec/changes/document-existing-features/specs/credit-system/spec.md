## ADDED Requirements

### Requirement: 积分类型定义

系统 SHALL 支持两种类型的积分：
- 订阅积分（subscription）：通过购买订阅获得，有效期与订阅绑定
- 奖励积分（reward）：通过注册、推广等活动获得，永久有效

系统 SHALL 将积分存储在 UserCredit 模型中，包含以下关键字段：
- points：积分数量
- credit_source：积分来源（subscription 或 reward）
- credit_status：积分状态（active 或 frozen）
- subscription_id：关联的订阅 ID

#### Scenario: 创建订阅积分记录

- **WHEN** 用户购买订阅并获得积分
- **THEN** 系统创建 UserCredit 记录，credit_source 为 'subscription'
- **THEN** 系统根据订阅状态设置积分状态（active 或 frozen）
- **THEN** 系统更新用户总积分余额

#### Scenario: 创建奖励积分记录

- **WHEN** 用户通过活动获得奖励积分
- **THEN** 系统创建 UserCredit 记录，credit_source 为 'reward'
- **THEN** 系统设置积分状态为 active（奖励积分永不过期）
- **THEN** 系统更新用户总积分余额

### Requirement: 积分消费规则

系统 SHALL 实施先进先出（FIFO）的积分消费策略。

系统 SHALL 优先使用订阅积分，再使用奖励积分。

系统 SHALL 在消费积分时检查用户是否有有效订阅。

#### Scenario: 使用订阅积分消费

- **WHEN** 用户发起需要积分的操作
- **THEN** 系统检查用户是否有有效订阅
- **THEN** 系统查询用户可用积分列表（active 状态的积分）
- **THEN** 系统按创建时间排序，优先使用订阅积分
- **THEN** 系统扣减对应积分数量
- **THEN** 系统更新用户总积分余额
- **THEN** 系统创建积分消费记录

#### Scenario: 积分不足

- **WHEN** 用户可用积分不足以完成操作
- **THEN** 系统抛出"积分不足"错误
- **THEN** 如果有冻结积分，系统提示"积分被冻结，无法使用"

### Requirement: 积分冻结机制

系统 SHALL 在订阅过期时自动冻结该订阅获得的积分。

系统 SHALL 冻结的订阅积分不能被使用。

系统 SHALL 支持解冻积分（重新订阅时）。

#### Scenario: 订阅过期冻结积分

- **WHEN** 订阅过期（end_date 小于当前时间）
- **THEN** 系统自动冻结该订阅关联的所有积分
- **THEN** 系统更新积分状态为 frozen
- **THEN** 系统记录冻结操作
- **THEN** 系统发送积分冻结通知

#### Scenario: 重新订阅解冻积分

- **WHEN** 用户重新购买订阅
- **THEN** 系统自动解冻之前冻结的订阅积分
- **THEN** 系统更新积分状态为 active
- **THEN** 系统记录解冻操作
- **THEN** 系统发送积分恢复通知

#### Scenario: 清理过期冻结积分

- **WHEN** 管理员手动触发积分清理任务
- **THEN** 系统查找冻结时间超过 30 天的积分
- **THEN** 系统扣减对应用户的积分余额
- **THEN** 系统将积分标记为已清理
- **THEN** 系统发送积分过期通知

### Requirement: 积分记录查询

系统 SHALL 提供积分记录查询接口。

系统 SHALL 支持按类型、状态、时间等条件筛选。

#### Scenario: 查询用户积分余额

- **WHEN** 用户请求查询积分余额
- **THEN** 系统返回用户总积分余额
- **THEN** 系统返回可用积分数量
- **THEN** 系统返回冻结积分数量
- **THEN** 系统返回积分明细列表

#### Scenario: 查询积分记录流水

- **WHEN** 用户请求查询积分记录
- **THEN** 系统返回积分变动记录列表
- **THEN** 系统支持分页和条件筛选
- **THEN** 每条记录包含：类型、金额、余额、描述、时间

