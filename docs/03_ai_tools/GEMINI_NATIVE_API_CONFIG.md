# Gemini 原生 API 配置指南

## 一、概述

系统已更新支持 Gemini 原生 API（4K 图像生成），使用 `generationConfig` 格式和 `x-goog-api-key` 请求头。

## 二、平台配置更新

系统已自动识别 Gemini 原生 API 端点，并自动使用正确的请求头格式：

- **端点识别**: 自动识别包含 `/gemini/v1beta/` 的端点
- **请求头**: 自动使用 `x-goog-api-key: <API_KEY>` 格式
- **密钥来源**: 使用 `PLATFORM_AIHUBMIX_KEY` 环境变量

## 三、模型配置示例

### 1. 基本配置

在 AI 模型管理中创建新模型，配置如下：

**模型信息**:
- 名称: `Gemini 3 Pro Image Preview (4K)`
- 标识符: `gemini-3-pro-image-preview`
- 厂商: `google_ai`
- 模型类型: `image_generation`

**API 配置**:
- 端点: `https://aihubmix.com/gemini/v1beta/models/gemini-3-pro-image-preview:streamGenerateContent`
- 方法: `POST`
- 请求头: 系统会自动识别并使用 `x-goog-api-key`（无需手动配置）
- 超时: `80000` (80秒)

**请求体结构模板**:
```json
{
  "contents": [
    {
      "role": "user",
      "parts": [
        {
          "text": "{{prompt}}"
        }
      ]
    }
  ],
  "generationConfig": {
    "responseModalities": ["TEXT", "IMAGE"],
    "imageConfig": {
      "aspectRatio": "{{aspectRatio}}",
      "imageSize": "{{imageSize}}"
    }
  }
}
```

**响应映射配置**:
- 图片URL路径: `candidates[0].content.parts[0].inlineData.data`（根据实际响应格式调整）
- 错误信息路径: `error.message`

### 2. 支持多模态输入（文本+图片）

如果工具需要上传图片，使用 `{content}` 占位符：

```json
{
  "contents": [
    {
      "role": "user",
      "parts": {content}
    }
  ],
  "generationConfig": {
    "responseModalities": ["TEXT", "IMAGE"],
    "imageConfig": {
      "aspectRatio": "{{aspectRatio}}",
      "imageSize": "{{imageSize}}"
    }
  }
}
```

**说明**: `{content}` 会自动替换为包含文本和图片的数组，格式如：
```json
[
  {
    "type": "text",
    "text": "用户输入的提示词"
  },
  {
    "type": "image_url",
    "image_url": {
      "url": "data:image/jpeg;base64,..."
    }
  }
]
```

### 3. 参数映射配置

如果需要根据用户选择的质量级别动态设置 `imageSize`，在工具绑定模型的"工具参数到标准参数映射"中配置：

```json
[
  {
    "tool_param": "质量",
    "standard_param": "imageSize",
    "value_mapping": [
      {
        "tool_value": "标准版",
        "standard_value": "1k"
      },
      {
        "tool_value": "高清版",
        "standard_value": "4k"
      }
    ]
  },
  {
    "tool_param": "比例",
    "standard_param": "aspectRatio",
    "value_mapping": [
      {
        "tool_value": "1:1",
        "standard_value": "1:1"
      },
      {
        "tool_value": "16:9",
        "standard_value": "16:9"
      },
      {
        "tool_value": "9:16",
        "standard_value": "9:16"
      }
    ]
  }
]
```

## 四、环境变量配置

确保在 `.env` 文件中配置了 API 密钥：

```env
PLATFORM_AIHUBMIX_KEY=your-api-key-here
```

## 五、自动识别机制

系统会自动识别 Gemini 原生 API 端点：

1. **路径匹配**: 如果端点 URL 包含 `/gemini/v1beta/`，系统会自动识别为 Gemini API
2. **请求头自动设置**: 自动使用 `x-goog-api-key` 请求头，而不是 `Authorization: Bearer`
3. **密钥自动获取**: 从 `PLATFORM_AIHUBMIX_KEY` 环境变量或数据库配置中获取密钥

## 六、与旧格式的区别

### 旧格式（OpenAI 兼容）
- 端点: `https://aihubmix.com/v1/chat/completions`
- 请求头: `Authorization: Bearer <API_KEY>`
- 请求体: `messages` 数组 + `modalities` 数组

### 新格式（Gemini 原生）
- 端点: `https://aihubmix.com/gemini/v1beta/models/...`
- 请求头: `x-goog-api-key: <API_KEY>`
- 请求体: `contents` 数组 + `generationConfig` 对象

## 七、注意事项

1. **请求头格式**: 系统会自动识别并使用正确的请求头，无需手动配置
2. **响应格式**: Gemini API 的响应格式可能与旧格式不同，需要根据实际响应调整 `response_mapping`
3. **图片尺寸**: `imageSize` 支持的值可能是 `"1k"`, `"2k"`, `"4k"` 等，需要确认 API 文档
4. **比例格式**: `aspectRatio` 的格式是 `"1:1"`, `"16:9"` 等字符串，不是数字
5. **多模态支持**: 如果使用 `{content}` 占位符，系统会自动处理文本和图片的混合输入

## 八、测试建议

1. 先在管理后台创建模型配置
2. 使用简单的提示词测试（如 "draw a tree"）
3. 检查实际发送的请求体和响应格式
4. 根据实际响应调整 `response_mapping`
5. 验证请求头是否正确设置为 `x-goog-api-key`

## 九、故障排查

如果请求头没有正确设置：

1. 检查端点 URL 是否包含 `/gemini/v1beta/`
2. 检查 `PLATFORM_AIHUBMIX_KEY` 环境变量是否已设置
3. 检查模型配置中的 API 密钥是否正确
4. 查看日志中的请求头信息，确认是否正确识别平台

