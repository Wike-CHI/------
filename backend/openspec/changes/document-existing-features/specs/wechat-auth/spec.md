## ADDED Requirements

### Requirement: 公众号扫码登录

系统 SHALL 支持微信公众号扫码登录功能。

系统 SHALL 通过微信推送的关注事件获取用户 OpenID。

系统 SHALL 支持新用户自动注册和老用户登录。

#### Scenario: 生成登录二维码

- **WHEN** 用户请求获取微信登录二维码
- **THEN** 系统生成唯一场景值（sceneId，1-100000）
- **THEN** 系统生成带场景值的二维码 URL
- **THEN** 系统将 sceneId 和推广码存储到 Redis
- **THEN** 系统返回二维码 URL 和 sceneId

#### Scenario: 用户扫码关注

- **WHEN** 用户扫描二维码并关注公众号
- **THEN** 微信服务器推送关注事件到后端
- **THEN** 系统通过微信 API 获取用户 OpenID 和基本信息
- **THEN** 系统查询用户是否已存在
- **THEN** 如果用户存在：更新用户信息，完成登录
- **THEN** 如果用户不存在：创建新用户，完成登录
- **THEN** 系统存储登录结果到 Redis
- **THEN** 前端轮询获取登录结果

#### Scenario: 登录结果获取

- **WHEN** 前端轮询登录状态
- **THEN** 系统查询 Redis 中的登录结果
- **THEN** 如果结果存在，返回 Token 和用户信息
- **THEN** 如果结果不存在，返回等待状态
- **THEN** 如果二维码已过期，返回过期提示

### Requirement: 微信绑定

系统 SHALL 支持已登录用户绑定微信账号。

系统 SHALL 防止一个微信账号被多个用户绑定。

#### Scenario: 请求绑定二维码

- **WHEN** 已登录用户请求获取微信绑定二维码
- **THEN** 系统生成带绑定标识的场景值
- **THEN** 系统将用户 ID 和场景值关联存储
- **THEN** 系统返回绑定二维码

#### Scenario: 用户扫码绑定

- **WHEN** 已登录用户扫码并关注公众号
- **THEN** 系统获取用户 OpenID
- **THEN** 系统验证 OpenID 是否已被其他用户使用
- **THEN** 如果未使用，系统将 OpenID 绑定到当前用户
- **THEN** 系统更新用户微信相关信息
- **THEN** 系统返回绑定成功结果

#### Scenario: OpenID 已被使用

- **WHEN** 用户扫码绑定但 OpenID 已被其他用户使用
- **THEN** 系统返回错误提示"该微信账号已被其他用户绑定"
- **THEN** 绑定操作失败

### Requirement: 用户信息同步

系统 SHALL 在登录时同步用户微信基本信息。

系统 SHALL 同步以下信息：
- 昵称（wechat_nickname）
- 头像（avatar）
- 性别（gender）
- OpenID（wechat_openid）
- UnionID（wechat_unionid）

#### Scenario: 同步用户信息

- **WHEN** 用户通过微信登录
- **THEN** 系统获取微信返回的用户基本信息
- **THEN** 系统更新或创建用户记录
- **THEN** 系统保存微信相关信息
- **THEN** 用户下次登录时更新最新信息

#### Scenario: OpenID 变更处理

- **WHEN** 用户的 OpenID 发生变化
- **THEN** 系统检测到 OpenID 不一致
- **THEN** 系统更新用户的 OpenID
- **THEN** 系统记录 OpenID 变更日志

### Requirement: 关注状态验证

系统 SHALL 验证用户是否关注公众号。

系统 SHALL 只允许已关注用户通过扫码登录。

#### Scenario: 验证关注状态

- **WHEN** 用户扫码后
- **THEN** 系统调用微信 API 查询用户关注状态
- **THEN** 如果用户已关注，系统允许登录
- **THEN** 如果用户未关注，系统提示"请先关注公众号"

#### Scenario: 关注后重新登录

- **WHEN** 用户完成关注后重新扫码
- **THEN** 系统验证关注状态为已关注
- **THEN** 系统继续处理登录流程

