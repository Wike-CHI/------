#!/bin/sh
set -e

echo "🚀 Starting Naodong Backend..."

# 等待 MongoDB 就绪
echo "⏳ Waiting for MongoDB..."
until node -e "require('mongoose').connect(process.env.MONGODB_URI).then(() => process.exit(0)).catch(() => process.exit(1))" 2>/dev/null; do
  echo "MongoDB is unavailable - sleeping"
  sleep 2
done
echo "✅ MongoDB is ready"

# 等待 Redis 就绪
echo "⏳ Waiting for Redis..."
sleep 5
echo "✅ Redis should be ready"

# 检查是否需要初始化数据
echo "🔍 Checking if initialization is needed..."

# 运行初始化脚本（仅在首次启动时）
if [ "$RUN_INIT_SCRIPTS" = "true" ]; then
  echo "📦 Running initialization scripts..."
  
  # 初始化订阅计划
  echo "  → Initializing subscription plans..."
  node scripts/initSubscriptionPlans.js || echo "  ⚠️  Subscription plans initialization failed or already exists"
  
  # 添加 AI 工具
  echo "  → Adding AI tools..."
  node scripts/addNewAITools.js || echo "  ⚠️  AI tools initialization failed or already exists"
  
  echo "✅ Initialization scripts completed"
else
  echo "⏭️  Skipping initialization scripts (RUN_INIT_SCRIPTS != true)"
fi

# 启动应用
echo "🎉 Starting Node.js application..."
exec node server.js
