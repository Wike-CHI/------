# 迁移到 bcryptjs 的详细步骤（方案二）

## 如果选择方案二，按以下步骤操作

### 步骤 1: 修改 package.json

将：
```json
"bcrypt": "^5.1.1",
```

替换为：
```json
"bcryptjs": "^2.4.3",
```

### 步骤 2: 修改代码文件

需要修改 3 个文件，将 `require('bcrypt')` 改为 `require('bcryptjs')`：

1. `models/AdminUser.js` - 第 2 行
2. `models/User.js` - 第 2 行  
3. `tests/promptTemplate.test.js` - 第 480 行

**注意**：bcryptjs 的 API 与 bcrypt 完全兼容，只需修改 require 语句即可，其他代码无需改动！

### 步骤 3: 在本地重新安装依赖

```bash
cd naodong-backend
npm uninstall bcrypt
npm install bcryptjs
```

### 步骤 4: 测试验证

```bash
# 测试 bcryptjs 是否正常工作
node -e "const bcrypt = require('bcryptjs'); bcrypt.hash('test', 10).then(h => console.log('✅ bcryptjs 正常:', h.substring(0, 20)));"
```

### 步骤 5: 上传到服务器

现在可以上传整个项目（包括 node_modules），因为 bcryptjs 是纯 JavaScript，跨平台兼容。

### 步骤 6: 在服务器上验证

```bash
cd /www/wwwroot/naodong-backend
node -e "const bcrypt = require('bcryptjs'); bcrypt.hash('test', 10).then(h => console.log('✅ bcryptjs 正常:', h.substring(0, 20)));"
```

---

## 性能说明

- bcryptjs 是纯 JavaScript 实现，性能比原生 bcrypt 慢约 30%
- 但对于登录验证场景（每次登录只验证一次），性能差异可忽略
- 如果每天登录次数 < 10万次，性能影响不明显

## 兼容性说明

- bcryptjs 生成的哈希值与 bcrypt 完全兼容
- 已存在的密码哈希值无需重新生成
- 可以无缝切换，不影响现有用户

