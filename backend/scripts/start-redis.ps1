# Redis 启动脚本 (PowerShell)
# 用于 Windows 环境

Write-Host "🔍 检查 Redis 状态..." -ForegroundColor Cyan

# 检查 Docker 是否运行
$dockerRunning = docker info 2>&1 | Out-Null
if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Docker 未运行，请先启动 Docker Desktop" -ForegroundColor Red
    exit 1
}

Write-Host "✅ Docker 正在运行" -ForegroundColor Green

# 检查 Redis 容器是否存在
$redisContainer = docker ps -a --filter "name=naodongai-redis" --format "{{.Names}}"
if ($redisContainer -eq "naodongai-redis") {
    Write-Host "📦 Redis 容器已存在" -ForegroundColor Yellow
    
    # 检查容器是否运行
    $redisRunning = docker ps --filter "name=naodongai-redis" --format "{{.Names}}"
    if ($redisRunning -eq "naodongai-redis") {
        Write-Host "✅ Redis 容器正在运行" -ForegroundColor Green
        Write-Host "Redis 地址: localhost:6379" -ForegroundColor Cyan
    } else {
        Write-Host "🔄 启动 Redis 容器..." -ForegroundColor Yellow
        docker start naodongai-redis
        if ($LASTEXITCODE -eq 0) {
            Write-Host "✅ Redis 容器已启动" -ForegroundColor Green
        } else {
            Write-Host "❌ Redis 容器启动失败" -ForegroundColor Red
            exit 1
        }
    }
} else {
    Write-Host "📦 创建并启动 Redis 容器..." -ForegroundColor Yellow
    
    # 使用 docker-compose 启动
    if (Test-Path "docker-compose.yml") {
        Write-Host "使用 docker-compose 启动 Redis..." -ForegroundColor Cyan
        docker-compose up -d redis
        if ($LASTEXITCODE -eq 0) {
            Write-Host "✅ Redis 已通过 docker-compose 启动" -ForegroundColor Green
        } else {
            Write-Host "❌ docker-compose 启动失败，尝试直接创建容器..." -ForegroundColor Yellow
            
            # 直接创建 Redis 容器
            docker run -d `
                --name naodongai-redis `
                -p 6379:6379 `
                --restart unless-stopped `
                redis:7.2-alpine redis-server --appendonly yes
            
            if ($LASTEXITCODE -eq 0) {
                Write-Host "✅ Redis 容器已创建并启动" -ForegroundColor Green
            } else {
                Write-Host "❌ Redis 容器创建失败" -ForegroundColor Red
                exit 1
            }
        }
    } else {
        # 直接创建 Redis 容器
        docker run -d `
            --name naodongai-redis `
            -p 6379:6379 `
            --restart unless-stopped `
            redis:7.2-alpine redis-server --appendonly yes
        
        if ($LASTEXITCODE -eq 0) {
            Write-Host "✅ Redis 容器已创建并启动" -ForegroundColor Green
        } else {
            Write-Host "❌ Redis 容器创建失败" -ForegroundColor Red
            exit 1
        }
    }
}

# 等待 Redis 启动
Write-Host "⏳ 等待 Redis 启动..." -ForegroundColor Yellow
Start-Sleep -Seconds 3

# 测试连接
Write-Host "🧪 测试 Redis 连接..." -ForegroundColor Cyan
$testResult = docker exec naodongai-redis redis-cli ping 2>&1
if ($testResult -match "PONG") {
    Write-Host "✅ Redis 连接测试成功！" -ForegroundColor Green
    Write-Host ""
    Write-Host "Redis 配置信息:" -ForegroundColor Cyan
    Write-Host "  地址: localhost:6379" -ForegroundColor White
    Write-Host "  容器名: naodongai-redis" -ForegroundColor White
    Write-Host ""
    Write-Host "下一步:" -ForegroundColor Cyan
    Write-Host "  1. 运行诊断脚本: node scripts/diagnose-redis.js" -ForegroundColor White
    Write-Host "  2. 重启后端服务以连接 Redis" -ForegroundColor White
} else {
    Write-Host "⚠️ Redis 连接测试失败，但容器可能正在启动中..." -ForegroundColor Yellow
    Write-Host "请稍等片刻后运行: node scripts/diagnose-redis.js" -ForegroundColor Yellow
}

