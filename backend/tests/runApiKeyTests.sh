#!/bin/bash

# API密钥管理功能测试运行脚本
# 
# 使用方法：
# chmod +x runApiKeyTests.sh
# ./runApiKeyTests.sh
#
# 审查人：叶维哲
# 创建时间：2025-11-16

echo "======================================"
echo "  API密钥管理功能测试"
echo "======================================"
echo ""

# 检查是否在正确的目录
if [ ! -f "apiKeyManagement.test.js" ]; then
    echo "❌ 错误：请在tests目录下运行此脚本"
    echo "   当前目录：$(pwd)"
    exit 1
fi

# 检查环境变量
if [ -z "$MONGODB_URI" ]; then
    echo "⚠️  警告：未设置MONGODB_URI环境变量"
    echo "   将使用默认值：mongodb://localhost:27017/naodongAI"
fi

if [ -z "$ENCRYPTION_KEY" ]; then
    echo "❌ 错误：未设置ENCRYPTION_KEY环境变量"
    echo "   请在.env文件中设置ENCRYPTION_KEY"
    exit 1
fi

echo "✅ 环境变量检查通过"
echo ""

# 运行测试
echo "开始运行测试..."
echo ""

node apiKeyManagement.test.js

# 获取测试结果
TEST_RESULT=$?

echo ""
echo "======================================"
echo "  测试完成"
echo "======================================"

if [ $TEST_RESULT -eq 0 ]; then
    echo "✅ 所有测试通过"
    exit 0
else
    echo "❌ 测试失败"
    exit 1
fi

