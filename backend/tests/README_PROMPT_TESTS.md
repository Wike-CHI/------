# 提示词模板系统测试文档

**审查人**: 叶维哲  
**创建日期**: 2025-01-15  
**版本**: 1.0

---

## 📋 目录

1. [测试概述](#测试概述)
2. [运行测试](#运行测试)
3. [测试覆盖](#测试覆盖)
4. [测试结果解读](#测试结果解读)
5. [故障排查](#故障排查)

---

## 测试概述

本测试套件验证提示词模板系统的完整功能，包括：

- ✅ 内置提示词 API 的正确性
- ✅ 提示词预览功能
- ✅ 占位符替换逻辑
- ✅ 提示词优先级机制
- ✅ 负向提示词处理
- ✅ 边界情况和错误处理
- ✅ 端到端集成测试

---

## 运行测试

### 方法一：使用测试脚本（推荐）

```bash
# 进入 backend 目录
cd /www/wwwroot/naodongAI/backend

# 运行测试脚本
./tests/runPromptTests.sh
```

### 方法二：直接使用 npm

```bash
# 进入 backend 目录
cd /www/wwwroot/naodongAI/backend

# 运行指定测试文件
npm test -- tests/promptTemplate.test.js
```

### 方法三：使用 Mocha 直接运行

```bash
cd /www/wwwroot/naodongAI/backend

npx mocha tests/promptTemplate.test.js --reporter spec --timeout 15000 --exit
```

---

## 测试覆盖

### 1. 内置提示词获取 API (4个测试)

| 测试用例 | 描述 | 验证点 |
|---------|------|--------|
| 获取所有工具提示词 | 验证 API 返回所有工具的提示词 | 数据完整性、格式正确性 |
| 数据结构验证 | 验证返回数据的结构 | byToolId、byIdentifier、all 字段 |
| 索引正确性 | 验证按 ID 和 identifier 的索引 | 双向查找正确性 |

**接口**: `GET /api/ai-tools/meta/builtin-prompts`

**期望响应**:
```json
{
  "success": true,
  "data": {
    "byToolId": {
      "67890abcdef": {
        "toolId": "67890abcdef",
        "identifier": "ai-model",
        "toolName": "AI模特生成",
        "promptTemplate": "..."
      }
    },
    "byIdentifier": {
      "ai-model": { ... }
    },
    "all": [...]
  }
}
```

---

### 2. 提示词预览 API (5个测试)

| 测试用例 | 描述 | 验证点 |
|---------|------|--------|
| 基础预览 | 预览提示词（无自定义） | 占位符替换正确 |
| 追加自定义提示词 | 验证用户提示词追加 | 格式：`模板 + ", " + 自定义` |
| 默认占位符值 | 不提供选项时使用默认值 | 默认值正确 |
| 识别未使用占位符 | 检测模板中未使用的占位符 | 返回未使用列表 |
| 工具不存在 | 无效工具 ID | 返回 404 错误 |

**接口**: `POST /api/ai-tools/:id/preview-prompt`

**请求示例**:
```json
{
  "options": {
    "product_description": "红色连衣裙",
    "style": "优雅",
    "custom_prompt": "在海边拍摄"
  }
}
```

**期望响应**:
```json
{
  "success": true,
  "data": {
    "original_template": "高清商业摄影模特，{product_description}，{style}风格",
    "preview_prompt": "高清商业摄影模特，红色连衣裙，优雅风格, 在海边拍摄",
    "negative_prompt": "低质量，模糊，变形",
    "placeholder_values": {
      "product_description": "红色连衣裙",
      "style": "优雅"
    },
    "unused_placeholders": []
  }
}
```

---

### 3. 占位符替换逻辑 (2个测试)

| 测试用例 | 描述 | 验证点 |
|---------|------|--------|
| 多占位符替换 | 验证多个占位符正确替换 | 所有占位符都被替换 |
| 重复占位符处理 | 验证重复占位符处理 | 所有出现都被替换 |

**支持的占位符**:
- `{product_description}` - 商品描述
- `{product_type}` - 商品类型
- `{style}` - 风格
- `{fabric_description}` - 面料描述
- `{fabric_type}` - 面料类型
- `{clothing_style}` - 服装风格
- `{accessory_type}` - 配件类型
- `{shoe_description}` - 鞋靴描述
- `{scene_description}` - 场景描述
- `{target_color}` - 目标颜色
- 等等...

---

### 4. 提示词优先级机制 (2个测试)

| 测试用例 | 描述 | 验证点 |
|---------|------|--------|
| 数据库优先 | 验证数据库模板优先级 | 返回数据库中的模板 |
| 无模板时返回空 | 数据库无模板时的处理 | 返回空字符串（不使用硬编码） |

**优先级顺序**:
1. **数据库中的 `prompt_template`** ← 最高优先级
2. **硬编码的 TOOL_CATALOG** ← 仅用于初始化
3. **用户自定义提示词** ← 追加到模板后

---

### 5. 负向提示词处理 (2个测试)

| 测试用例 | 描述 | 验证点 |
|---------|------|--------|
| 返回负向提示词 | 正确返回 negative_prompt | 字段存在且正确 |
| 处理空负向提示词 | 未设置时的处理 | 返回空字符串 |

---

### 6. 边界情况和错误处理 (4个测试)

| 测试用例 | 描述 | 验证点 |
|---------|------|--------|
| 空选项对象 | 不发送 options 字段 | 使用默认值 |
| 无效工具 ID | 格式错误的 ID | 返回错误 |
| 特殊字符处理 | 占位符值包含特殊字符 | 正确转义 |
| 超长提示词 | 超长的自定义提示词 | 正确处理 |

---

### 7. 集成测试 (1个测试)

| 测试用例 | 描述 | 验证点 |
|---------|------|--------|
| 完整生成流程 | 模拟完整的图片生成请求 | 端到端流程正确 |

---

## 测试结果解读

### 成功输出示例

```
================================================
    提示词模板系统自动化测试
================================================

检查测试环境...
✅ Node.js 版本: v18.x.x
✅ npm 版本: 9.x.x

================================================
    开始运行测试
================================================

  提示词模板系统测试
    1. 内置提示词获取 API
      ✓ 应该成功获取所有工具的内置提示词 (125ms)
      ✓ 应该返回正确的数据结构 (89ms)
      ✓ 应该正确索引按工具 ID 和 identifier (76ms)
    2. 提示词预览 API
      ✓ 应该成功预览提示词（无自定义提示词） (92ms)
      ✓ 应该正确追加用户自定义提示词 (88ms)
      ✓ 应该使用默认占位符值 (71ms)
      ✓ 应该识别未使用的占位符 (105ms)
      ✓ 应该返回 404 当工具不存在 (45ms)
    3. 占位符替换逻辑
      ✓ 应该正确替换所有占位符 (98ms)
      ✓ 应该处理重复的占位符 (87ms)
    4. 提示词优先级机制
      ✓ 应该优先使用数据库中的提示词模板 (63ms)
      ✓ 应该在数据库无模板时返回空字符串 (79ms)
    5. 负向提示词处理
      ✓ 应该正确返回负向提示词 (54ms)
      ✓ 应该处理空的负向提示词 (81ms)
    6. 边界情况和错误处理
      ✓ 应该处理空的选项对象 (67ms)
      ✓ 应该处理无效的工具 ID 格式 (42ms)
      ✓ 应该处理特殊字符在占位符值中 (73ms)
      ✓ 应该处理超长的自定义提示词 (69ms)

  提示词集成测试
    ✓ 应该能够使用内置提示词生成图片（模拟） (156ms)

  19 passing (2s)

================================================
    测试完成
================================================

✅ 所有测试通过
```

### 失败输出示例

```
  提示词模板系统测试
    1. 内置提示词获取 API
      ✓ 应该成功获取所有工具的内置提示词
      ✗ 应该返回正确的数据结构
        AssertionError: expected 'string' to have property 'toolId'

  1 passing (1s)
  1 failing

================================================
    测试完成
================================================

❌ 测试失败，退出码: 1
```

---

## 故障排查

### 常见问题

#### 1. MongoDB 连接失败

**错误信息**:
```
MongooseError: connect ECONNREFUSED 127.0.0.1:27017
```

**解决方案**:
```bash
# 检查 MongoDB 是否运行
sudo systemctl status mongod

# 如果未运行，启动 MongoDB
sudo systemctl start mongod

# 检查连接字符串
echo $MONGODB_URI
```

---

#### 2. 测试超时

**错误信息**:
```
Error: Timeout of 10000ms exceeded
```

**解决方案**:
```bash
# 增加测试超时时间
npx mocha tests/promptTemplate.test.js --timeout 30000
```

---

#### 3. JWT_SECRET 未设置

**错误信息**:
```
Error: JWT_SECRET is not defined
```

**解决方案**:
```bash
# 设置环境变量
export JWT_SECRET="your-secret-key"

# 或者在 .env 文件中设置
JWT_SECRET=your-secret-key
```

---

#### 4. 测试数据冲突

**错误信息**:
```
MongoError: E11000 duplicate key error
```

**解决方案**:
```bash
# 清理测试数据
mongo naodongai_test --eval "db.aitools.deleteMany({identifier: /^test-/})"

# 重新运行测试
./tests/runPromptTests.sh
```

---

#### 5. 依赖包缺失

**错误信息**:
```
Error: Cannot find module 'chai'
```

**解决方案**:
```bash
# 安装测试依赖
cd /www/wwwroot/naodongAI/backend
npm install --save-dev mocha chai supertest
```

---

## 持续集成

### 集成到 package.json

在 `backend/package.json` 中添加测试脚本：

```json
{
  "scripts": {
    "test": "mocha tests/**/*.test.js --timeout 15000 --exit",
    "test:prompt": "mocha tests/promptTemplate.test.js --reporter spec --timeout 15000 --exit",
    "test:watch": "mocha tests/**/*.test.js --watch"
  }
}
```

### 运行命令

```bash
# 运行所有测试
npm test

# 只运行提示词测试
npm run test:prompt

# 监听模式（开发时使用）
npm run test:watch
```

---

## 测试数据清理

测试会自动创建和清理测试数据，但如果测试异常中断，可以手动清理：

```bash
# 连接到测试数据库
mongo naodongai_test

# 清理测试工具
db.aitools.deleteMany({identifier: /^test-/})

# 清理测试用户
db.users.deleteMany({username: /^test_/})

# 退出
exit
```

---

## 相关文档

- [审查工具内置提示词与接口连接机制](../../文档/技术说明/审查工具内置提示词与接口连接机制.md)
- [AI工具提示词管理功能说明](../../文档/专题资料/docs/product/PROMPT_MANAGEMENT_FEATURE.md)
- [后端提示词模板文档](../../文档/专题资料/docs/backend/BACKEND_PROMPT_TEMPLATES.md)

---

## 更新日志

| 版本 | 日期 | 更新内容 | 审查人 |
|------|------|---------|--------|
| 1.0  | 2025-01-15 | 初始版本 | 叶维哲 |

---

**测试文档完成** ✓

