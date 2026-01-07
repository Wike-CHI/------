#!/bin/bash

# 修复 generated 目录和文件的权限
# 确保 Nginx 可以正确访问图片文件

GENERATED_DIR="/www/wwwroot/naodong-backend/generated"

echo "=========================================="
echo "修复 generated 目录权限"
echo "=========================================="

if [ ! -d "$GENERATED_DIR" ]; then
    echo "❌ 错误: 目录不存在: $GENERATED_DIR"
    exit 1
fi

# 设置目录权限为 755（rwxr-xr-x）
echo "📁 设置目录权限为 755..."
find "$GENERATED_DIR" -type d -exec chmod 755 {} \;
echo "✅ 目录权限已设置"

# 设置文件权限为 644（rw-r--r--）
echo "📄 设置文件权限为 644..."
find "$GENERATED_DIR" -type f -exec chmod 644 {} \;
echo "✅ 文件权限已设置"

# 自动检测 Nginx 用户
echo ""
echo "🔍 检测 Nginx 用户..."
NGINX_USER=""

# 方法1: 从 Nginx 进程检测实际运行用户
if command -v ps &> /dev/null; then
    NGINX_PROCESS_USER=$(ps aux | grep -E '[n]ginx.*master' | awk '{print $1}' | head -1)
    if [ -n "$NGINX_PROCESS_USER" ] && id "$NGINX_PROCESS_USER" &>/dev/null; then
        NGINX_USER="$NGINX_PROCESS_USER"
        echo "   ✅ 从 Nginx 进程检测到用户: $NGINX_USER"
    fi
fi

# 方法2: 尝试常见的 Nginx 用户名
if [ -z "$NGINX_USER" ]; then
    COMMON_USERS=("www-data" "nginx" "www" "nobody" "http" "apache")
    for user in "${COMMON_USERS[@]}"; do
        if id "$user" &>/dev/null; then
            # 检查这个用户是否在 nginx 组中，或者是否是常见的 web 服务器用户
            if groups "$user" 2>/dev/null | grep -q -E "(nginx|www|www-data|http)" || [ "$user" = "www-data" ] || [ "$user" = "nginx" ] || [ "$user" = "www" ]; then
                NGINX_USER="$user"
                echo "   ✅ 找到常见的 Nginx 用户: $NGINX_USER"
                break
            fi
        fi
    done
fi

# 方法3: 从 Nginx 配置文件检测
if [ -z "$NGINX_USER" ] && [ -f "/etc/nginx/nginx.conf" ]; then
    CONFIG_USER=$(grep -E "^user\s+" /etc/nginx/nginx.conf | awk '{print $2}' | tr -d ';' | head -1)
    if [ -n "$CONFIG_USER" ] && id "$CONFIG_USER" &>/dev/null; then
        NGINX_USER="$CONFIG_USER"
        echo "   ✅ 从 Nginx 配置文件检测到用户: $NGINX_USER"
    fi
fi

# 设置所有者
if [ -n "$NGINX_USER" ]; then
    echo ""
    echo "👤 设置所有者为: $NGINX_USER"
    chown -R "$NGINX_USER:$NGINX_USER" "$GENERATED_DIR"
    echo "✅ 所有者已设置"
else
    echo ""
    echo "⚠️  未找到 Nginx 用户，跳过所有者设置"
    echo ""
    echo "📝 手动设置指南:"
    echo "   1. 查找 Nginx 运行用户:"
    echo "      ps aux | grep nginx | grep master"
    echo ""
    echo "   2. 或者查看 Nginx 配置文件:"
    echo "      grep '^user' /etc/nginx/nginx.conf"
    echo ""
    echo "   3. 手动设置所有者（替换 YOUR_NGINX_USER 为实际用户）:"
    echo "      chown -R YOUR_NGINX_USER:YOUR_NGINX_USER $GENERATED_DIR"
    echo ""
    echo "   4. 常见用户: www-data, nginx, www, nobody"
    echo ""
    echo "   ⚠️  注意: 即使不设置所有者，只要权限是 755/644，"
    echo "       Nginx 通常也能读取文件（如果 Nginx 以 root 运行或文件是全局可读的）"
fi

echo ""
echo "=========================================="
echo "权限修复完成"
echo "=========================================="
echo ""
echo "📋 验证权限:"
ls -ld "$GENERATED_DIR"
echo ""
echo "📄 示例文件权限:"
find "$GENERATED_DIR" -type f | head -3 | while read file; do
    ls -lh "$file"
done
echo ""

# 测试文件访问（如果找到了 Nginx 用户）
if [ -n "$NGINX_USER" ]; then
    TEST_FILE=$(find "$GENERATED_DIR" -type f | head -1)
    if [ -n "$TEST_FILE" ]; then
        echo "🧪 测试文件访问权限:"
        if sudo -u "$NGINX_USER" test -r "$TEST_FILE" 2>/dev/null; then
            echo "   ✅ Nginx 用户可以读取文件"
        else
            echo "   ⚠️  Nginx 用户可能无法读取文件，请检查权限"
        fi
    fi
fi

