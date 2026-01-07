## ADDED Requirements

### Requirement: JWT Token 认证

系统 SHALL 使用 JWT (JSON Web Token) 进行用户身份认证。

系统 SHALL 支持两种 Token 类型：
- Access Token：有效期 3 小时，用于日常接口鉴权
- Refresh Token：有效期 7 天，用于自动登录和刷新 Access Token

系统 SHALL 从 HTTP 请求的 Authorization 头中提取 Token（格式：`Bearer <token>`）。

#### Scenario: 有效 Access Token 请求

- **WHEN** 用户发送带有有效 Access Token 的请求
- **THEN** 系统验证 Token 签名和有效期
- **THEN** 系统从 Token 中提取用户信息（userId、type、jti）
- **THEN** 系统验证用户会话有效性（普通用户）
- **THEN** 系统更新用户在线状态
- **THEN** 请求被允许继续执行

#### Scenario: 无 Token 请求

- **WHEN** 用户发送未包含 Token 的请求
- **THEN** 系统返回 401 状态码
- **THEN** 响应包含错误消息"访问令牌缺失"

#### Scenario: Token 已过期

- **WHEN** 用户发送已过期的 Access Token
- **THEN** 系统返回 401 状态码
- **THEN** 响应包含错误消息"访问令牌无效"

### Requirement: 用户会话管理

系统 SHALL 为普通用户维护登录会话，每个会话具有唯一标识（jti）。

系统 SHALL 限制普通用户同时在线的会话数量为 3 个。

系统 SHALL 支持会话验证，确保会话存在且未过期。

#### Scenario: 创建新会话

- **WHEN** 用户成功登录
- **THEN** 系统生成唯一会话标识（jti）
- **THEN** 系统创建会话记录，包含 Token、IP、User-Agent 等信息
- **THEN** 如果用户已有 3 个会话，系统自动删除最旧的会话
- **THEN** 系统返回包含新 Token 的响应

#### Scenario: 验证会话有效性

- **WHEN** 用户发送带有 Token 的请求
- **THEN** 系统从 Token 中提取 jti
- **THEN** 系统查询会话记录，验证会话是否存在且有效
- **THEN** 如果会话不存在或已过期，系统返回 401 错误

#### Scenario: 删除会话（登出）

- **WHEN** 用户主动登出
- **THEN** 系统根据 Token 中的 jti 删除对应会话记录
- **THEN** 系统将 Token 加入黑名单
- **THEN** 系统清除用户在线状态

### Requirement: Token 黑名单机制

系统 SHALL 维护 Token 黑名单，用于强制使 Token 失效。

系统 SHALL 在以下场景将 Token 加入黑名单：
- 用户主动登出
- 用户被封禁
- 刷新 Token 时

#### Scenario: 登出时加入黑名单

- **WHEN** 用户执行登出操作
- **THEN** 系统将用户的 Access Token 加入黑名单
- **THEN** 系统将用户的 Refresh Token 加入黑名单

#### Scenario: Token 黑名单检查

- **WHEN** 用户发送请求
- **THEN** 系统检查 Token 是否在黑名单中
- **THEN** 如果 Token 在黑名单中，系统返回 401 错误

### Requirement: 管理员权限控制

系统 SHALL 区分普通用户和管理员两种角色。

系统 SHALL 提供 requireAdmin 中间件用于保护管理员接口。

系统 SHALL 管理员登录支持用户名密码和手机验证码两种方式。

#### Scenario: 管理员访问受保护接口

- **WHEN** 管理员发送带有有效 Token 的请求
- **THEN** 系统验证 Token 中的 type 为 'admin'
- **THEN** 系统查询管理员用户信息
- **THEN** 如果管理员存在且状态正常，请求被允许继续执行

#### Scenario: 普通用户尝试访问管理员接口

- **WHEN** 普通用户尝试访问需要管理员权限的接口
- **THEN** 系统返回 403 状态码
- **THEN** 响应包含错误消息"需要管理员权限"

### Requirement: Token 刷新机制

系统 SHALL 支持使用 Refresh Token 刷新 Access Token。

系统 SHALL 在刷新 Token 时将旧的 Refresh Token 加入黑名单。

系统 SHALL 使用分布式锁防止同一 Refresh Token 被并发使用。

#### Scenario: 成功刷新 Token

- **WHEN** 用户发送有效的 Refresh Token
- **THEN** 系统验证 Refresh Token 签名和有效期
- **THEN** 系统获取分布式锁，防止并发刷新
- **THEN** 系统将旧的 Refresh Token 加入黑名单
- **THEN** 系统生成新的 Access Token 和 Refresh Token
- **THEN** 系统更新用户会话（删除旧会话，创建新会话）
- **THEN** 系统释放分布式锁
- **THEN** 系统返回新的 Token 对

#### Scenario: 刷新 Token 时 Redis 不可用

- **WHEN** 刷新 Token 时 Redis 不可用
- **THEN** 系统返回 503 状态码
- **THEN** 响应包含错误消息"服务暂时不可用，请稍后重试"

