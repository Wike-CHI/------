# Temperature 参数配置说明

## 字段位置

Temperature 参数存储在数据库的 `config.temperature` 字段中。

### 数据库结构
```json
{
  "_id": "...",
  "identifier": "white-background",
  "config": {
    "temperature": 0.7,  // ← Temperature字段在这里
    "max_resolution": "2560x1440",
    "max_prompt_length": 500
  }
}
```

## 配置方式

### 1. 通过后台管理系统配置

1. 进入后台管理系统 → AI工具管理
2. 点击编辑工具
3. 找到 "创造性（Temperature）" 字段
4. 设置值（范围：0-2，默认：0.7）
5. 保存

### 2. 直接修改数据库

```javascript
// MongoDB 更新命令
db.aitools.updateOne(
  { identifier: "white-background" },
  { $set: { "config.temperature": 0.7 } }
)
```

## 代码映射流程

### 1. 前端 → 后端

**前端表单字段**: `temperature`
**后端接收**: `config.temperature`

```javascript
// 前端发送
{
  temperature: 0.7
}

// 后端处理（aiToolController.js）
updateData.config.temperature = parseFloat(values.temperature)
```

### 2. 后端 → 数据库

**保存逻辑**:
```javascript
// 如果temperature有值，保存到 config.temperature
if (normalizedUpdateData.config.temperature !== undefined && normalizedUpdateData.config.temperature !== null) {
  configUpdates['config.temperature'] = parseFloat(normalizedUpdateData.config.temperature);
}
```

### 3. 数据库 → 代码使用

**读取逻辑**（aiHubMixService.js）:
```javascript
// 从工具配置中获取，默认0.7
const temperature = toolDoc?.config?.temperature !== undefined 
  ? parseFloat(toolDoc.config.temperature) 
  : 0.7;
```

## 默认值说明

- **模型默认值**: 0.7（在 `models/AiTool.js` 中定义）
- **代码默认值**: 0.7（在 `aiHubMixService.js` 中）
- **前端默认值**: 0.7（在 `AIImageToolsPage.jsx` 中）

**重要**: 如果数据库中 `config.temperature` 不存在，所有地方都使用默认值 0.7。

## 验证配置

运行以下脚本验证所有工具的Temperature配置：

```bash
node scripts/verifyToolConfiguration.js
```

## 注意事项

1. **每个工具独立配置**: 每个工具可以设置不同的Temperature值
2. **范围限制**: Temperature值必须在0-2之间
3. **类型**: 必须是Number类型
4. **保存位置**: 保存在 `config.temperature` 字段中

