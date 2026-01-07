#!/bin/bash

# 检查 generated 目录中的图片文件权限和路径
# 用于排查图片加载失败问题

GENERATED_DIR="/www/wwwroot/naodong-backend/generated"

echo "=========================================="
echo "检查 generated 目录权限和文件"
echo "=========================================="

if [ ! -d "$GENERATED_DIR" ]; then
    echo "❌ 错误: 目录不存在: $GENERATED_DIR"
    exit 1
fi

echo "✅ 目录存在: $GENERATED_DIR"
echo ""

# 检查目录权限
echo "📁 目录权限:"
ls -ld "$GENERATED_DIR"
echo ""

# 检查目录内容
echo "📂 子目录列表:"
ls -la "$GENERATED_DIR" | head -20
echo ""

# 检查最近的文件
echo "📄 最近的文件（前10个）:"
find "$GENERATED_DIR" -type f -name "*.png" -o -name "*.jpg" -o -name "*.jpeg" | head -10 | while read file; do
    echo "文件: $file"
    ls -lh "$file" | awk '{print "  权限: " $1 " 大小: " $5 " 所有者: " $3 ":" $4}'
done
echo ""

# 检查 Nginx 用户权限（通常是 www-data 或 nginx）
NGINX_USER="www-data"
if id "$NGINX_USER" &>/dev/null; then
    echo "✅ Nginx 用户存在: $NGINX_USER"
    echo "   用户ID: $(id -u $NGINX_USER)"
    echo "   组ID: $(id -g $NGINX_USER)"
    
    # 检查用户是否有读取权限
    if sudo -u "$NGINX_USER" test -r "$GENERATED_DIR"; then
        echo "   ✅ 用户有读取目录权限"
    else
        echo "   ❌ 用户没有读取目录权限"
    fi
else
    echo "⚠️  Nginx 用户不存在: $NGINX_USER"
    echo "   尝试查找其他可能的 Nginx 用户..."
    if id "nginx" &>/dev/null; then
        echo "   找到用户: nginx"
        NGINX_USER="nginx"
    fi
fi
echo ""

# 检查文件权限建议
echo "💡 权限建议:"
echo "   目录权限应该是: 755 (drwxr-xr-x)"
echo "   文件权限应该是: 644 (-rw-r--r--)"
echo "   所有者应该是: 运行后端的用户（通常是 root 或 www）"
echo ""

# 测试文件访问
echo "🧪 测试文件访问:"
TEST_FILE=$(find "$GENERATED_DIR" -type f -name "*.png" | head -1)
if [ -n "$TEST_FILE" ]; then
    echo "   测试文件: $TEST_FILE"
    if [ -r "$TEST_FILE" ]; then
        echo "   ✅ 文件可读"
    else
        echo "   ❌ 文件不可读"
    fi
    
    # 检查文件类型
    file "$TEST_FILE" | head -1
else
    echo "   ⚠️  没有找到测试文件"
fi
echo ""

echo "=========================================="
echo "检查完成"
echo "=========================================="

