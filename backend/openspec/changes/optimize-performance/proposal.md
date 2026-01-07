# Change: 后端性能优化

## Why

后端代码审查发现系统在缓存策略、数据库查询和并发处理方面存在优化空间。当前 Redis 缓存主要用于 Token 黑名单、会话管理和 API 限流，缺乏命中率监控和预热机制。数据库查询缺少复合索引支持，高并发场景下 AI 任务处理缺乏消息队列和优先级机制。这些问题可能导致响应延迟增加、资源利用率下降，影响用户体验和系统稳定性。

## What Changes

### 3.1 缓存策略优化

- 在关键查询接口添加缓存命中率监控，统计命中/未命中次数
- 实现系统启动时的缓存预热机制，预加载常用配置数据
- 优化缓存键设计，使用命名空间和版本号区分不同环境和数据版本
- 统一缓存服务接口，规范化缓存操作

### 3.2 数据库查询优化

- 为 User 模型添加复合索引：`phone + is_active`
- 为 User 模型添加复合索引：`created_at + is_active`
- 为 AIGeneration 模型添加必要索引，优化历史记录查询
- 评估并优化其他高频查询场景的索引配置

### 3.3 并发处理优化

- 引入任务队列机制，支持 AI 生成任务的异步处理
- 实现任务优先级机制，付费用户任务优先处理
- 增加任务超时监控和自动重试机制
- 优化 Promise.all 并发控制，避免资源耗尽

## Impact

- Affected specs: user-auth, ai-generation, credit-system
- Affected code:
  - `config/redis.js` - 缓存服务
  - `models/User.js` - 用户模型
  - `models/AIGeneration.js` - 生成记录模型
  - `services/aiGeneration/` - AI 生成服务
  - `utils/cacheService.js` - 缓存服务工具
  - `middleware/rateLimiter.js` - 限流中间件

## Dependencies

- 本变更不引入新的外部依赖
- 数据库索引变更需要迁移脚本支持
- 任务队列实现可使用内存队列作为起步，后续可扩展为 Redis 队列

## Risk Assessment

| 风险 | 等级 | 缓解措施 |
|-----|------|---------|
| 数据库索引添加导致锁表 | 中 | 使用在线索引创建，避免高峰期执行 |
| 缓存预热增加启动时间 | 低 | 异步预热，不阻塞服务启动 |
| 任务队列引入增加复杂度 | 低 | 从简单内存队列起步，逐步完善 |

