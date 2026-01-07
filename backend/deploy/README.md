# 脑洞AI 部署指南

## 项目结构

```
naodong-deploy/
├── docker-compose.yml          # Docker Compose 配置文件
├── nginx/                      # Nginx 配置目录
│   ├── naodong-app.conf       # 前端应用配置
│   └── naodong-admin.conf     # 管理后台配置
├── ssl/                        # SSL 证书目录
│   ├── ainaodong.cn.crt
│   ├── ainaodong.cn.key
│   ├── admin.ainaodong.cn.crt
│   └── admin.ainaodong.cn.key
├── naodong-app/               # 前端应用
│   └── dist/                  # 打包后的文件
├── naodong-admin/             # 管理后台
│   └── dist/                  # 打包后的文件
└── naodong-backend/           # 后端源码
```

## 服务说明

### 1. naodong-app (前端应用)
- **域名**: ainaodong.cn
- **端口**: 80 (HTTP), 443 (HTTPS)
- **用途**: 放置打包后的前端应用 dist 文件

### 2. naodong-admin (管理后台)
- **域名**: admin.ainaodong.cn
- **端口**: 8080 (HTTP), 8443 (HTTPS)
- **用途**: 放置打包后的管理后台 dist 文件

### 3. naodong-backend (后端服务)
- **端口**: 3000
- **用途**: Node.js 后端应用源码

### 4. MongoDB
- **端口**: 27017
- **数据库**: naodongAI

### 5. Redis
- **端口**: 6379

## 部署步骤

### 1. 准备 SSL 证书

将 SSL 证书文件放入 `ssl/` 目录：

```bash
# 主域名证书
ssl/ainaodong.cn.crt
ssl/ainaodong.cn.key

# 管理后台证书
ssl/admin.ainaodong.cn.crt
ssl/admin.ainaodong.cn.key
```

如果没有 SSL 证书，可以：
- 使用 Let's Encrypt 免费证书
- 或暂时注释掉 nginx 配置中的 HTTPS 部分

### 2. 部署前端应用

将打包后的前端文件复制到对应目录：

```bash
# 前端应用
cp -r /path/to/naodong-app/dist/* ./naodong-app/dist/

# 管理后台
cp -r /path/to/naodong-admin/dist/* ./naodong-admin/dist/
```

### 3. 部署后端应用

将后端源码复制到 `naodong-backend/` 目录：

```bash
cp -r /path/to/backend/* ./naodong-backend/
```

确保后端目录包含：
- `package.json`
- `package-lock.json`
- 源代码文件

### 4. 配置环境变量

复制并编辑环境变量文件：

```bash
cp .env.example .env
# 编辑 .env 文件，填入实际配置
```

### 5. 启动服务

```bash
# 启动所有服务
docker-compose up -d

# 查看日志
docker-compose logs -f

# 查看服务状态
docker-compose ps
```

### 6. 停止服务

```bash
# 停止所有服务
docker-compose down

# 停止并删除数据卷
docker-compose down -v
```

## DNS 配置

确保域名已正确配置 DNS 记录：

```
A     ainaodong.cn              -> 服务器IP
A     www.ainaodong.cn          -> 服务器IP
A     admin.ainaodong.cn        -> 服务器IP
```

## 常用命令

```bash
# 重启某个服务
docker-compose restart naodong-app

# 查看某个服务的日志
docker-compose logs -f naodong-backend

# 进入容器
docker exec -it naodong-backend sh

# 重新构建并启动
docker-compose up -d --build

# 更新前端文件后重启 nginx
docker-compose restart naodong-app naodong-admin
```

## 注意事项

1. **SSL 证书**: 确保 SSL 证书文件路径正确，且证书有效
2. **端口映射**: 确保服务器防火墙开放了 80、443、8080、8443 端口
3. **数据备份**: 定期备份 MongoDB 和 Redis 数据
4. **日志监控**: 定期查看服务日志，及时发现问题
5. **更新部署**: 前端更新只需替换 dist 文件并重启 nginx；后端更新需要重新构建镜像

## 故障排查

### 前端无法访问
- 检查 dist 文件是否正确复制
- 检查 nginx 配置是否正确
- 查看 nginx 日志：`docker-compose logs naodong-app`

### 后端无法启动
- 检查依赖是否安装：`docker exec -it naodong-backend npm install`
- 检查环境变量配置
- 查看后端日志：`docker-compose logs naodong-backend`

### 数据库连接失败
- 检查 MongoDB 是否正常运行：`docker-compose ps`
- 检查网络配置：`docker network inspect naodong-deploy_naodongai-network`
