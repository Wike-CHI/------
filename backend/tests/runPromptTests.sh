#!/bin/bash

# 提示词模板系统测试运行脚本
# 审查人: 叶维哲
# 创建日期: 2025-01-15

echo "================================================"
echo "    提示词模板系统自动化测试"
echo "================================================"
echo ""

# 检查环境
echo "检查测试环境..."

# 检查 Node.js
if ! command -v node &> /dev/null; then
    echo "❌ Node.js 未安装"
    exit 1
fi
echo "✅ Node.js 版本: $(node --version)"

# 检查 npm
if ! command -v npm &> /dev/null; then
    echo "❌ npm 未安装"
    exit 1
fi
echo "✅ npm 版本: $(npm --version)"

# 检查 MongoDB 连接
echo "检查 MongoDB 连接..."
if ! pgrep -x "mongod" > /dev/null; then
    echo "⚠️  警告: MongoDB 可能未运行"
fi

echo ""
echo "================================================"
echo "    开始运行测试"
echo "================================================"
echo ""

# 设置测试环境变量
export NODE_ENV=test
export JWT_SECRET=${JWT_SECRET:-"test-secret-key"}
export MONGODB_URI=${TEST_MONGODB_URI:-"mongodb://localhost:27017/naodongai_test"}

# 运行测试
echo "执行测试: backend/tests/promptTemplate.test.js"
echo ""

cd "$(dirname "$0")/.." || exit

# 使用 Mocha 运行测试
npx mocha tests/promptTemplate.test.js --reporter spec --timeout 15000 --exit

# 捕获测试结果
TEST_EXIT_CODE=$?

echo ""
echo "================================================"
echo "    测试完成"
echo "================================================"
echo ""

if [ $TEST_EXIT_CODE -eq 0 ]; then
    echo "✅ 所有测试通过"
    exit 0
else
    echo "❌ 测试失败，退出码: $TEST_EXIT_CODE"
    exit $TEST_EXIT_CODE
fi

