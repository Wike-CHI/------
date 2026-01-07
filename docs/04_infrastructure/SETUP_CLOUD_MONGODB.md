# 配置云服务器 MongoDB 连接

## 问题
当前项目仍然连接到本地 MongoDB，需要配置连接到云服务器。

## 解决步骤

### 1. 检查 `.env` 文件

确保 `backend/.env` 文件存在，并包含以下配置：

```env
MONGODB_URI=mongodb://admin:admin123@47.111.164.122:27017/naodongAI?authSource=admin
```

### 2. 创建或更新 `.env` 文件

如果 `backend/.env` 文件不存在，请创建它：

**Windows (PowerShell):**
```powershell
cd backend
@"
MONGODB_URI=mongodb://admin:admin123@47.111.164.122:27017/naodongAI?authSource=admin
"@ | Out-File -FilePath .env -Encoding utf8
```

**或者手动创建：**
1. 在 `backend` 目录下创建 `.env` 文件
2. 添加以下内容：
   ```
   MONGODB_URI=mongodb://admin:admin123@47.111.164.122:27017/naodongAI?authSource=admin
   ```

### 3. 验证配置

运行检查脚本：
```bash
cd backend
node check-env.js
```

应该看到：
```
✅ 已配置为云服务器 MongoDB
```

### 4. 重启后端服务

配置更新后，**必须重启后端服务**才能生效：

```bash
# 停止当前运行的服务（Ctrl+C）
# 然后重新启动
cd backend
npm start
```

### 5. 验证连接

启动后应该看到：
```
🌐 连接到云服务器 MongoDB
✅ MongoDB 连接成功: 47.111.164.122
```

而不是：
```
💻 连接到本地 MongoDB
✅ MongoDB 连接成功: localhost
```

## 常见问题

### 问题1: `.env` 文件不存在

**解决**: 创建 `backend/.env` 文件并添加 `MONGODB_URI` 配置。

### 问题2: `.env` 文件格式错误

**检查**:
- 确保没有多余的空格
- 确保没有引号（除非值本身包含引号）
- 确保每行一个配置项

**正确格式**:
```
MONGODB_URI=mongodb://admin:admin123@47.111.164.122:27017/naodongAI?authSource=admin
```

**错误格式**:
```
MONGODB_URI="mongodb://admin:admin123@47.111.164.122:27017/naodongAI?authSource=admin"  # 不要加引号
MONGODB_URI = mongodb://...  # 不要有空格
```

### 问题3: 环境变量未加载

**检查**:
1. 确保 `backend/.env` 文件在正确的位置
2. 确保 `dotenv` 包已安装：`npm install dotenv`
3. 重启服务（环境变量只在启动时加载）

### 问题4: 连接超时

如果连接到云服务器时出现超时，检查：
1. 云服务器防火墙是否开放 27017 端口
2. MongoDB 是否允许外部连接
3. 网络连接是否正常

## 快速设置脚本

运行以下命令快速创建 `.env` 文件：

**Windows PowerShell:**
```powershell
cd backend
$content = @"
MONGODB_URI=mongodb://admin:admin123@47.111.164.122:27017/naodongAI?authSource=admin
REDIS_URL=redis://localhost:6379
PORT=8080
"@
$content | Out-File -FilePath .env -Encoding utf8 -NoNewline
Write-Host "✅ .env 文件已创建"
```

**Linux/Mac:**
```bash
cd backend
cat > .env << EOF
MONGODB_URI=mongodb://admin:admin123@47.111.164.122:27017/naodongAI?authSource=admin
REDIS_URL=redis://localhost:6379
PORT=8080
EOF
echo "✅ .env 文件已创建"
```

