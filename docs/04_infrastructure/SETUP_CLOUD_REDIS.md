# Redis 云服务器连接配置指南

## 🚀 快速配置

### 方法1: 使用脚本（推荐）

```bash
cd backend
node update-redis-uri.js
```

### 方法2: 手动编辑

编辑 `backend/.env` 文件，修改或添加：

```env
REDIS_URL=redis://47.111.164.122:6379

# 如果Redis设置了密码，添加：
# REDIS_PASSWORD=your_redis_password
```

### 方法3: PowerShell 命令

```powershell
# 更新REDIS_URL
$content = Get-Content "backend\.env" -Raw
$content = $content -replace "REDIS_URL=redis://localhost:6379", "REDIS_URL=redis://47.111.164.122:6379"
Set-Content "backend\.env" $content -NoNewline
```

## ✅ 验证配置

```bash
cd backend
node check-redis-env.js
```

应该看到：
```
✅ 已配置为云服务器 Redis
```

## 🧪 测试连接

### 使用 redis-cli：

```bash
# 无密码
redis-cli -h 47.111.164.122 -p 6379

# 有密码
redis-cli -h 47.111.164.122 -p 6379 -a your_password

# 测试
PING
# 应该返回: PONG
```

### 使用项目测试脚本：

```bash
cd backend
node test-redis-connection.js
```

## 🔄 重启服务

配置更新后，**必须重启后端服务**：

```bash
cd backend
npm start
```

应该看到：
```
🌐 连接到云服务器 Redis
✅ Redis 连接成功
```

## 📝 连接字符串格式

### 无密码：
```
redis://47.111.164.122:6379
```

### 有密码（方式1）：
```
redis://:password@47.111.164.122:6379
```

### 有密码（方式2，推荐）：
```env
REDIS_URL=redis://47.111.164.122:6379
REDIS_PASSWORD=your_password
```

## ⚙️ 已优化的配置

项目已自动为云服务器连接优化：

- ✅ **连接超时**: 20秒（本地10秒）
- ✅ **命令超时**: 5秒（本地3秒）
- ✅ **自动重连**: 指数退避策略
- ✅ **降级运行**: Redis不可用时仍可运行

## 🔒 安全建议

1. **设置密码**（如果还没有）:
   ```bash
   redis-cli -h 47.111.164.122 -p 6379
   CONFIG SET requirepass "your_strong_password"
   ```

2. **配置防火墙**: 只允许特定IP访问6379端口

3. **使用SSL/TLS**: 如果支持，启用加密连接

## ❓ 常见问题

### 连接超时

**检查**:
1. 云服务器防火墙是否开放6379端口
2. Redis是否允许外部连接（`bind`配置）
3. 网络连接是否正常

### 认证失败

**解决**: 在 `.env` 中添加 `REDIS_PASSWORD`

### 连接被拒绝

**可能原因**:
- Redis服务未启动
- 防火墙阻止
- Redis只监听本地地址

