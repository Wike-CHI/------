# nav_section 字段迁移和索引处理指南

## 概述

本文档说明如何处理 `nav_section` 字段的数据库迁移、索引创建和缓存兼容性问题。

## 已处理的潜在问题

### 1. 数据库索引问题 ✅

**问题**：Mongoose 会在首次使用模型时自动创建索引，但现有数据库可能需要手动创建索引。

**解决方案**：
- ✅ 在 `AiTool` 模型中已定义索引：`aiToolSchema.index({ nav_section: 1 })`
- ✅ 服务器启动时会通过 `initializeModels()` 自动创建所有索引
- ✅ 创建了手动验证脚本：`scripts/ensureNavSectionIndex.js`

**使用方法**：
```bash
cd naodong-backend
node scripts/ensureNavSectionIndex.js
```

该脚本会：
- 检查 `nav_section` 索引是否存在
- 如果不存在，自动创建索引
- 验证索引创建成功
- 检查数据完整性（是否有工具缺少 `nav_section` 字段）
- 统计各分类的工具数量

### 2. 缓存兼容性问题 ✅

**问题**：`invalidateToolsList` 方法需要删除旧缓存和所有 `nav_section` 相关的缓存。

**解决方案**：
- ✅ `invalidateToolsList()` 已更新，会删除：
  - 旧缓存 key：`cache:public:tools:list`
  - 所有 nav_section 相关缓存：`cache:public:tools:list:*`
- ✅ `refreshToolsList()` 已更新，支持 `navSection` 参数：
  - 如果指定 `navSection`，只刷新该分类的缓存
  - 如果不指定，刷新所有分类的缓存

**缓存 Key 格式**：
- 旧格式：`cache:public:tools:list`
- 新格式：`cache:public:tools:list:{nav_section}`
  - `cache:public:tools:list:product` - 服装板块
  - `cache:public:tools:list:material` - 商品素材
  - `cache:public:tools:list:video` - 视频素材
  - `cache:public:tools:list:ecommerce` - 跨境电商
  - `cache:public:tools:list:all` - 所有工具（无筛选）

## 数据库迁移步骤

### 步骤 1：更新现有工具的 nav_section 字段

```bash
cd naodong-backend
node scripts/updateToolNavSection.js
```

该脚本会：
- 将 `ai-video` 工具的 `nav_section` 设置为 `video`
- 将 `dshb` 工具的 `nav_section` 设置为 `material`
- 为所有其他工具设置默认值 `product`

### 步骤 2：确保索引存在

```bash
cd naodong-backend
node scripts/ensureNavSectionIndex.js
```

该脚本会：
- 检查并创建 `nav_section` 索引
- 验证索引创建成功
- 检查数据完整性

### 步骤 3：验证迁移结果

在 MongoDB shell 中运行：

```javascript
// 检查索引
db.aitools.getIndexes()

// 应该看到 nav_section_1 索引

// 检查数据
db.aitools.aggregate([
  {
    $group: {
      _id: { $ifNull: ['$nav_section', 'product'] },
      count: { $sum: 1 }
    }
  },
  { $sort: { _id: 1 } }
])

// 应该看到各分类的工具数量
```

## 缓存清理

如果需要手动清理所有工具列表缓存：

1. **通过 API**（需要管理员权限）：
   ```
   POST /api/cache/refresh/tools-list
   ```

2. **通过代码**：
   ```javascript
   const CacheService = require('./services/cacheService');
   await CacheService.invalidateToolsList();
   ```

## 验证清单

- [ ] 运行 `updateToolNavSection.js` 更新现有工具的 `nav_section` 字段
- [ ] 运行 `ensureNavSectionIndex.js` 确保索引存在
- [ ] 验证索引创建成功（在 MongoDB shell 中检查）
- [ ] 验证各分类的工具数量正确
- [ ] 测试前端导航切换功能
- [ ] 测试后端管理页面工具筛选功能
- [ ] 验证缓存正常工作（切换导航时工具列表正确更新）

## 注意事项

1. **索引创建**：Mongoose 会在首次使用模型时自动创建索引，但建议运行 `ensureNavSectionIndex.js` 脚本手动验证。

2. **缓存兼容性**：旧版本的缓存 key 会被自动清理，但如果有其他服务使用旧缓存 key，可能需要额外处理。

3. **数据完整性**：确保所有工具都有 `nav_section` 字段，默认值为 `product`。

4. **性能优化**：`nav_section` 索引会提高按分类查询工具的性能。

## 相关文件

- `models/AiTool.js` - 模型定义和索引
- `controllers/aiToolController.js` - 控制器逻辑
- `services/cacheService.js` - 缓存服务
- `scripts/updateToolNavSection.js` - 数据迁移脚本
- `scripts/ensureNavSectionIndex.js` - 索引验证脚本
- `middleware/validation.js` - 验证中间件
- `routes/aiTools.js` - 路由配置

