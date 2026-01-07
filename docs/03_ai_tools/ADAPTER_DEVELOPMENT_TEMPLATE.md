# 适配器开发模板（参考）

> 适用于新增厂商/模型的 content/response/requestTweaks 适配器。  
> 默认 adapterKey 可在 `toolConfig.config.adapterKey` 配置，未配置时默认 `openai`。

## 1. 目录约定
```
services/httpRequestBuilder/adapters/
  ├── registry.js          # 适配器注册/获取
  ├── content/{adapter}.js # 内容适配器
  ├── response/{adapter}.js# 响应适配器
  └── requestTweaks/{adapter}.js # 可选：请求微调
```

## 2. content 适配器示例
```js
// services/httpRequestBuilder/adapters/content/myVendor.js
function transformContent(contentParts) {
  // 输入：OpenAI 风格 parts（[{type:'text',text:'...'}, {type:'image_url',image_url:{url:'...'}}]）
  // 输出：厂商要求的 content 结构
  // 示例：保持不变或转换为自定义结构
  return contentParts;
}

function healthCheck() {
  return { ok: true, details: 'myVendor content adapter ready' };
}

module.exports = { transformContent, healthCheck };
```

## 3. response 适配器示例
```js
// services/httpRequestBuilder/adapters/response/myVendor.js
function extractImages(vendorResponse) {
  const images = [];
  // 示例：提取 vendorResponse.data.images[0].url
  const url = vendorResponse?.data?.images?.[0]?.url;
  if (url) images.push(url);
  return images;
}

function healthCheck() {
  return { ok: true, details: 'myVendor response adapter ready' };
}

module.exports = { extractImages, healthCheck };
```

## 4. requestTweaks 示例（可选）
```js
// services/httpRequestBuilder/adapters/requestTweaks/myVendor.js
function finalizeRequest(requestBody, context = {}) {
  // 对最终请求体做厂商特定的清理/补丁
  return requestBody;
}

module.exports = { finalizeRequest };
```

## 5. 注册表
```js
// services/httpRequestBuilder/adapters/registry.js
const contentAdapters = { openai: require('./content/openai'), myVendor: require('./content/myVendor') };
const responseAdapters = { openai: require('./response/openai'), myVendor: require('./response/myVendor') };
const requestTweaks = { myVendor: require('./requestTweaks/myVendor') };
```

## 6. 配置示例
```json
{
  "config": {
    "adapterKey": "myVendor",
    "request_struct": { ... },
    "extra_params_mapping": [ ... ],
    "response_mapping": {
      "image_path": "data.images[0].url",
      "error_path": "error.message"
    }
  }
}
```

### 6.1 标准 REST API JSON 请求/响应 配置示例
```json
{
  "config": {
    "adapterKey": "openai",          // 如为纯 REST 且无特殊适配，可用默认 openai（透传）
    "request_struct": {
      "model": "{{model}}",
      "messages": [
        {
          "role": "user",
          "content": "{{prompt}}"     // 文本占位符
        }
      ],
      "temperature": "{{temperature}}"
    },
    "extra_params_mapping": [
      { "business_param": "prompt" },
      { "business_param": "model" },
      { "business_param": "temperature", "default_value": 0.7 }
    ],
    "response_mapping": {
      "image_path": "data.images[0].url",   // 若是文本，可改为 data.choices[0].message.content
      "error_path": "error.message"
    }
  }
}
```
> 说明：  
> - 若返回文本：将 `image_path` 替换为文本路径，如 `data.choices[0].message.content`。  
> - 若无需适配器特性，可保持 `adapterKey` 为 `openai`（默认透传）。  
> - 根据实际 API 参数命名调整 `request_struct` 与 `extra_params_mapping`。

## 7. 健康检查（可选）
- 适配器可导出 `healthCheck()`，在运维/开发环境调用，用于快速验证依赖或必需配置是否就绪。
- 可使用健康检查入口（不会影响主流程）：
  ```
  node services/httpRequestBuilder/adapters/healthCheckRunner.js          # 检查所有适配器
  node services/httpRequestBuilder/adapters/healthCheckRunner.js openai   # 仅检查指定适配器
  ```
- 主流程当前不强制调用，保证兼容性。

## 8. 测试建议
- content 适配器：覆盖 text/data URL/base64/http URL 等输入格式，验证输出符合厂商要求。
- response 适配器：构造模拟响应，确保图片/错误提取符合预期。
```

