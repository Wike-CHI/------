# 架构分析：控件 vs 提示词占位符

## 当前问题分析

### 1. 概念混淆

**当前错误理解**：
- 把"类目"、"方向"、"类型"等下拉框当作"控件"
- 把"提示词输入框"当作"控件"

**正确理解**：

#### 真正的控件（影响积分和输出结果）
- ✅ **质量选择器**（quality）：影响积分消耗（标准版/高清版）
- ✅ **生成张数选择器**（imageCount/n）：影响积分消耗和输出数量
- ✅ **分辨率选择器**（resolution）：影响积分消耗和输出质量
- ✅ **风格选择器**（style）：可能影响输出结果

**特点**：
- 直接影响生成行为
- 影响积分消耗
- 影响输出结果的质量/数量

#### 提示词模板占位符（不影响积分，只改变提示词文本）
- ❌ **类目**（category）：只是模板中的 `{类目}` 变量
- ❌ **方向**（direction）：只是模板中的 `{方向}` 变量
- ❌ **类型**（type）：只是模板中的 `{类型}` 变量
- ❌ **一级类目、二级类目**：只是模板中的 `{一级类目}`、`{二级类目}` 变量
- ❌ **提示词输入框**（prompt）：用户自定义文本，替换模板中的 `{提示词}`

**特点**：
- 不影响积分消耗
- 不影响输出数量
- 只改变提示词的文本内容
- 只是模板变量的值

## 正确的架构设计

### 1. 控件配置（Controls Configuration）

应该只包含真正影响生成行为的控件：

```typescript
interface ToolControls {
  // 质量选择器
  qualitySelector: {
    visible: boolean;  // 是否显示
    options: ['标准版', '高清版'];
    defaultCredits: {
      '标准版': number;
      '高清版': number;
    };
  };
  
  // 生成张数选择器
  imageCountSelector: {
    visible: boolean;  // 是否显示
    min: number;
    max: number;
    default: number;
  };
  
  // 分辨率选择器（如果需要）
  resolutionSelector: {
    visible: boolean;
    options: ['1024x1024', '2048x2048'];
    credits: {
      '1024x1024': number;
      '2048x2048': number;
    };
  };
  
  // 风格选择器（如果需要）
  styleSelector: {
    visible: boolean;
    options: string[];
  };
}
```

### 2. 提示词模板占位符（Prompt Template Placeholders）

应该单独管理，作为模板的一部分：

```typescript
interface PromptTemplate {
  template: string;  // 例如："严格按照此原图的{类目}进行视角转换..."
  placeholders: {
    '类目': {
      label: '类目',
      type: 'dropdown',  // 或 'text', 'textarea'
      options?: string[];  // 如果是下拉框
      required: boolean;
    };
    '方向': {
      label: '方向',
      type: 'dropdown',
      options: ['正面', '背面'],
      required: boolean;
    };
    '提示词': {
      label: '提示词（选填）',
      type: 'textarea',
      required: false;
    };
  };
}
```

## 当前实现的问题

### 问题1：概念混淆
- `toolUIControls.ts` 中包含了"类目"、"方向"、"类型"等，这些不是控件，是提示词占位符

### 问题2：控件配置不完整
- 质量选择器和生成张数选择器是硬编码在组件中的
- 通过 `toolInfo?.qualitySelectorVisible` 和 `toolInfo?.imageCountSelectorVisible` 控制显示
- 但这些配置应该统一管理

### 问题3：积分计算分散
- 每个组件都有自己的 `getCreditCost` 函数
- 应该统一在控件配置中管理

## 建议的改进方案

### 方案1：分离控件和占位符

1. **控件配置**（Controls）：
   - 只包含：质量、生成张数、分辨率等
   - 影响积分和输出结果
   - 统一管理积分计算

2. **提示词模板占位符**（Prompt Placeholders）：
   - 单独管理
   - 只用于替换模板中的变量
   - 不影响积分

### 方案2：保持现状但明确概念

如果不想大改，至少应该：
1. 重命名 `toolUIControls` 为 `toolPromptPlaceholders`
2. 控件配置单独管理（质量、生成张数等）
3. 明确区分两者的作用

## 结论

**控件** = 影响积分和输出结果的配置（质量、张数、分辨率等）
**占位符** = 提示词模板中的变量（类目、方向、类型等）

两者应该分开管理，不应该混在一起。

