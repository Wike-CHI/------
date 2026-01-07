# 工具配置隔离机制

## 概述

系统采用完全隔离的配置机制，确保每个AI工具使用自己的独立配置，不会出现工具间配置交叉错误。

## 核心原则

### 1. 配置完全隔离
- 每个工具都有自己独立的配置存储在数据库中
- 每个工具使用自己的 `api_endpoint`（API端点）
- 每个工具使用自己的 `request_struct`（请求体结构模板）
- 每个工具使用自己的 `api_key_id`（API密钥）
- 每个工具使用自己的 `extra_params_mapping`（参数映射）

### 2. 无全局共享状态
- 所有配置都通过参数传递，不使用全局变量
- 每次API调用都使用传入的工具配置对象
- 没有跨工具的状态缓存或共享数据

### 3. 严格验证
- 每次调用前验证工具配置完整性
- 确保 `api_endpoint`、`request_struct`、`api_key_id` 都已配置
- 如果配置缺失，立即抛出明确的错误信息

## 配置字段说明

### 1. `api_endpoint` (String, 必填)
- **说明**: 工具调用的外部API端点URL
- **示例**: `https://aihubmix.com/v1/chat/completions`
- **隔离**: 每个工具可以配置不同的API平台

### 2. `request_struct` (String/Object, 必填)
- **说明**: 请求体结构模板，定义如何构建HTTP请求体
- **格式**: 支持JSON字符串或JSON对象
- **隔离**: 每个工具可以有不同的请求体结构

### 3. `api_key_id` (ObjectId, 可选)
- **说明**: 关联的API密钥ID
- **隔离**: 每个工具可以使用不同的API密钥

### 4. `extra_params_mapping` (Array, 可选)
- **说明**: 参数映射配置，定义业务参数如何映射到API参数
- **隔离**: 每个工具可以有自己独特的参数映射规则

## 代码实现

### 1. API调用服务 (`httpApiService.js`)

```javascript
async callApi(toolDoc, businessParams = {}, apiKey = null, options = {}) {
  // 获取工具标识（用于日志和错误信息）
  const toolIdentifier = toolDoc?.identifier || toolDoc?._id || '未知工具';
  
  // 验证工具配置完整性
  if (!toolDoc?.api_endpoint) {
    throw new Error(`工具 ${toolIdentifier} 的API端点未配置`);
  }
  
  if (!toolDoc?.config?.request_struct) {
    throw new Error(`工具 ${toolIdentifier} 未配置请求体结构模板`);
  }
  
  // 使用工具自己的API端点（完全隔离）
  const apiEndpoint = toolDoc.api_endpoint;
  
  // 使用工具自己的请求体模板构建请求
  const requestBody = httpRequestBuilder.buildRequest(toolDoc, businessParams, apiKey);
  
  // 发送请求到工具自己的API端点
  const response = await axios({
    method: 'POST',
    url: apiEndpoint, // 工具自己的端点
    data: requestBody,
    headers: { ... }
  });
}
```

### 2. 请求构建服务 (`httpRequestBuilder.js`)

```javascript
buildRequest(toolConfig, businessParams = {}, apiKey = null) {
  const toolIdentifier = toolConfig?.identifier || '未知工具';
  
  // 使用工具自己的配置（完全隔离）
  let requestStruct = toolConfig?.config?.request_struct;
  const paramMappings = toolConfig?.config?.extra_params_mapping || [];
  
  // 处理请求体模板...
  // 每个工具使用自己的模板，不会相互影响
}
```

## 配置验证

系统在以下时机进行配置验证：

1. **调用前验证** (`httpApiService.callApi`)
   - 检查 `api_endpoint` 是否存在
   - 检查 `request_struct` 是否存在
   - 检查 `api_key_id` 关联的密钥是否有效

2. **构建前验证** (`httpRequestBuilder.buildRequest`)
   - 检查 `request_struct` 是否为有效JSON
   - 检查参数映射配置格式是否正确

3. **数据库层面验证** (`AiTool` 模型)
   - 必填字段验证
   - 数据类型验证
   - 长度限制验证

## 日志和调试

系统会记录详细的工具隔离日志：

```
🔧 [工具隔离] 工具 "white-background" 使用独立配置:
  - apiEndpoint: https://aihubmix.com/v1/chat/completions...
  - hasRequestStruct: true
  - hasApiKey: true

📤 [工具隔离] 工具 "white-background" 准备发送HTTP请求:
  - url: https://aihubmix.com/v1/chat/completions...
  - requestBodyKeys: ['model', 'messages', 'modalities']

🚀 [工具隔离] 工具 "white-background" 发送请求到独立端点
✅ [工具隔离] 工具 "white-background" 收到响应: { status: 200 }
```

## 最佳实践

### 1. 为每个工具配置独立的API端点
```javascript
// ✅ 正确：每个工具有自己的端点
white-background: {
  api_endpoint: 'https://aihubmix.com/v1/chat/completions'
}
model-pose-change: {
  api_endpoint: 'https://aihubmix.com/v1/chat/completions' // 可以相同，但配置独立
}
```

### 2. 为不同平台使用不同的端点
```javascript
// ✅ 正确：不同平台使用不同端点
aihubmix-tool: {
  api_endpoint: 'https://aihubmix.com/v1/chat/completions'
}
openai-tool: {
  api_endpoint: 'https://api.openai.com/v1/chat/completions'
}
```

### 3. 使用工具自己的API密钥
```javascript
// ✅ 正确：每个工具关联自己的密钥
white-background: {
  api_key_id: ObjectId('key1') // AIHubMix密钥
}
openai-tool: {
  api_key_id: ObjectId('key2') // OpenAI密钥
}
```

### 4. 为每个工具配置独立的请求体模板
```javascript
// ✅ 正确：每个工具有自己的请求体结构
white-background: {
  config: {
    request_struct: '{ "model": "gemini-2.5-flash-image", ... }'
  }
}
openai-tool: {
  config: {
    request_struct: '{ "model": "gpt-4", ... }'
  }
}
```

## 常见问题

### Q: 如果两个工具使用相同的API端点会冲突吗？
A: 不会。每个工具使用自己的配置对象，即使端点相同，各自的 `request_struct`、`api_key_id` 等配置都是独立的。

### Q: 修改一个工具的配置会影响其他工具吗？
A: 不会。每个工具的配置存储在数据库的不同文档中，修改一个工具不会影响其他工具。

### Q: 如何确保工具配置不会相互干扰？
A: 系统通过以下机制确保隔离：
1. 所有配置都通过参数传递，不使用全局变量
2. 每次调用都使用传入的工具配置对象
3. 没有跨工具的状态缓存或共享数据
4. 详细的日志记录帮助追踪配置来源

## 总结

系统通过完全隔离的配置机制，确保：
- ✅ 每个工具使用自己的API端点
- ✅ 每个工具使用自己的请求体模板
- ✅ 每个工具使用自己的API密钥
- ✅ 每个工具使用自己的参数映射
- ✅ 工具间不会出现配置交叉错误
- ✅ 支持不同平台API的无缝切换

