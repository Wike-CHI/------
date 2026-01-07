# 宝塔面板部署方案 - bcrypt 兼容性解决方案

## 问题说明
bcrypt 是原生模块，Windows 和 Linux 的二进制文件不兼容。在 Windows 上安装的 `node_modules` 不能直接在 Linux 上使用。

## 方案一：在服务器上重新安装依赖（推荐 ⭐⭐⭐⭐⭐）

### 优点
- 最简单，无需修改代码
- 性能最好（原生模块）
- 兼容性最好

### 操作步骤

1. **上传代码到服务器**（不要上传 node_modules）
   ```bash
   # 在本地，确保 .gitignore 包含 node_modules
   # 上传时排除 node_modules 目录
   ```

2. **在宝塔面板中操作**：
   - 进入项目目录（如：`/www/wwwroot/naodong-backend`）
   - 打开终端（宝塔面板 → 文件 → 终端）

3. **删除旧的 node_modules**（如果已上传）
   ```bash
   cd /www/wwwroot/naodong-backend
   rm -rf node_modules
   ```

4. **重新安装依赖**（在 Linux 服务器上）
   ```bash
   # 确保 Node.js 版本正确（建议 18+ 或 20+）
   node -v
   npm -v
   
   # 安装依赖（会自动为 Linux 编译 bcrypt）
   npm install --production
   
   # 如果安装失败，尝试重建 bcrypt
   npm rebuild bcrypt --build-from-source
   ```

5. **验证安装**
   ```bash
   # 测试 bcrypt 是否正常工作
   node -e "const bcrypt = require('bcrypt'); bcrypt.hash('test', 10).then(h => console.log('✅ bcrypt 正常:', h.substring(0, 20)));"
   ```

6. **启动服务**
   ```bash
   npm start
   # 或使用 PM2
   pm2 start server.js --name naodong-backend
   ```

### 注意事项
- 确保服务器已安装编译工具（gcc, g++, make, python3）
- 宝塔面板通常已包含这些工具，如果没有，运行：
  ```bash
  # CentOS/RHEL
  yum install -y gcc gcc-c++ make python3
  
  # Ubuntu/Debian
  apt-get update && apt-get install -y build-essential python3
  ```

---

## 方案二：使用 bcryptjs（纯 JavaScript 实现）⭐⭐⭐⭐

### 优点
- 跨平台兼容，无需编译
- 部署简单，直接上传 node_modules 即可
- 代码修改量小

### 缺点
- 性能稍慢（纯 JS，非原生）
- 对于高并发场景可能影响性能

### 操作步骤

1. **修改 package.json**
   ```json
   {
     "dependencies": {
       "bcryptjs": "^2.4.3",  // 替换 bcrypt
       // 删除 "bcrypt": "^5.1.1"
     }
   }
   ```

2. **修改代码文件**（3个文件）：
   - `models/AdminUser.js`
   - `models/User.js`
   - `tests/promptTemplate.test.js`

3. **替换代码**：
   ```javascript
   // 旧代码
   const bcrypt = require('bcrypt');
   
   // 新代码
   const bcrypt = require('bcryptjs');
   ```
   **注意**：bcryptjs 的 API 与 bcrypt 完全兼容，无需修改其他代码！

4. **在本地重新安装依赖**
   ```bash
   npm uninstall bcrypt
   npm install bcryptjs
   ```

5. **上传到服务器**（可以包含 node_modules）

6. **验证**
   ```bash
   node -e "const bcrypt = require('bcryptjs'); bcrypt.hash('test', 10).then(h => console.log('✅ bcryptjs 正常:', h.substring(0, 20)));"
   ```

---

## 方案三：使用 Docker 部署 ⭐⭐⭐⭐

### 优点
- 环境一致性最好
- 已有 Dockerfile，开箱即用
- 隔离性好

### 缺点
- 需要服务器支持 Docker
- 配置相对复杂

### 操作步骤

1. **确保服务器已安装 Docker**
   ```bash
   docker --version
   ```

2. **构建镜像**（在服务器上）
   ```bash
   cd /www/wwwroot/naodong-backend
   docker build -t naodong-backend:latest -f deploy/Dockerfile .
   ```

3. **运行容器**
   ```bash
   docker run -d \
     --name naodong-backend \
     -p 10015:3000 \
     --restart unless-stopped \
     -v /www/wwwroot/naodong-backend/.env:/app/.env \
     naodong-backend:latest
   ```

---

## 方案四：在服务器上构建（适合 CI/CD）⭐⭐⭐

### 操作步骤

1. **在服务器上克隆/上传代码**（不含 node_modules）

2. **安装依赖并构建**
   ```bash
   npm install --production
   npm rebuild bcrypt --build-from-source
   ```

3. **使用 PM2 管理进程**
   ```bash
   pm2 start server.js --name naodong-backend
   pm2 save
   pm2 startup
   ```

---

## 推荐方案对比

| 方案 | 难度 | 性能 | 兼容性 | 推荐度 |
|------|------|------|--------|--------|
| 方案一：服务器重装 | ⭐ 简单 | ⭐⭐⭐⭐⭐ 最好 | ⭐⭐⭐⭐⭐ 最好 | ⭐⭐⭐⭐⭐ |
| 方案二：bcryptjs | ⭐⭐ 中等 | ⭐⭐⭐⭐ 良好 | ⭐⭐⭐⭐⭐ 最好 | ⭐⭐⭐⭐ |
| 方案三：Docker | ⭐⭐⭐ 较难 | ⭐⭐⭐⭐⭐ 最好 | ⭐⭐⭐⭐⭐ 最好 | ⭐⭐⭐⭐ |
| 方案四：服务器构建 | ⭐⭐ 中等 | ⭐⭐⭐⭐⭐ 最好 | ⭐⭐⭐⭐⭐ 最好 | ⭐⭐⭐ |

---

## 快速决策指南

- **如果服务器有编译工具** → 选择 **方案一**（最简单）
- **如果不想在服务器上安装依赖** → 选择 **方案二**（bcryptjs）
- **如果已有 Docker 环境** → 选择 **方案三**（Docker）
- **如果需要自动化部署** → 选择 **方案四**（CI/CD）

---

## 常见问题

### Q: 方案一安装失败，提示缺少编译工具？
A: 安装编译工具：
```bash
# CentOS/RHEL
yum install -y gcc gcc-c++ make python3

# Ubuntu/Debian
apt-get update && apt-get install -y build-essential python3
```

### Q: 方案二会影响性能吗？
A: bcryptjs 性能稍慢，但对于大多数应用场景（登录验证）影响可忽略。如果每天登录次数 < 10万次，性能差异不明显。

### Q: 已存在的密码哈希值需要重新生成吗？
A: **不需要**。bcrypt 和 bcryptjs 生成的哈希值格式兼容，可以直接使用。

---

## 建议

**推荐使用方案一**，因为：
1. 最简单，只需在服务器上运行 `npm install`
2. 性能最好
3. 无需修改代码
4. 宝塔面板通常已包含编译工具

如果方案一遇到问题，可以快速切换到方案二（bcryptjs），代码修改量很小。

