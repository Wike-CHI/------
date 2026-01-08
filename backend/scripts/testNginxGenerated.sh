#!/bin/bash

# 测试 Nginx generated 路径配置
# 用于排查图片访问问题

echo "=========================================="
echo "测试 Nginx generated 路径配置"
echo "=========================================="

# 测试文件路径
TEST_FILE="/www/wwwroot/kairos-backend/generated/20251128/test.png"
TEST_DATE="20251128"

echo "1. 检查文件是否存在:"
if [ -f "$TEST_FILE" ]; then
    echo "   ✅ 文件存在: $TEST_FILE"
    ls -lh "$TEST_FILE"
else
    echo "   ❌ 文件不存在: $TEST_FILE"
    echo ""
    echo "   检查目录内容:"
    DATE_DIR="/www/wwwroot/kairos-backend/generated/$TEST_DATE"
    if [ -d "$DATE_DIR" ]; then
        echo "   目录存在，文件列表:"
        ls -lh "$DATE_DIR" | head -10
    else
        echo "   目录不存在: $DATE_DIR"
        echo "   可用的日期目录:"
        ls -d /www/wwwroot/kairos-backend/generated/*/ 2>/dev/null | head -5
    fi
fi
echo ""

echo "2. 检查 Nginx 配置:"
NGINX_CONF="/etc/nginx/sites-enabled/kairos.xingjuai.icu"
if [ ! -f "$NGINX_CONF" ]; then
    NGINX_CONF="/etc/nginx/conf.d/kairos.xingjuai.icu.conf"
fi
if [ ! -f "$NGINX_CONF" ]; then
    NGINX_CONF="/www/server/panel/vhost/nginx/kairos.xingjuai.icu.conf"
fi

if [ -f "$NGINX_CONF" ]; then
    echo "   ✅ 找到 Nginx 配置文件: $NGINX_CONF"
    echo ""
    echo "   检查 /generated/ location 配置:"
    if grep -q "location.*generated" "$NGINX_CONF"; then
        grep -A 20 "location.*generated" "$NGINX_CONF" | head -25
    else
        echo "   ⚠️  配置文件中没有找到 /generated/ location"
        echo "   可能需要将 deploy/nginx/nginx.conf 的内容复制到实际配置文件中"
        echo ""
        echo "   检查是否有其他 location 配置:"
        grep -E "location.*/" "$NGINX_CONF" | head -10
    fi
else
    echo "   ⚠️  未找到 Nginx 配置文件"
    echo "   请手动检查 Nginx 配置"
fi
echo ""

echo "3. 测试 Nginx 配置语法:"
if sudo nginx -t 2>&1 | grep -q "syntax is ok"; then
    echo "   ✅ Nginx 配置语法正确"
else
    echo "   ❌ Nginx 配置语法错误:"
    sudo nginx -t 2>&1
fi
echo ""

echo "4. 检查 Nginx 是否已重新加载:"
if [ -f /var/run/nginx.pid ]; then
    NGINX_PID=$(cat /var/run/nginx.pid)
    echo "   Nginx PID: $NGINX_PID"
    echo "   建议重新加载配置: sudo nginx -s reload"
else
    echo "   ⚠️  未找到 Nginx PID 文件"
fi
echo ""

echo "5. 测试实际存在的文件:"
if [ -d "$DATE_DIR" ]; then
    # 获取第一个实际存在的文件
    ACTUAL_FILE=$(ls "$DATE_DIR"/*.png 2>/dev/null | head -1)
    if [ -n "$ACTUAL_FILE" ]; then
        ACTUAL_FILENAME=$(basename "$ACTUAL_FILE")
        echo "   找到实际文件: $ACTUAL_FILENAME"
        echo "   文件路径: $ACTUAL_FILE"
        echo ""
        
        # 测试 URL 访问
        if command -v curl &> /dev/null; then
            TEST_URL="https://kairos.xingjuai.icu/generated/$TEST_DATE/$ACTUAL_FILENAME"
            echo "   测试 URL: $TEST_URL"
            RESPONSE=$(curl -s -o /dev/null -w "%{http_code}" "$TEST_URL" 2>/dev/null)
            if [ "$RESPONSE" = "200" ]; then
                echo "   ✅ 返回 200 (文件可以正常访问)"
            elif [ "$RESPONSE" = "404" ]; then
                echo "   ❌ 返回 404 (文件存在但无法访问，可能是 Nginx 配置问题)"
            elif [ "$RESPONSE" = "301" ] || [ "$RESPONSE" = "302" ]; then
                echo "   ❌ 返回 $RESPONSE (重定向，可能被 location / 捕获)"
            else
                echo "   ⚠️  返回 $RESPONSE (未知状态)"
            fi
            
            # 检查响应头
            echo ""
            echo "   检查响应头:"
            curl -s -I "$TEST_URL" 2>/dev/null | head -10
        else
            echo "   ⚠️  curl 未安装，跳过 URL 测试"
        fi
    else
        echo "   ⚠️  目录中没有找到 .png 文件"
    fi
else
    echo "   ⚠️  日期目录不存在"
fi
echo ""

echo "=========================================="
echo "诊断建议:"
echo "=========================================="
echo "1. 如果文件不存在，检查数据库中 public_url 路径是否正确"
echo "2. 如果文件存在但返回 404，检查 Nginx 配置是否正确加载"
echo "3. 如果返回重定向，说明 location / 捕获了请求，检查 location 优先级"
echo "4. 确保运行: sudo nginx -t && sudo nginx -s reload"
echo ""

