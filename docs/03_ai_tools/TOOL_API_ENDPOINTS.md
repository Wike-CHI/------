# 工具API接口文档

## 概述

每个AI工具都通过统一的API接口调用AIHubMix服务生成图片。本文档说明每个工具的API配置和使用方式。

## API调用流程

1. **前端请求**: `POST /api/ai/generate/:toolKey`
2. **后端处理**: `aiGenerationService.js` → `aiHubMixService.js`
3. **API调用**: 根据工具配置调用对应的AI服务API

## 工具API配置

### API端点配置逻辑

每个工具可以配置独立的API端点（`api_endpoint`字段），配置优先级：

1. **工具专用API端点** (`toolDoc.api_endpoint`)
2. **默认API端点** (`https://aihubmix.com/v1`)

### API URL构建规则

```javascript
// 如果工具配置了 api_endpoint
if (toolDoc.api_endpoint) {
  apiBaseUrl = toolDoc.api_endpoint.trim();
} else {
  apiBaseUrl = 'https://aihubmix.com/v1'; // 默认
}

// 构建完整URL
if (!apiBaseUrl.includes('/chat/completions') && !apiBaseUrl.includes('/v1/')) {
  apiUrl = `${apiBaseUrl}/chat/completions`;
} else if (apiBaseUrl.endsWith('/v1')) {
  apiUrl = `${apiBaseUrl}/chat/completions`;
} else {
  apiUrl = apiBaseUrl; // 已包含完整路径
}
```

## 请求参数

### 统一请求格式

所有工具使用相同的API请求格式：

```json
{
  "model": "gemini-2.5-flash-image",
  "messages": [
    {
      "role": "user",
      "content": [
        {
          "type": "text",
          "text": "提示词内容"
        },
        {
          "type": "image_url",
          "image_url": {
            "url": "data:image/jpeg;base64,..."
          }
        }
      ]
    }
  ],
  "modalities": ["image"],
  "temperature": 0.7
}
```

### 参数说明

- **model**: 固定为 `gemini-2.5-flash-image`
- **messages**: 包含提示词和图片的数组
- **modalities**: 固定为 `["image"]`（所有工具只返回图片）
- **temperature**: 从工具配置读取，默认0.7，范围0-2

## 数据库字段说明

### Temperature 字段位置
- **字段路径**: `config.temperature`
- **数据库位置**: 在工具的 `config` 对象中
- **类型**: Number
- **默认值**: 0.7（如果未配置，代码会自动使用此默认值）
- **范围**: 0-2
- **说明**: 控制AI生成的创造性，值越高越有创造性，值越低越稳定

**注意**: 如果数据库中 `config.temperature` 字段不存在或为 `null`，代码会使用默认值 0.7

### 如何查看/修改 Temperature

**在数据库中查看**:
```javascript
// MongoDB查询
db.aitools.findOne({ identifier: "white-background" }, { "config.temperature": 1 })

// 如果 config.temperature 不存在，使用默认值 0.7
```

**字段结构示例**:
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

**修改方式**:
1. **通过后台管理系统**: 在工具编辑页面修改 `Temperature` 字段
2. **直接修改数据库**: 更新 `config.temperature` 字段
3. **未配置**: 如果 `config.temperature` 不存在或为 `undefined`，代码会自动使用默认值 0.7

## 工具列表及配置

### 1. white-background (白底图)
- **API端点**: 使用默认或工具配置 (`api_endpoint` 字段)
- **提示词**: 从数据库 `prompt_template` 字段读取
- **Temperature**: 从 `config.temperature` 字段读取，默认0.7
- **图片输入**: 必需（1张）

### 2. model-pose-change (模特换姿)
- **API端点**: 使用默认或工具配置
- **提示词**: 从数据库 `prompt_template` 读取
- **Temperature**: 从 `config.temperature` 读取，默认0.7
- **图片输入**: 必需（1-2张）

### 3. model-tryon (模特试衣)
- **API端点**: 使用默认或工具配置
- **提示词**: 从数据库 `prompt_template` 读取
- **Temperature**: 从 `config.temperature` 读取，默认0.7
- **图片输入**: 必需（1-3张）

### 4. fashion-design (服装设计)
- **API端点**: 使用默认或工具配置
- **提示词**: 从数据库 `prompt_template` 读取
- **Temperature**: 从 `config.temperature` 读取，默认0.7
- **图片输入**: 必需（1张）

### 5. comic-illustration (漫画插画)
- **API端点**: 使用默认或工具配置
- **提示词**: 从数据库 `prompt_template` 读取
- **Temperature**: 从 `config.temperature` 读取，默认0.7
- **图片输入**: 不需要（纯文本生成）

### 6. style-to-sketch (款生线稿)
- **API端点**: 使用默认或工具配置
- **提示词**: 从数据库 `prompt_template` 读取
- **Temperature**: 从 `config.temperature` 读取，默认0.7
- **图片输入**: 必需（1张）

### 7. fabric-tryon (线稿生款)
- **API端点**: 使用默认或工具配置
- **提示词**: 从数据库 `prompt_template` 读取
- **Temperature**: 从 `config.temperature` 读取，默认0.7
- **图片输入**: 必需（1张）

### 8. print-design (印花上稿)
- **API端点**: 使用默认或工具配置
- **提示词**: 从数据库 `prompt_template` 读取
- **Temperature**: 从 `config.temperature` 读取，默认0.7
- **图片输入**: 必需（1-2张）

### 9. pattern-extract (印花提取)
- **API端点**: 使用默认或工具配置
- **提示词**: 从数据库 `prompt_template` 读取
- **Temperature**: 从 `config.temperature` 读取，默认0.7
- **图片输入**: 必需（1张）

### 10. ai-video (AI视频)
- **API端点**: 使用默认或工具配置
- **提示词**: 从数据库 `prompt_template` 读取
- **Temperature**: 从 `config.temperature` 读取，默认0.7
- **图片输入**: 必需（1张）

## 配置检查

### 检查工具API配置

运行以下脚本检查所有工具的API配置：

```bash
node scripts/checkToolAPIEndpoints.js
```

### 配置字段说明

- **api_endpoint**: 工具的专用API端点（可选）
- **config.temperature**: 温度参数（0-2，默认0.7）
- **prompt_template**: 提示词模板（必需）

## 注意事项

1. **每个工具独立配置**: 每个工具都有独立的 `prompt_template` 和 `api_endpoint`
2. **独立对话**: 每次API调用都是独立的，不保留对话历史
3. **统一参数**: 所有工具使用相同的 `modalities: ["image"]` 和 `model: "gemini-2.5-flash-image"`
4. **Temperature**: 每个工具可以配置不同的temperature值

## 验证方法

1. 检查数据库中的工具配置
2. 运行 `scripts/checkToolAPIEndpoints.js` 查看所有工具的API配置
3. 检查 `scripts/verifyToolConfiguration.js` 验证提示词和参数配置

