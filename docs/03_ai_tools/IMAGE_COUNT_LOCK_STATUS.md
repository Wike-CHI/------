# 前端张数锁定状态确认

## 当前状态

### ✅ 前端已锁定
所有前端工具组件的张数选择器都被锁定：

1. **UI层面**：
   - 张数选择器设置为 `disabled={true}`
   - 固定显示 `value="1"`
   - 只有"1 张"一个选项

2. **代码层面**：
   - 所有工具在生成请求中都硬编码了 `n: 1`
   - 虽然保留了 `imageCount` 状态变量，但未使用

### ✅ 后端支持多张
后端完全支持1-4张生成：

1. **验证规则**（`validation.js:279`）：
   ```javascript
   n: Joi.number().integer().min(1).max(4).optional()
   ```
   - 允许范围：1-4张
   - 可选参数

2. **处理逻辑**（`aiGenerationService.js:1131-1133`）：
   ```javascript
   const imageCount = options.n !== undefined ? parseInt(options.n) : 1;
   const validImageCount = isNaN(imageCount) || imageCount < 1 ? 1 : imageCount;
   ```
   - 支持接收1-4的任意值
   - 默认值为1（如果未提供）

## 解锁步骤

### 只需要修改前端

解锁时，需要修改以下文件中的每个工具组件：

1. **移除禁用状态**：
   ```tsx
   // 修改前
   <Select value="1" disabled={true}>
   
   // 修改后
   <Select value={String(imageCount)} onValueChange={(v) => setImageCount(Number(v) as 1 | 2 | 4)}>
   ```

2. **添加选项**：
   ```tsx
   <SelectContent>
     <SelectItem value="1">1 张</SelectItem>
     <SelectItem value="2">2 张</SelectItem>
     <SelectItem value="4">4 张</SelectItem>
   </SelectContent>
   ```

3. **使用状态变量**：
   ```tsx
   // 修改前
   n: 1, // 生成张数（暂时固定为1张）
   
   // 修改后
   n: imageCount, // 生成张数（使用用户选择的值）
   ```

4. **更新积分计算**：
   ```tsx
   // 修改前
   const totalCredits = getCreditCost(quality, resolution, 1);
   
   // 修改后
   const totalCredits = getCreditCost(quality, resolution, imageCount);
   ```

## 需要修改的工具组件

以下工具组件需要解锁：

1. `FashionDesign.tsx` - 服装设计
2. `ModelDress.tsx` - 模特试衣
3. `FabricTryOn.tsx` - 面料试衣
4. `PoseChange.tsx` - 模特换姿势
5. `StyleToSketch.tsx` - 款式转线稿
6. `PrintDesign.tsx` - 印花设计
7. `PatternExtract.tsx` - 印花提取
8. `ImageRedesign.tsx` - 图片重设计
9. `ComicArt.tsx` - 漫画风格
10. `WhiteBackground.tsx` - 白底图（特殊：固定1张，可能需要保持锁定）

## 注意事项

1. **WhiteBackground 工具**：根据之前的需求，白底图固定为1张，可能需要保持锁定状态
2. **积分计算**：解锁后需要确保积分计算正确使用 `imageCount` 而不是硬编码的 `1`
3. **后端无需修改**：后端已经支持1-4张，无需任何修改

## 总结

✅ **确认**：前端张数已被锁定（UI禁用 + 代码硬编码）  
✅ **确认**：后端支持1-4张（验证规则允许）  
✅ **确认**：解锁时**只需要修改前端**，无需修改后端

