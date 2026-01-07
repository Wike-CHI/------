# 视频适配器骨架与请求/响应示例

## 1. DashScope 通义万相视频（异步）
- 创建接口：`POST https://dashscope.aliyuncs.com/api/v1/services/aigc/video-generation/video-synthesis`
- 关键请求头：`X-DashScope-Async: enable`，`Authorization: Bearer {key}`，`Content-Type: application/json`
- 请求体示例：
```json
{
  "model": "wan2.6-i2v",
  "input": {
    "prompt": "...",
    "img_url": "https://.../rap.png",
    "audio_url": "https://.../rap.mp3"
  },
  "parameters": {
    "resolution": "720P",
    "prompt_extend": true,
    "duration": 10,
    "audio": true,
    "shot_type": "multi"
  }
}
```
- 任务查询：`GET https://dashscope.aliyuncs.com/api/v1/tasks/{task_id}`
- 适配器注册键：`adapterKey = "dashscope-video"`
- 响应适配器：提取 `task_id`（保存为 `task://{task_id}`）和可能的 `video_url`（如有）。
- requestTweaks：可选用于微调请求体；headers 需在模型配置中设置。
- 任务查询辅助：`services/aiGeneration/videoTaskManager.js` 的 `fetchDashScopeTaskStatus(taskId, apiKey)`。

## 2. Sora-2 视频（同步/可下载）
- 创建接口：`POST https://aihubmix.com/v1/videos`（JSON 或 multipart）
- 下载接口：`GET https://aihubmix.com/v1/videos/{video_id}/content`
- 请求头：`Authorization: Bearer {key}`
- 文生视频 JSON 示例：
```json
{
  "model": "sora-2-pro",
  "prompt": "A astronaut floating in space...",
  "size": "720x1280",
  "seconds": "4"
}
```
- 图生视频 multipart 示例（参考官方文档）
- 适配器注册键：`adapterKey = "sora2-video"`
- 响应适配器：提取 `video_id`（保存为 `video://{video_id}`）和 `video_url`（若返回）。
- 下载辅助：`services/aiGeneration/videoTaskManager.js` 的 `downloadSora2Video(videoId, apiKey)`。

## 3. 配置建议（模型侧）
- `adapterKey`: 选择对应视频适配器（dashscope-video / sora2-video）。
- `request_struct`: 按上述 JSON 示例编写模板，参数用 `{{参数名}}` 占位符；认证、异步头在模型 headers 配置。
- `response_mapping`: 可设定 `image_path` 为视频 URL 路径（如返回直接 URL）；若无直接 URL，fallback 由适配器提取 `task://` 或 `video://` 标识。

### 3.1 DashScope 视频（wan2.6-i2v）模型配置示例
```json
{
  "config": {
    "adapterKey": "dashscope-video",
    "request_struct": {
      "model": "{{model}}",
      "input": {
        "prompt": "{{prompt}}",
        "img_url": "{{img_url}}",
        "audio_url": "{{audio_url}}"
      },
      "parameters": {
        "resolution": "{{resolution}}",
        "prompt_extend": "{{prompt_extend}}",
        "duration": "{{duration}}",
        "audio": "{{audio}}",
        "shot_type": "{{shot_type}}"
      }
    },
    "extra_params_mapping": [
      { "business_param": "model", "default_value": "wan2.6-i2v" },
      { "business_param": "prompt" },
      { "business_param": "img_url" },
      { "business_param": "audio_url" },
      { "business_param": "resolution", "default_value": "720P" },
      { "business_param": "prompt_extend", "default_value": true },
      { "business_param": "duration", "default_value": 10 },
      { "business_param": "audio", "default_value": true },
      { "business_param": "shot_type", "default_value": "multi" }
    ],
    "response_mapping": {
      "image_path": "video_url",
      "error_path": "error.message"
    }
  },
  "api_config": {
    "headers": {
      "Authorization": "Bearer {key}",
      "X-DashScope-Async": "enable",
      "Content-Type": "application/json"
    },
    "timeout": 80000
  }
}
```
> 若无直接 video_url，响应适配器会返回 `task://{task_id}`，可用 `videoTaskManager.fetchDashScopeTaskStatus` 轮询。

### 3.2 Sora-2 视频（文本生视频）模型配置示例
```json
{
  "config": {
    "adapterKey": "sora2-video",
    "request_struct": {
      "model": "{{model}}",
      "prompt": "{{prompt}}",
      "size": "{{size}}",
      "seconds": "{{seconds}}"
    },
    "extra_params_mapping": [
      { "business_param": "model", "default_value": "sora-2-pro" },
      { "business_param": "prompt" },
      { "business_param": "size", "default_value": "720x1280" },
      { "business_param": "seconds", "default_value": "4" }
    ],
    "response_mapping": {
      "image_path": "video_url",
      "error_path": "error.message"
    }
  },
  "api_config": {
    "headers": {
      "Authorization": "Bearer {key}",
      "Content-Type": "application/json"
    },
    "timeout": 80000
  }
}
```
> 图生视频 multipart：可将 request_struct 改为含 `input_reference` 等字段，并在 headers 中移除 Content-Type 让前端/SDK 生成 multipart。

## 4. 健康检查
- 可运行：`node services/httpRequestBuilder/adapters/healthCheckRunner.js dashscope-video`
- 或：`node ... healthCheckRunner.js sora2-video`

> 说明：当前适配器为骨架实现，请根据真实返回结构补充 response_mapping 或在适配器中增强提取逻辑。headers（如 X-DashScope-Async）请在模型配置的 api_config.headers 中填写。

