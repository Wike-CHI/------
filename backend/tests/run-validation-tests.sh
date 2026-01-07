#!/bin/bash

# 后端验证测试运行脚本
# 审查人：叶维哲
# 创建时间：2024-01-XX

echo "========================================"
echo "后端用户更新验证 - 空值支持测试"
echo "========================================"
echo ""

# 检查是否在backend目录
if [ ! -f "package.json" ]; then
    echo "⚠️  请在backend目录下运行此脚本"
    exit 1
fi

# 检查是否安装了依赖
if [ ! -d "node_modules" ]; then
    echo "⚠️  未找到node_modules，正在安装依赖..."
    npm install
fi

echo "🧪 开始运行测试..."
echo ""

# 运行测试
npm test -- tests/validation-empty-values.test.js

# 检查测试结果
if [ $? -eq 0 ]; then
    echo ""
    echo "========================================"
    echo "✅ 所有后端验证测试通过！"
    echo "========================================"
    echo ""
    echo "测试覆盖："
    echo "  ✓ username 允许 null 和空字符串"
    echo "  ✓ phone 允许 null 和空字符串"
    echo "  ✓ wechat_nickname 允许 null 和空字符串"
    echo "  ✓ business_type 允许 null 和空字符串"
    echo "  ✓ role 允许 null 和空字符串"
    echo "  ✓ 所有字段都为 null 时通过验证"
    echo "  ✓ 所有字段都为空字符串时通过验证"
    echo "  ✓ 空值时跳过格式验证"
    echo "  ✓ 空值时跳过枚举验证"
    echo "  ✓ 有值时仍然进行正常验证"
    echo ""
    echo "后端服务器状态："
    pm2 list | grep naodong-backend
    echo ""
else
    echo ""
    echo "========================================"
    echo "❌ 测试失败！请检查错误信息"
    echo "========================================"
    echo ""
    exit 1
fi

