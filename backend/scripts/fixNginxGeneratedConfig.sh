#!/bin/bash

# 修复 Nginx 配置，确保 /generated/ location 正确配置
# 将 deploy/nginx/nginx.conf 中的 /generated/ location 添加到实际配置文件中

NGINX_CONF="/www/server/panel/vhost/nginx/kairos.xingjuai.icu.conf"
BACKUP_CONF="${NGINX_CONF}.backup.$(date +%Y%m%d_%H%M%S)"
PROJECT_DIR="/www/wwwroot/kairos-backend"

echo "=========================================="
echo "修复 Nginx /generated/ location 配置"
echo "=========================================="

# 检查配置文件是否存在
if [ ! -f "$NGINX_CONF" ]; then
    echo "❌ 错误: Nginx 配置文件不存在: $NGINX_CONF"
    exit 1
fi

echo "✅ 找到 Nginx 配置文件: $NGINX_CONF"
echo ""

# 检查是否已经有 /generated/ location
if grep -q "location.*generated" "$NGINX_CONF"; then
    echo "⚠️  配置文件中已存在 /generated/ location"
    echo ""
    echo "当前配置:"
    grep -A 30 "location.*generated" "$NGINX_CONF" | head -35
    echo ""
    read -p "是否要替换现有配置? (y/n): " -n 1 -r
    echo ""
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        echo "取消操作"
        exit 0
    fi
    
    # 备份配置文件
    echo "📋 备份配置文件: $BACKUP_CONF"
    cp "$NGINX_CONF" "$BACKUP_CONF"
    
    # 删除旧的 /generated/ location 配置
    echo "🗑️  删除旧的 /generated/ location 配置"
    # 使用 sed 删除从 "location ^~ /generated/" 到下一个 "location" 或 "}" 之间的内容
    sed -i '/location.*generated/,/^[[:space:]]*}/d' "$NGINX_CONF"
else
    echo "📋 备份配置文件: $BACKUP_CONF"
    cp "$NGINX_CONF" "$BACKUP_CONF"
fi

# 查找插入位置（在 location /api/ 之前，或者在 location /uploads/ 之后）
INSERT_LINE=$(grep -n "location /api/" "$NGINX_CONF" | head -1 | cut -d: -f1)

if [ -z "$INSERT_LINE" ]; then
    # 如果没有找到 /api/，尝试在 /uploads/ 之后插入
    INSERT_LINE=$(grep -n "location.*uploads" "$NGINX_CONF" | tail -1 | cut -d: -f1)
    if [ -n "$INSERT_LINE" ]; then
        # 找到 /uploads/ location 的结束位置
        INSERT_LINE=$(sed -n "${INSERT_LINE},$ p" "$NGINX_CONF" | grep -n "^[[:space:]]*}" | head -1 | cut -d: -f1)
        INSERT_LINE=$((INSERT_LINE + INSERT_LINE - 1))
    fi
fi

if [ -z "$INSERT_LINE" ]; then
    echo "❌ 错误: 无法找到合适的插入位置"
    echo "   请手动在配置文件中添加 /generated/ location 配置"
    exit 1
fi

echo "📍 在行 $INSERT_LINE 之前插入新配置"
echo ""

# 生成 /generated/ location 配置
GENERATED_CONFIG="    # 生成文件静态服务（AI 生成的图片等）
    # 使用 root 而不是 alias，确保 try_files 正常工作
    # 访问 /generated/20251128/file.png 时，会在 /www/wwwroot/kairos-backend/generated/20251128/file.png 查找
    # 使用 ^~ 前缀确保最高优先级，不会被 location / 捕获
    location ^~ /generated/ {
        root /www/wwwroot/kairos-backend;
        
        # 处理 OPTIONS 预检请求（必须在 try_files 之前）
        if (\$request_method = 'OPTIONS') {
            add_header Access-Control-Allow-Origin * always;
            add_header Access-Control-Allow-Methods \"GET, HEAD, OPTIONS\" always;
            add_header Access-Control-Allow-Headers \"Range, Content-Type\" always;
            add_header Access-Control-Max-Age 86400 always;
            add_header Content-Type 'text/plain charset=UTF-8';
            add_header Content-Length 0;
            return 204;
        }
        
        # 如果文件不存在，直接返回 404，不要 fallback 到其他 location
        # 使用 =404 确保返回标准的 404 响应，不会被 location / 捕获
        try_files \$uri =404;
        
        # 静态文件缓存（只在文件存在时设置）
        expires 7d;
        add_header Cache-Control \"public, immutable\" always;
        
        # 完整的 CORS 跨域配置（使用 always 确保在所有响应中都添加，包括 404）
        add_header Access-Control-Allow-Origin * always;
        add_header Access-Control-Allow-Methods \"GET, HEAD, OPTIONS\" always;
        add_header Access-Control-Allow-Headers \"Range, Content-Type\" always;
        add_header Access-Control-Expose-Headers \"Content-Length, Content-Range\" always;
    }
"

# 插入配置
sed -i "${INSERT_LINE}i\\${GENERATED_CONFIG}" "$NGINX_CONF"

echo "✅ 配置已添加"
echo ""

# 测试配置语法
echo "🧪 测试 Nginx 配置语法:"
if sudo nginx -t 2>&1 | grep -q "syntax is ok"; then
    echo "   ✅ Nginx 配置语法正确"
    echo ""
    echo "📋 新添加的配置:"
    grep -A 30 "location.*generated" "$NGINX_CONF" | head -35
    echo ""
    echo "=========================================="
    echo "下一步操作:"
    echo "=========================================="
    echo "1. 检查配置是否正确: sudo nginx -t"
    echo "2. 重新加载 Nginx: sudo nginx -s reload"
    echo "3. 测试访问: curl -I https://kairos.xingjuai.icu/generated/20251128/实际文件名.png"
    echo ""
else
    echo "   ❌ Nginx 配置语法错误:"
    sudo nginx -t 2>&1
    echo ""
    echo "⚠️  配置可能有误，已恢复备份"
    cp "$BACKUP_CONF" "$NGINX_CONF"
    exit 1
fi

