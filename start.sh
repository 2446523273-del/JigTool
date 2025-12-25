#!/bin/bash

# 启动脚本
set -e

echo "🚀 启动Jig Tool Web开发环境..."

# 检查Docker是否运行
if ! docker info > /dev/null 2>&1; then
    echo "❌ Docker daemon未运行！"
    echo "   请先启动Docker Desktop或Docker服务"
    echo "   macOS: 打开Docker Desktop应用"
    echo "   Linux: sudo systemctl start docker"
    exit 1
fi

# 检查.env文件
if [ ! -f .env ]; then
    echo "📝 创建.env文件..."
    cp .env.example .env
    echo "⚠️  请编辑.env文件并设置必要的配置"
fi

# 构建并启动服务
echo "🔨 构建Docker镜像..."
docker-compose build

echo "📦 启动服务..."
docker-compose up -d

# 等待数据库就绪
echo "⏳ 等待数据库就绪..."
sleep 5

# 运行迁移
echo "🗄️  运行数据库迁移..."
sleep 3  # 再等待一下确保服务完全启动
if docker-compose exec -T web python manage.py migrate 2>/dev/null; then
    echo "✅ 数据库迁移完成"
else
    echo "⚠️  数据库迁移失败，请检查服务状态"
    echo "   运行 'docker-compose logs web' 查看日志"
fi

echo "✅ 服务已启动！"
echo ""
echo "📋 服务地址:"
echo "   - Django Admin: https://localhost:8000/admin"
echo "   - API: https://localhost:8000/api/image-review/"
echo ""
echo "📝 创建超级用户:"
echo "   docker-compose exec web python manage.py createsuperuser"
echo ""
echo "📊 查看日志:"
echo "   docker-compose logs -f"

