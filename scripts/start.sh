#!/bin/bash
# JigTool项目启动脚本
# 用于自动化部署和管理JigTool项目
# 使用方法：
#   ./scripts/start.sh          # 启动服务（不重新构建镜像）
#   ./scripts/start.sh --build  # 启动服务并重新构建镜像

# 设置脚本执行出错时立即退出
set -e

echo "🚀 启动JigTool生产环境..."

# -------------------- 🔍 检查Docker是否运行 --------------------
if ! docker info > /dev/null 2>&1; then
    echo "❌ Docker未运行，请启动Docker Desktop"
    # 自动打开Docker Desktop（仅macOS）
    open -a Docker
    echo "⏳ 等待Docker启动..."
    # 等待30秒，给Docker足够的启动时间
    sleep 30
fi

# -------------------- 🔨 构建镜像（如果需要） --------------------
if [ "$1" = "--build" ]; then
    echo "🔨 构建Docker镜像..."
    # 构建所有服务的Docker镜像
    docker-compose build
fi

# -------------------- ⏳ 启动服务 --------------------
echo "⏳ 启动服务..."
# 使用docker-compose up -d启动所有服务（-d表示后台运行）
docker-compose up -d

# -------------------- 🗄️ 执行数据库迁移 --------------------
echo "🗄️ 执行数据库迁移..."
# 进入web容器，执行Django数据库迁移命令
# --noinput表示自动回答所有提示为yes
docker-compose exec -T web python manage.py migrate --noinput

# -------------------- 📁 收集静态文件 --------------------
echo "📁 收集静态文件..."
# 进入web容器，执行Django收集静态文件命令
docker-compose exec -T web python manage.py collectstatic --noinput

# -------------------- 👤 创建超级用户（如果不存在） --------------------
echo "👤 检查超级用户..."
# 进入web容器，执行Python脚本检查并创建超级用户
docker-compose exec -T web python manage.py shell -c "
from django.contrib.auth import get_user_model
User = get_user_model()
if not User.objects.filter(username='admin').exists():
    # 创建超级用户：用户名=admin，邮箱=admin@localhost，密码=admin123
    User.objects.create_superuser('admin', 'admin@localhost', 'admin123')
    print('超级用户创建成功')
else:
    print('超级用户已存在')
"

# -------------------- 📊 显示部署结果 --------------------
echo ""
echo "✅ 部署完成！"
echo "📊 服务状态:"
# 显示所有服务的状态
docker-compose ps

echo ""
echo "🌐 访问地址:"
echo "   - Django应用: http://localhost:8000"
echo "   - Admin后台: http://localhost:8000/admin"
echo ""
echo "🔑 默认管理员账号:"
echo "   - 用户名: admin"
echo "   - 密码: admin123"
echo "   - 建议: 登录后立即修改密码"
echo ""
echo "🔧 常用管理命令:"
echo "   - 查看日志: docker-compose logs"
echo "   - 查看实时日志: docker-compose logs -f"
echo "   - 停止服务: docker-compose down"
echo "   - 重启服务: docker-compose restart"
echo "   - 进入web容器: docker-compose exec web bash"
echo "   - 查看数据库状态: docker-compose exec db psql -U jiguser -d jigtool -c '\l'"
