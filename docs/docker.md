# 📋 **JigTool项目部署完整方案文档（本地/服务器）**

## 📖 **文档说明**

JigTool项目部署指南，适用于**本地开发环境和服务器生产环境**。

### 🎯 **部署目标**
- 完成JigTool项目部署（本地或服务器）
- 配置HTTPS安全访问

### 📋 **前置准备**
- **本地部署**：macOS 10.15+/Windows 10+，8GB+内存，100GB+磁盘，管理员权限
- **服务器部署**：Ubuntu 20.04+/CentOS 7+，8GB+内存，100GB+磁盘，管理员权限

## 📋 **文档结构**
```
1. 环境检查与评估
2. 部署方案选择
3. 详细部署步骤
4. 配置优化
5. 验证与测试
6. 维护与监控
7. 故障排除
```

---

## 1️⃣ **第一章：环境检查与评估**

### **1.1 硬件环境检查**

执行以下命令检查硬件环境：

```bash
# 硬件信息收集脚本
#!/bin/bash
echo "=== 硬件环境报告 ==="
echo "系统信息:"
sw_vers
echo ""
echo "处理器信息:"
sysctl -n machdep.cpu.brand_string
echo "架构: $(uname -m)"
echo "CPU核心数: $(sysctl -n hw.ncpu)"
echo ""
echo "内存信息:"
MEMORY_GB=$(($(sysctl -n hw.memsize) / 1024 / 1024 / 1024))
echo "内存总量: ${MEMORY_GB} GB"
echo ""
echo "磁盘信息:"
df -h /
echo ""
echo "网络信息:"
ifconfig en0 | grep "inet " | awk '{print "内网IP: "$2}'
echo ""
echo "已安装软件:"
docker --version || echo "Docker: 未安装"
docker compose version || echo "Docker Compose: 未安装"
python3 --version || echo "Python3: 未安装"
git --version || echo "Git: 未安装"
```

**最低要求**：
- 内存 ≥ 8GB，建议16GB
- 可用磁盘空间 ≥ 100GB
- CPU核心数 ≥ 4核

### **1.2 软件环境检查**

**必需软件**：
- Docker Desktop
- Docker Compose
- Python 3.9+
- Git

**可选软件**（根据需要安装）：
- VS Code / PyCharm
- Postman
- TablePlus / DBeaver

**检查命令**：
```bash
docker --version
docker compose version
python3 --version
git --version
```

### **1.3 权限检查**

执行核心权限检查命令：

```bash
# 检查管理员权限
if groups $USER | grep -q '\badmin\b'; then
    echo "✅ 有管理员权限"
else
    echo "⚠️ 无管理员权限，部分操作需要 sudo"
fi

# 检查Docker组权限
if command -v docker &> /dev/null; then
    if groups $USER | grep -q '\bdocker\b'; then
        echo "✅ 在docker组，可直接执行Docker命令"
    else
        echo "⚠️ 不在docker组，Docker命令可能需要sudo"
    fi
fi
```

### **1.4 部署方案选择**

根据环境情况选择部署方案：

| 方案 | 适用场景 | 优点 |
|------|----------|------|
| Docker完整部署 | 资源充足 | 一键部署 |
| 混合部署 | 共享机器 | 灵活配置 |
| 简易部署 | 临时测试 | 快速启动 |

**推荐方案**：Docker完整部署（资源充足时）

### **1.5 部署准备**

1. **环境验证**：确保所有必需软件已安装
2. **资源配置**：Docker分配4-8GB内存，4-6核CPU
3. **目录准备**：创建项目目录
   ```bash
   mkdir -p ~/JigTool-Production
   cd ~/JigTool-Production
   ```

---

## 2️⃣ **第二章：部署方案选择**

### **2.1 三种部署方案对比**

| 方案 | 适用场景 | 复杂度 | 资源要求 | 推荐指数 |
|------|----------|--------|----------|----------|
| **A. Docker完整部署** | 专用部署机，完整功能 | ★★★☆☆ | 内存≥8GB，磁盘≥100GB | ⭐⭐⭐⭐⭐ |
| **B. 混合部署** | 共享机器，有限资源 | ★★★★☆ | 内存≥4GB，磁盘≥50GB | ⭐⭐⭐☆☆ |
| **C. 简易开发部署** | 临时测试 | ★★☆☆☆ | 内存≥2GB，磁盘≥20GB | ⭐⭐☆☆☆ |

### **2.2 最终建议**

**强烈推荐**：方案A（Docker完整部署），操作简单，一键部署，包含完整功能

---

## 3️⃣ **第三章：详细部署步骤**

### **3.1 方案A：Docker完整部署**

#### **步骤1：安装Docker Desktop**

1. 访问Docker官网：[https://www.docker.com/products/docker-desktop/](https://www.docker.com/products/docker-desktop/)
2. 下载并安装适合你系统的Docker Desktop
3. 启动Docker Desktop，等待图标变为绿色

#### **步骤2：配置Docker资源**

1. 打开Docker Desktop设置
2. 配置资源：
   - CPU: 4-6核
   - 内存: 8GB
   - 磁盘镜像大小: 60GB
3. 应用配置并重启Docker

#### **步骤3：创建项目目录**

```bash
mkdir -p ~/JigTool-Production
cd ~/JigTool-Production
```

#### **步骤4：准备项目文件**

获取项目文件：

```bash
# 从Git仓库克隆
git clone https://公司git仓库.com/jigtool.git .
git checkout production

# 或从U盘复制
cp -R /Volumes/JigTool-Project/* .
```

#### **步骤5：创建环境配置文件**

```bash
cat > .env << 'EOF'
# Django基础配置
SECRET_KEY=django-insecure-$(openssl rand -hex 50)
DEBUG=True
ALLOWED_HOSTS=localhost,127.0.0.1,0.0.0.0,192.168.15.255,10.10.15.255,10.10.3.76,192.168.15.60

# 数据库配置
DB_NAME=jigtool
DB_USER=jiguser
DB_PASSWORD=jigpassword
DB_HOST=db
DB_PORT=5432

# Redis配置
REDIS_URL=redis://redis:6379/0
CELERY_BROKER_URL=redis://redis:6379/0
CELERY_RESULT_BACKEND=redis://redis:6379/0

# 文件路径配置
MEDIA_ROOT=/app/media
STATIC_ROOT=/app/staticfiles
IMAGE_LIBRARY_PATH=/app/media/image_library
TAGS_FOLDER_PATH=/app/media/tags
JSON_FILES_PATH=/app/media/json_files
EOF

# 设置文件权限
chmod 600 .env
```

#### **步骤6：配置Docker Compose**

创建或修改docker-compose.yml文件：

```yaml
# docker-compose.yml
version: '3.8'

services:
  # PostgreSQL数据库服务
  db:
    image: postgres:15-alpine
    volumes:
      - postgres_data:/var/lib/postgresql/data
    environment:
      - POSTGRES_DB=jigtool
      - POSTGRES_USER=jiguser
      - POSTGRES_PASSWORD=jigpassword
    ports:
      - "5432:5432"
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U jiguser -d jigtool"]
      interval: 10s
      timeout: 5s
      retries: 5
    networks:
      - jig_network

  # Redis缓存服务
  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5
    networks:
      - jig_network

  # Django Web应用服务
  web:
    build: .
    command: gunicorn jigtool.wsgi:application --bind 0.0.0.0:8000 --workers 3 --certfile=/app/certs/server.crt --keyfile=/app/certs/server.key
    volumes:
      - .:/app
      - /Users/你的用户名/Documents/关卡图片库:/app/media/image_library
      - /Users/你的用户名/Documents/关卡图片库/tags:/app/media/tags
      - /Users/你的用户名/Documents/json:/app/media/json_files
    ports:
      - "0.0.0.0:8000:8000"
    env_file:
      - .env
    environment:
      - CELERY_BROKER_URL=redis://redis:6379/0
      - CELERY_RESULT_BACKEND=redis://redis:6379/0
    depends_on:
      db:
        condition: service_healthy
      redis:
        condition: service_healthy
    networks:
      - jig_network

  # Celery Worker服务
  celery:
    build: .
    command: celery -A jigtool worker -l info
    volumes:
      - .:/app
      - /Users/你的用户名/Documents/关卡图片库:/app/media/image_library
      - /Users/你的用户名/Documents/关卡图片库/tags:/app/media/tags
      - /Users/你的用户名/Documents/json:/app/media/json_files
    env_file:
      - .env
    environment:
      - CELERY_BROKER_URL=redis://redis:6379/0
      - CELERY_RESULT_BACKEND=redis://redis:6379/0
    depends_on:
      - redis
      - db
    networks:
      - jig_network

  # Celery Beat服务
  celery-beat:
    build: .
    command: celery -A jigtool beat -l info
    volumes:
      - .:/app
      - /Users/你的用户名/Documents/关卡图片库:/app/media/image_library
      - /Users/你的用户名/Documents/关卡图片库/tags:/app/media/tags
      - /Users/你的用户名/Documents/json:/app/media/json_files
    env_file:
      - .env
    environment:
      - CELERY_BROKER_URL=redis://redis:6379/0
      - CELERY_RESULT_BACKEND=redis://redis:6379/0
    depends_on:
      - redis
      - db
    networks:
      - jig_network

# 定义挂载卷
volumes:
  postgres_data:
  redis_data:

# 定义网络
networks:
  jig_network:
    driver: bridge
```

**重要**：修改挂载路径为实际路径

#### **步骤7：创建Dockerfile**

```dockerfile
# Dockerfile
FROM python:3.11-slim

WORKDIR /app

# 安装系统依赖
RUN apt-get update && apt-get install -y --fix-missing \
    postgresql-client \
    gcc \
    python3-dev \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

# 安装Python依赖
COPY requirements.txt /app/
RUN pip install --no-cache-dir -r requirements.txt && \
    pip install gunicorn

# 复制项目文件
COPY . /app/

# 暴露端口
EXPOSE 8000

# 设置默认命令
CMD ["gunicorn", "jigtool.wsgi:application", "--bind", "0.0.0.0:8000", "--workers", "3"]
```

#### **步骤8：创建辅助脚本**

创建启动脚本：

```bash
cat > scripts/start.sh << 'EOF'
#!/bin/bash
# JigTool项目启动脚本
set -e

echo "🚀 启动JigTool生产环境..."

# 检查Docker是否运行
if ! docker info > /dev/null 2>&1; then
    echo "❌ Docker未运行，请启动Docker Desktop"
    exit 1
fi

# 构建镜像（如果需要）
if [ "$1" = "--build" ]; then
    echo "🔨 构建Docker镜像..."
    docker-compose build
fi

# 启动服务
echo "⏳ 启动服务..."
docker-compose up -d

# 执行数据库迁移
echo "🗄️ 执行数据库迁移..."
docker-compose exec -T web python manage.py migrate --noinput

# 收集静态文件
echo "📁 收集静态文件..."
docker-compose exec -T web python manage.py collectstatic --noinput

# 创建超级用户（如果不存在）
echo "👤 检查超级用户..."
docker-compose exec -T web python manage.py shell -c "
from django.contrib.auth import get_user_model
User = get_user_model()
if not User.objects.filter(username='admin').exists():
    User.objects.create_superuser('admin', 'admin@localhost', 'admin123')
    print('超级用户创建成功')
else:
    print('超级用户已存在')
"

# 显示部署结果
echo ""
echo "✅ 部署完成！"
echo "📊 服务状态:"
docker-compose ps

echo ""
echo "🌐 访问地址:"
echo "   - Django应用: https://localhost:8000"
echo "   - Admin后台: https://localhost:8000/admin"
echo ""
echo "🔑 默认管理员账号:"
echo "   - 用户名: admin"
echo "   - 密码: admin123"
echo "   - 建议: 登录后立即修改密码"
echo ""
echo "🔧 常用管理命令:"
echo "   - 查看日志: docker-compose logs"
echo "   - 停止服务: docker-compose down"
echo "   - 重启服务: docker-compose restart"
EOF

# 给脚本添加执行权限
chmod +x scripts/start.sh
```

#### **步骤9：启动服务**

```bash
# 启动服务（首次启动需要构建镜像）
./scripts/start.sh --build

# 后续启动（不需要重新构建）
./scripts/start.sh
```

---

## 4️⃣ **第四章：验证与测试**

### **4.1 验证服务状态**

```bash
# 查看服务状态
docker-compose ps

# 查看日志
docker-compose logs -f
```

### **4.2 访问服务**

1. **本地访问**：`https://localhost:8000`
2. **局域网访问**：`https://10.10.3.76:8000`（替换为实际IP）
3. **公网访问**：`https://your-domain.com:8000`（如果配置了域名）

### **4.3 测试功能**

1. 登录Admin后台：`https://localhost:8000/admin`
2. 测试API访问：`https://localhost:8000/api/image-review/`
3. 测试文件上传功能

---

## 5️⃣ **第五章：维护与监控**

### **5.1 常用管理命令**

```bash
# 查看服务状态
docker-compose ps

# 查看日志
docker-compose logs
docker-compose logs -f

# 停止服务
docker-compose down

# 重启服务
docker-compose restart

# 进入web容器
docker-compose exec web bash

# 清理未使用的资源
docker system prune
```

### **5.2 数据库管理**

```bash
# 备份数据库
docker-compose exec db pg_dump -U jiguser -d jigtool > backup.sql

# 恢复数据库
docker-compose exec -T db psql -U jiguser -d jigtool < backup.sql
```

---

## 6️⃣ **第六章：故障排除**

### **6.1 常见问题**

1. **服务启动失败**：
   ```bash
   # 查看日志
docker-compose logs web
   ```

2. **端口被占用**：
   ```bash
   # 检查端口占用
sudo lsof -i :8000
   ```

3. **数据库连接失败**：
   ```bash
   # 检查数据库状态
docker-compose ps db
   ```

---

## 7️⃣ **第七章：部署优化**

### **7.1 生产环境优化**

1. **修改DEBUG为False**：
   ```bash
   # 修改.env文件
   DEBUG=False
   ```

2. **配置HTTPS证书**：
   - 使用正规CA颁发的证书
   - 更新docker-compose.yml中的证书路径

3. **配置Nginx反向代理**：
   - 增加Nginx服务
   - 配置SSL终止和负载均衡

### **7.2 性能优化**

1. 增加Gunicorn worker数量
2. 配置Redis缓存
3. 启用数据库连接池
4. 使用CDN加速静态文件

---

## 8️⃣ **第八章：附录**

### **8.1 环境变量参考**

| 变量名 | 用途 | 默认值 |
|--------|------|--------|
| `SECRET_KEY` | Django安全密钥 | 自动生成 |
| `DEBUG` | 调试模式 | True |
| `ALLOWED_HOSTS` | 允许访问的主机 | localhost,127.0.0.1,0.0.0.0 |
| `DB_NAME` | 数据库名称 | jigtool |
| `DB_USER` | 数据库用户名 | jiguser |
| `DB_PASSWORD` | 数据库密码 | jigpassword |

### **8.2 目录结构**

```
~/JigTool-Production/
├── .env                 # 环境配置文件
├── Dockerfile           # Docker镜像构建文件
├── docker-compose.yml   # Docker Compose配置文件
├── manage.py           # Django项目入口
├── jigtool/            # Django项目主目录
├── services/           # 微服务应用
├── static/             # 静态文件
├── templates/          # HTML模板
├── scripts/            # 辅助脚本
└── certs/              # SSL证书
```

### **8.3 相关文档**

- Django官方文档: [https://docs.djangoproject.com/](https://docs.djangoproject.com/)
- Docker官方文档: [https://docs.docker.com/](https://docs.docker.com/)
- PostgreSQL官方文档: [https://www.postgresql.org/docs/](https://www.postgresql.org/docs/)
- Redis官方文档: [https://redis.io/docs/](https://redis.io/docs/)

---

**文档精简完成！** 本指南保留了核心部署步骤和配置，适合有基础的同事阅读。

**核心内容包括：**
- 环境检查与评估（硬件、软件、权限）
- 部署方案选择（推荐Docker完整部署）
- 详细部署步骤（Docker Desktop安装、资源配置、项目目录创建、环境配置、Docker Compose配置、Dockerfile创建、辅助脚本创建）
- 验证与测试
- 维护与监控
- 故障排除
- 附录（环境变量参考、目录结构、相关文档）

**使用说明：**
1. 按照步骤执行部署，重点关注Docker资源配置和挂载路径修改
2. 首次部署使用`./scripts/start.sh --build`，后续使用`./scripts/start.sh`
3. 访问地址：`https://localhost:8000`或`https://你的IP:8000`
4. 默认管理员账号：admin/admin123（登录后请立即修改）

**部署成功后，你可以：**
- 访问Admin后台：`https://localhost:8000/admin`
- 测试API：`https://localhost:8000/api/image-review/`
- 使用辅助脚本管理服务

本指南已精简了新手友好的详细解释，保留了核心命令和配置，适合有基础的同事快速部署JigTool项目。

1. **评估你的Mac用途**：
   - 如果是专用部署机：选择**方案A**
   - 如果是共享机器：选择**方案B**
   - 如果只是临时测试：选择**方案C**

2. **检查你的资源情况**：
   - 内存 ≥ 8GB，磁盘 ≥ 100GB：选择**方案A**
   - 内存 4-8GB，磁盘 50-100GB：选择**方案B**
   - 内存 < 4GB，磁盘 < 50GB：选择**方案C**

3. **考虑你的技术水平**：
   - 新手用户：选择**方案A**（最容易上手）
   - 有一定经验：可以尝试**方案B**
   - 只是想快速测试：选择**方案C**

4. **考虑你的需求**：
   - 需要完整功能：选择**方案A**
   - 只需要核心功能：选择**方案B**
   - 只是想看看项目：选择**方案C**

### **2.6 最终建议**

对于大多数新手用户，我们**强烈推荐方案A（Docker完整部署）**，原因如下：

- 操作简单，一键部署
- 环境隔离，不会影响你的Mac系统
- 包含完整功能
- 易于维护和升级
- 学习曲线平缓，只需要掌握基本的Docker命令

从第三章开始，我们将详细介绍**方案A（Docker完整部署）**的部署步骤。如果你选择了其他方案，可以跳过相应章节，直接查看适合你的部署步骤。

---

## 3️⃣ **第三章：详细部署步骤**

### **3.1 方案A：Docker完整部署**

#### **步骤1：安装Docker Desktop**

Docker Desktop是运行Docker容器的必要软件。我们提供两种安装方式，推荐使用第一种方法（官网下载），因为它更适合新手。

##### **方法1：通过官网下载（强烈推荐）**

1. **打开浏览器**，访问Docker官网：[https://www.docker.com/products/docker-desktop/](https://www.docker.com/products/docker-desktop/)

2. **下载适合你Mac芯片的版本**：
   - 网站会自动检测你的Mac芯片类型（Intel或Apple Silicon）
   - 如果没有自动检测，你可以手动选择：
     - 对于Apple Silicon芯片（M1/M2/M3等）：选择"Download for Mac (Apple Silicon)"
     - 对于Intel芯片：选择"Download for Mac (Intel Chip)"

3. **安装Docker Desktop**：
   - 下载完成后，在"Downloads"文件夹中找到`.dmg`文件
   - 双击`.dmg`文件，会出现一个安装窗口
   - 将左侧的Docker图标拖动到右侧的Applications文件夹中
   - 等待复制完成（约10-30秒）

4. **启动Docker Desktop**：
   - 打开Launchpad（屏幕下方的火箭图标）
   - 找到Docker图标并点击
   - 首次启动时，会出现一个欢迎窗口
   - 点击"Accept"按钮接受Docker的许可协议
   - 系统可能会提示你输入管理员密码，输入你的Mac登录密码后点击"Install Helper"

5. **等待Docker启动完成**：
   - 启动过程中，Docker图标会在屏幕右上角的菜单栏中显示
   - 当图标变为绿色时，表示Docker已成功启动（约1-2分钟）
   - 如果图标为黄色，表示正在启动；如果为红色，表示启动失败

##### **方法2：使用Homebrew（适合有经验的用户）**

如果你已经安装了Homebrew，可以使用以下命令快速安装Docker Desktop：

```bash
# 安装Homebrew（如果尚未安装）
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# 安装Docker Desktop
brew install --cask docker

# 启动Docker Desktop
open -a Docker

# 等待Docker启动（约1-2分钟）
```

##### **验证Docker安装成功**

安装完成后，我们需要验证Docker是否正常运行：

1. **打开终端**：
   - 点击屏幕左上角的"放大镜"图标（Spotlight搜索）
   - 输入"Terminal"并回车

2. **执行验证命令**：
   ```bash
   # 检查Docker版本
   docker --version
   
   # 检查Docker Compose版本
   docker compose version
   
   # 运行一个测试容器（这是Docker的Hello World示例）
   docker run hello-world
   ```

3. **预期输出**：
   - 如果Docker已安装，会显示类似"Docker version 25.0.0, build 1d32440"的版本信息
   - 运行`docker run hello-world`后，会显示"Hello from Docker!"等欢迎信息
   - 这表明Docker已经成功安装并可以正常运行

4. **常见问题及解决方法**：
   - **问题**：执行`docker run hello-world`时出现"permission denied"错误
     **解决**：确保Docker Desktop已启动，或尝试使用`sudo docker run hello-world`
   
   - **问题**：Docker图标一直是黄色，无法变为绿色
     **解决**：尝试重启Docker Desktop，或检查Mac的安全与隐私设置
   
   - **问题**：Docker启动失败，提示"Docker Desktop is unable to detect a Hypervisor"
     **解决**：确保Mac的虚拟化功能已开启（在BIOS或系统设置中）

##### **为什么需要Docker？**

Docker是一种容器化技术，它可以将应用程序及其依赖项打包到一个可移植的容器中，实现"一次构建，到处运行"。对于JigTool项目来说，Docker可以：
- 简化部署流程，实现一键部署
- 隔离项目环境，不影响其他软件
- 统一开发和生产环境，减少环境差异导致的问题
- 便于维护和升级，降低运维成本

现在，你已经成功安装了Docker Desktop，接下来我们将配置Docker资源，以确保项目能够顺畅运行。

#### **步骤2：配置Docker资源**

Docker资源配置直接影响项目运行性能，正确的配置可以让项目运行更加流畅。我们需要为Docker分配足够的CPU、内存和磁盘空间，以确保所有服务都能正常运行。

##### **为什么需要配置Docker资源？**

Docker默认会限制分配给容器的资源，以避免占用过多的Mac系统资源。但是，JigTool项目需要多个服务同时运行（Django应用、PostgreSQL数据库、Redis缓存、Celery异步任务），如果资源分配不足，可能会导致：
- 服务运行缓慢或卡顿
- 容器频繁重启或崩溃
- 数据库连接超时
- 异步任务执行失败

因此，我们需要根据Mac的实际配置，为Docker分配合适的资源。

##### **详细配置步骤**

1. **打开Docker设置**：
   - 点击屏幕右上角菜单栏中的Docker图标（绿色鲸鱼图标）
   - 在弹出的下拉菜单中，选择 "Preferences"（旧版本）或 "Settings"（新版本）
   - 如果是首次使用Docker，可能需要等待Docker完全启动后才能打开设置

2. **进入资源配置页面**：
   - 在左侧菜单栏中，找到并点击 "Resources" 选项
   - 你将看到CPU、Memory、Swap和Disk image size等资源的配置选项

3. **配置基础资源（核心步骤）**：
   - **CPU配置**：
     - 拖动CPU滑块或直接输入数值
     - 建议设置为4-6核（根据你的Mac实际CPU核心数调整）
     - 例如：如果你的Mac有8核CPU，建议设置为4核；如果有12核，建议设置为6核
     - 不要将所有CPU核心都分配给Docker，否则会影响Mac系统的正常运行
   
   - **Memory配置**：
     - 拖动Memory滑块或直接输入数值
     - 建议设置为8GB（至少6GB，否则可能导致服务崩溃）
     - 例如：如果你的Mac有16GB内存，建议分配8GB给Docker
     - 如果内存不足，可能导致容器重启或运行缓慢
   
   - **Swap配置**：
     - Swap是虚拟内存，用于缓解内存不足的情况
     - 建议设置为1GB
     - 不要设置过大的Swap，否则会影响性能
   
   - **Disk image size配置**：
     - 这是Docker镜像和容器数据的存储空间
     - 建议设置为60GB（预留足够空间存储Docker镜像和数据）
     - 随着使用时间的增加，Docker镜像和数据会占用越来越多的空间
     - 如果空间不足，可能导致无法下载新的Docker镜像

4. **配置高级选项（优化性能）**：
   - 点击 "Advanced" 或 "Experimental Features" 选项卡
   - 根据你的Mac情况，确保以下选项正确设置：
     - ✅ **Enable Docker Compose V2**: 启用Docker Compose V2支持（新版本Docker默认启用）
     - ❌ **Expose daemon on tcp://localhost:2375**: 不要勾选，这会暴露Docker守护进程，存在安全风险
     - ✅ **Use gRPC FUSE for file sharing**: 提升文件共享性能（推荐启用）
     - ✅ **Use Virtualization Framework**: 利用Mac原生虚拟化框架（推荐启用）
     - ✅ **Use Rosetta**: 仅Apple Silicon芯片需要勾选，提升兼容性
     - ✅ **Set vmType to virtiofs**: 使用virtiofs提升文件系统性能（推荐启用）

5. **应用配置并重启Docker**：
   - 完成所有配置后，点击右下角的 "Apply & Restart" 按钮
   - Docker会保存配置并重启（约1-2分钟）
   - 重启过程中，Docker图标会变为黄色，然后变为绿色
   - 当图标变为绿色时，表示Docker已成功重启并应用了新的配置

##### **不同Mac配置下的推荐资源分配**

| Mac配置 | CPU核心数 | 内存 | 推荐分配 |
|---------|----------|------|----------|
| **低配Mac** | 4核 | 8GB | CPU: 2核<br>Memory: 4GB<br>Swap: 1GB<br>Disk: 40GB |
| **中配Mac** | 8核 | 16GB | CPU: 4核<br>Memory: 8GB<br>Swap: 1GB<br>Disk: 60GB |
| **高配Mac** | 12核+ | 32GB+ | CPU: 6-8核<br>Memory: 12-16GB<br>Swap: 2GB<br>Disk: 80GB |

##### **验证资源配置是否生效**

配置完成后，我们可以验证资源配置是否生效：

1. **打开终端**
2. **执行以下命令**：
   ```bash
   # 查看Docker系统信息，包括资源配置
   docker info | grep -A 10 "CPUs"
   ```

3. **预期输出**：
   - 会显示Docker分配的CPU核心数、内存大小等信息
   - 例如："CPUs: 4"、"Total Memory: 8.0GiB"等

4. **常见问题及解决方法**：
   - **问题**：Docker重启后，配置没有生效
     **解决**：尝试重新打开Docker设置，检查配置是否正确，然后再次点击"Apply & Restart"
   
   - **问题**：无法设置超过建议值的资源
     **解决**：Docker会根据你的Mac实际配置限制最大可分配资源，无法超过这个限制
   
   - **问题**：配置后Docker启动失败
     **解决**：尝试减少分配的资源，特别是内存和CPU，然后重新启动

##### **资源配置的最佳实践**

1. **不要过度分配资源**：将所有资源都分配给Docker会影响Mac系统的正常运行
2. **根据实际需求调整**：如果项目运行缓慢，可以适当增加资源分配
3. **定期清理Docker资源**：使用`docker system prune`命令清理未使用的镜像和容器
4. **监控资源使用情况**：在Docker Desktop中可以查看实时的资源使用情况

现在，你已经成功配置了Docker资源，接下来我们将创建项目目录结构，为部署做准备。

#### **步骤3：创建项目目录结构**

项目目录是存放所有与JigTool相关文件的地方，包括代码、配置文件、日志等。一个清晰的目录结构有助于后续的部署和维护。

##### **为什么需要创建专门的项目目录？**

- **集中管理**：将所有项目文件集中存放在一个目录中，便于管理和维护
- **避免冲突**：避免与其他项目或文件发生冲突
- **Docker挂载**：这个目录将被挂载到Docker容器中，实现文件共享
- **权限控制**：便于设置和管理文件权限

##### **详细创建步骤**

1. **打开终端**：
   - 确保你已经退出Docker设置界面
   - 终端应该已经打开，如果没有，请按照前面的步骤打开

2. **执行以下命令**：
   ```bash
   # 创建项目主目录，使用易于识别的名称
   # -p 参数表示如果父目录不存在，会自动创建
   mkdir -p ~/JigTool-Production
   
   # 进入项目主目录
   cd ~/JigTool-Production
   
   # 设置目录权限，确保Docker容器可以正常访问
   # 755 表示：文件所有者有读、写、执行权限；组用户和其他用户有读、执行权限
   chmod -R 755 ~/JigTool-Production
   
   # 创建项目子目录结构
   # 这些子目录将用于存放不同类型的文件
   mkdir -p scripts backups logs monitoring
   
   # 验证目录创建成功
   # 查看当前所在目录（应该输出：/Users/你的用户名/JigTool-Production）
   pwd
   
   # 查看目录结构（应该看到我们创建的子目录）
   ls -la
   ```

3. **预期输出**：
   - `pwd`命令会显示你的当前目录路径，应该是`/Users/你的用户名/JigTool-Production`
   - `ls -la`命令会显示目录结构，应该看到我们创建的`scripts`、`backups`、`logs`、`monitoring`等子目录

4. **项目目录结构说明**：
   | 目录名称 | 用途 |
   |----------|------|
   | `~/JigTool-Production` | 项目主目录，存放所有项目文件 |
   | `scripts` | 存放辅助脚本，如启动脚本、维护脚本等 |
   | `backups` | 存放数据库备份和其他重要文件的备份 |
   | `logs` | 存放项目日志文件 |
   | `monitoring` | 存放监控相关配置文件 |
   | 后续会添加 | 代码文件、Docker配置文件、环境配置文件等 |

5. **常见问题及解决方法**：
   - **问题**：执行`mkdir`命令时出现"Permission denied"错误
     **解决**：尝试使用`sudo mkdir -p ~/JigTool-Production`，然后输入管理员密码
   
   - **问题**：目录创建成功，但权限设置失败
     **解决**：尝试使用`sudo chmod -R 755 ~/JigTool-Production`
   
   - **问题**：无法进入项目目录
     **解决**：检查目录是否存在，使用`ls -la ~/JigTool-Production`确认

##### **目录管理的最佳实践**

1. **使用有意义的目录名称**：避免使用过于简单或容易混淆的目录名称
2. **保持目录结构清晰**：定期清理和整理目录，避免文件混乱
3. **注意权限设置**：确保目录和文件的权限设置正确，避免安全问题
4. **定期备份重要目录**：特别是`backups`和`logs`目录，定期备份到其他位置

现在，你已经成功创建了项目目录结构，接下来我们将准备项目文件。

#### **步骤4：准备项目文件**

项目文件是部署的核心，包含了JigTool项目的所有代码、配置和依赖信息。你需要从以下任意一种方式获取项目文件：

##### **为什么项目文件如此重要？**

- 项目文件包含了JigTool的所有功能实现
- 缺少关键文件会导致部署失败
- 文件结构和内容直接影响项目的运行效果
- 确保获取的是最新的稳定版本

##### **方式1：从U盘或共享位置复制（适合离线部署）**

如果你的网络环境有限，或者项目文件已经通过U盘或其他共享方式提供，可以使用这种方法：

1. **插入U盘或访问共享位置**：
   - 将包含项目文件的U盘插入Mac的USB接口
   - 等待系统自动挂载U盘
   - 或者访问公司内部的共享文件夹

2. **执行以下命令**：
   ```bash
   # 先检查U盘是否已挂载
   # 列出所有挂载的磁盘，找到你的U盘名称
   ls -la /Volumes/
   
   # 假设你的U盘名称为"JigTool-Project"，复制项目文件到部署目录
   # 将"JigTool-Project"替换为实际的U盘名称
   cp -R /Volumes/JigTool-Project/* ~/JigTool-Production/
   
   # 验证文件复制成功
   # 进入项目目录
   cd ~/JigTool-Production
   # 查看目录内容，应该看到项目文件
   ls -la
   ```

3. **预期输出**：
   - 执行`ls -la /Volumes/`后，会看到所有挂载的磁盘，包括你的U盘
   - 复制完成后，执行`ls -la`会看到项目文件，如`Dockerfile`、`docker-compose.yml`等

##### **方式2：从Git仓库克隆（推荐，适合在线部署）**

如果项目代码托管在Git仓库（如GitHub、GitLab、Gitee等），推荐使用这种方式：

1. **确保你有Git仓库的访问权限**：
   - 如果你是首次使用Git，需要配置Git用户名和邮箱
   - 如果你需要访问私有仓库，需要配置SSH密钥或用户名密码

2. **执行以下命令**：
   ```bash
   # 进入项目目录
   cd ~/JigTool-Production
   
   # 从Git仓库克隆代码
   # 将仓库地址替换为实际的Git仓库地址
   # 注意末尾的点(.)表示克隆到当前目录，而不是创建新目录
   git clone https://公司git仓库.com/jigtool.git .
   
   # 切换到生产分支
   # 将"production"替换为实际的生产分支名称
   git checkout production
   
   # 验证克隆成功
   # 查看目录内容，应该看到项目文件
   ls -la
   ```

3. **首次使用Git的配置**：
   - 如果你是首次使用Git，需要配置用户名和邮箱：
     ```bash
     # 配置Git用户名
     git config --global user.name "你的姓名"
     
     # 配置Git邮箱
     git config --global user.email "你的邮箱"
     ```

4. **访问私有Git仓库**：
   - 如果你需要访问私有仓库，可能需要输入用户名和密码
   - 或者配置SSH密钥（推荐，更安全）

##### **方式3：从本地开发目录复制（适合开发测试）**

如果你已经在本地开发JigTool项目，可以直接从开发目录复制：

1. **执行以下命令**：
   ```bash
   # 假设你的开发目录在~/Documents/JigTool
   # 将开发目录替换为实际的开发目录路径
   cp -R ~/Documents/JigTool/* ~/JigTool-Production/
   
   # 验证复制成功
   cd ~/JigTool-Production
   ls -la
   ```

2. **注意事项**：
   - 确保复制的是完整的项目目录
   - 避免复制开发过程中的临时文件或日志
   - 建议在复制前清理开发目录（如删除`.git`、`__pycache__`等）

##### **验证项目文件完整性**

无论使用哪种方式获取项目文件，都需要验证文件的完整性：

1. **检查关键文件是否存在**：
   ```bash
   # 进入项目目录
   cd ~/JigTool-Production
   
   # 检查关键文件是否存在
   echo "检查关键项目文件："
   [ -f Dockerfile ] && echo "✅ Dockerfile 存在" || echo "❌ Dockerfile 不存在"
   [ -f docker-compose.yml ] && echo "✅ docker-compose.yml 存在" || echo "❌ docker-compose.yml 不存在"
   [ -f requirements.txt ] && echo "✅ requirements.txt 存在" || echo "❌ requirements.txt 不存在"
   [ -f manage.py ] && echo "✅ manage.py 存在" || echo "❌ manage.py 不存在"
   ```

2. **预期输出**：
   - 所有关键文件都应该显示"✅ 存在"
   - 如果有文件显示"❌ 不存在"，说明项目文件不完整，需要重新获取

3. **常见问题及解决方法**：
   - **问题**：Git克隆失败，提示"fatal: repository not found"
     **解决**：检查Git仓库地址是否正确，确保你有访问权限
   
   - **问题**：复制文件时出现"Permission denied"错误
     **解决**：尝试使用`sudo cp`命令，或者检查源文件和目标目录的权限
   
   - **问题**：关键文件缺失
     **解决**：联系项目管理员，重新获取完整的项目文件

##### **项目文件说明**

获取到的项目文件应该包含以下关键文件：

| 文件名称 | 用途 |
|----------|------|
| `Dockerfile` | 定义Docker镜像的构建过程 |
| `docker-compose.yml` | 定义多个Docker服务的编排和关系 |
| `requirements.txt` | 列出所有Python依赖包 |
| `manage.py` | Django项目的入口文件，用于执行各种管理命令 |
| `settings.py` | Django项目的主要配置文件 |
| `urls.py` | Django项目的URL路由配置 |
| `apps/` | 存放Django应用的目录 |
| `static/` | 存放静态文件（CSS、JavaScript、图片等） |
| `templates/` | 存放HTML模板文件 |

现在，你已经成功获取了项目文件，接下来我们将创建环境配置文件，这是部署过程中的另一个关键步骤。

#### **步骤5：创建环境配置文件**

环境配置文件（`.env`）包含了项目运行所需的所有配置参数，如数据库连接信息、密钥、文件路径等。这些配置直接影响项目的运行效果和安全性，务必仔细配置。

##### **为什么需要环境配置文件？**

- **集中管理**：将所有配置集中存放在一个文件中，便于管理和维护
- **环境隔离**：不同环境（开发、测试、生产）可以使用不同的配置文件
- **安全性**：避免将敏感信息（如密码、密钥）硬编码到代码中
- **灵活性**：可以根据实际情况调整配置，而不需要修改代码
- **Docker兼容**：Docker容器可以直接读取环境配置文件

##### **详细创建步骤**

1. **确保你在项目主目录**：
   - 执行以下命令，确保你在`~/JigTool-Production`目录中：
     ```bash
     cd ~/JigTool-Production
     pwd  # 应该输出：/Users/你的用户名/JigTool-Production
     ```

2. **执行以下命令创建环境配置文件**：
   ```bash
   # 创建.env文件，使用cat命令和Here Document语法
   # 这个命令会生成一个完整的环境配置文件，包含所有必要的配置项
   cat > .env << 'EOF'
   # ==========================================================
   # 📄 JigTool环境变量配置文件
   # 🔒 注意：包含敏感信息，请勿泄露给他人
   # 📝 请根据实际情况修改以下配置
   # ==========================================================
   
   # -------------------- 🔑 Django基础配置 --------------------
   # Django密钥，用于加密会话、密码重置等，生产环境务必修改
   # 这个命令会自动生成一个随机的密钥
   SECRET_KEY=django-insecure-$(openssl rand -hex 50)
   
   # 调试模式，开发环境可设为True，生产环境务必设为False
   # ⚠️ 生产环境必须设为False，否则会暴露敏感信息
   DEBUG=True
   
   # 允许访问的主机列表，多个主机用逗号分隔
   # 生产环境建议只添加实际的域名或IP
   # 局域网部署请添加你的服务器IP，例如：ALLOWED_HOSTS=localhost,127.0.0.1,0.0.0.0,10.10.3.76
   ALLOWED_HOSTS=localhost,127.0.0.1,0.0.0.0,192.168.15.255,10.10.15.255,10.10.3.76,192.168.15.60
   
   # -------------------- 🗄️ 数据库配置 --------------------
   # 数据库名称，必须与docker-compose.yml中的POSTGRES_DB保持一致
   DB_NAME=jigtool
   
   # 数据库用户名，必须与docker-compose.yml中的POSTGRES_USER保持一致
   DB_USER=jiguser
   
   # 数据库密码，必须与docker-compose.yml中的POSTGRES_PASSWORD保持一致
   # ⚠️ 生产环境请使用强密码，例如：DB_PASSWORD=MyStrongPassword123!
   DB_PASSWORD=jigpassword
   
   # 数据库主机名，必须与docker-compose.yml中的服务名保持一致
   # 这里使用docker-compose.yml中定义的数据库服务名"db"
   DB_HOST=db
   
   # 数据库端口，PostgreSQL默认端口为5432
   # 除非特殊情况，否则不要修改
   DB_PORT=5432
   
   # -------------------- 📦 Redis配置 --------------------
   # Redis连接URL，用于缓存和消息队列
   # 必须与docker-compose.yml中的服务名保持一致
   REDIS_URL=redis://redis:6379/0
   
   # -------------------- 🚀 Celery配置 --------------------
   # Celery消息队列URL，用于异步任务处理
   CELERY_BROKER_URL=redis://redis:6379/0
   
   # Celery结果后端URL，用于存储异步任务结果
   CELERY_RESULT_BACKEND=redis://redis:6379/0
   
   # -------------------- 📁 文件路径配置 --------------------
   # 媒体文件根目录，用于存储用户上传的文件
   MEDIA_ROOT=/app/media
   
   # 静态文件根目录，用于存储收集的静态文件
   STATIC_ROOT=/app/staticfiles
   
   # -------------------- 🖼️ 图片库配置 --------------------
   # 图片库路径，与docker-compose.yml中的挂载路径保持一致
   # 这个路径将被挂载到Docker容器中
   IMAGE_LIBRARY_PATH=/app/media/image_library
   
   # 标签文件夹路径，与docker-compose.yml中的挂载路径保持一致
   TAGS_FOLDER_PATH=/app/media/tags
   
   # JSON文件路径，与docker-compose.yml中的挂载路径保持一致
   JSON_FILES_PATH=/app/media/json_files
   EOF
   ```

3. **保护环境配置文件**：
   - 环境配置文件包含敏感信息，需要设置为只有文件所有者可读写：
     ```bash
     # 设置文件权限为600，表示只有文件所有者可读写
     # 这样可以防止其他用户查看敏感信息
     chmod 600 .env
     ```

4. **验证环境配置文件创建成功**：
   ```bash
   # 验证文件存在
   ls -la .env  # 应该看到-rw-------权限的.env文件
   
   # 查看文件内容（可选，确认配置是否正确）
   cat .env
   
   # 检查文件权限是否正确
   # 应该输出：-rw------- 1 你的用户名  staff  文件大小  日期  .env
   ls -l .env
   ```

##### **环境配置项详细说明**

为了帮助你更好地理解每个配置项的作用，我们提供了详细的说明：

| 配置项 | 用途 | 注意事项 |
|--------|------|----------|
| `SECRET_KEY` | Django的安全密钥，用于加密会话、密码重置等 | 生产环境务必使用复杂的随机字符串，定期更换 |
| `DEBUG` | 调试模式开关 | 生产环境必须设为False，否则会暴露敏感信息 |
| `ALLOWED_HOSTS` | 允许访问的主机列表 | 生产环境建议只添加实际的域名或IP |
| `DB_NAME` | 数据库名称 | 必须与docker-compose.yml中的POSTGRES_DB保持一致 |
| `DB_USER` | 数据库用户名 | 必须与docker-compose.yml中的POSTGRES_USER保持一致 |
| `DB_PASSWORD` | 数据库密码 | 生产环境请使用强密码，必须与docker-compose.yml中的POSTGRES_PASSWORD保持一致 |
| `DB_HOST` | 数据库主机名 | 必须与docker-compose.yml中的服务名保持一致 |
| `DB_PORT` | 数据库端口 | PostgreSQL默认端口为5432，除非特殊情况，否则不要修改 |
| `REDIS_URL` | Redis连接URL | 用于缓存和消息队列，必须与docker-compose.yml中的服务名保持一致 |
| `CELERY_BROKER_URL` | Celery消息队列URL | 用于异步任务处理 |
| `CELERY_RESULT_BACKEND` | Celery结果后端URL | 用于存储异步任务结果 |
| `MEDIA_ROOT` | 媒体文件根目录 | 用于存储用户上传的文件 |
| `STATIC_ROOT` | 静态文件根目录 | 用于存储收集的静态文件 |
| `IMAGE_LIBRARY_PATH` | 图片库路径 | 与docker-compose.yml中的挂载路径保持一致 |
| `TAGS_FOLDER_PATH` | 标签文件夹路径 | 与docker-compose.yml中的挂载路径保持一致 |
| `JSON_FILES_PATH` | JSON文件路径 | 与docker-compose.yml中的挂载路径保持一致 |

##### **安全建议**

- **不要泄露.env文件**：环境配置文件包含敏感信息，请勿将其上传到Git仓库或分享给他人
- **使用强密码**：为数据库、Redis等服务设置强密码
- **定期更换密钥**：定期更新`SECRET_KEY`，增强系统安全性
- **生产环境关闭调试模式**：将`DEBUG`设置为False，避免暴露敏感信息
- **限制允许的主机**：生产环境中，`ALLOWED_HOSTS`只添加实际的域名或IP

##### **常见问题及解决方法**

- **问题**：执行`openssl rand -hex 50`时出现"command not found"错误
  **解决**：`openssl`是macOS自带的工具，可能是路径问题，可以尝试使用完整路径`/usr/bin/openssl rand -hex 50`
  
- **问题**：创建的.env文件权限不是600
  **解决**：重新执行`chmod 600 .env`命令，确保权限设置正确
  
- **问题**：.env文件中的配置与docker-compose.yml不一致
  **解决**：仔细检查配置文件，确保数据库名称、用户名、密码等配置与docker-compose.yml保持一致

##### **环境配置文件的最佳实践**

1. **版本控制**：不要将.env文件添加到Git仓库，可以创建一个.env.example文件作为模板
2. **环境隔离**：不同环境（开发、测试、生产）使用不同的.env文件
3. **定期备份**：定期备份.env文件，避免配置丢失
4. **权限控制**：始终将.env文件的权限设置为600，确保只有文件所有者可读写
5. **敏感信息加密**：对于特别敏感的信息，可以考虑使用加密工具

现在，你已经成功创建了环境配置文件，接下来我们将创建Docker Compose配置文件，这是Docker部署的核心配置文件。

#### **步骤6：创建Docker Compose配置**

Docker Compose配置文件是Docker部署的核心，它定义了多个Docker服务的编排和关系，包括数据库、Redis、Web应用、Celery等。这个文件告诉Docker如何构建、配置和运行所有服务。

##### **为什么需要Docker Compose配置文件？**

- **简化部署**：使用一个配置文件定义所有服务，实现一键部署
- **服务编排**：管理多个服务之间的依赖关系和启动顺序
- **网络配置**：配置服务之间的网络通信
- **资源管理**：配置每个服务的资源限制和挂载卷
- **环境隔离**：为每个服务配置独立的环境变量

##### **详细创建步骤**

1. **确保你在项目主目录**：
   ```bash
   cd ~/JigTool-Production
   pwd  # 应该输出：/Users/你的用户名/JigTool-Production
   ```

2. **创建docker-compose.yml文件**：
   ```yaml
   # docker-compose.yml
   # JigTool项目的Docker Compose配置文件
   # 定义了所有服务的配置和关系
   
   # Docker Compose版本，使用3.8版本（兼容大多数Docker版本）
   version: '3.8'
   
   # 定义所有服务
   services:
     # -------------------- 🗄️ PostgreSQL数据库服务 --------------------
     db:
       # 使用PostgreSQL 15的Alpine镜像（轻量级）
       image: postgres:15-alpine
       
       # 挂载卷，用于持久化数据库数据
       # postgres_data是一个命名卷，数据会保存在Docker管理的位置
       volumes:
         - postgres_data:/var/lib/postgresql/data
       
       # 数据库环境变量
       # 这些变量会在容器启动时用于初始化数据库
       environment:
         - POSTGRES_DB=jigtool  # 数据库名称，必须与.env文件中的DB_NAME保持一致
         - POSTGRES_USER=jiguser  # 数据库用户名，必须与.env文件中的DB_USER保持一致
         - POSTGRES_PASSWORD=jigpassword  # 数据库密码，必须与.env文件中的DB_PASSWORD保持一致
       
       # 端口映射，将容器内的5432端口映射到宿主机的5432端口
       # 这样可以通过宿主机的5432端口访问数据库
       ports:
         - "5432:5432"
       
       # 健康检查，确保数据库服务正常运行
       healthcheck:
         test: ["CMD-SHELL", "pg_isready -U jiguser -d jigtool"]  # 检查数据库是否就绪
         interval: 10s  # 每10秒检查一次
         timeout: 5s  # 检查超时时间为5秒
         retries: 5  # 最多重试5次
       
       # 网络配置，将服务加入jig_network网络
       networks:
         - jig_network
   
     # -------------------- 📦 Redis缓存服务 --------------------
     redis:
       # 使用Redis 7的Alpine镜像（轻量级）
       image: redis:7-alpine
       
       # 端口映射，将容器内的6379端口映射到宿主机的6379端口
       ports:
         - "6379:6379"
       
       # 挂载卷，用于持久化Redis数据
       volumes:
         - redis_data:/data
       
       # 健康检查，确保Redis服务正常运行
       healthcheck:
         test: ["CMD", "redis-cli", "ping"]  # 发送PING命令检查Redis是否就绪
         interval: 10s
         timeout: 5s
         retries: 5
       
       # 网络配置
       networks:
         - jig_network
   
     # -------------------- 🌐 Django Web应用服务 --------------------
     web:
       # 构建镜像，使用当前目录下的Dockerfile
       build: .
       
       # 启动命令，运行Gunicorn服务器（支持SSL）
       command: gunicorn jigtool.wsgi:application --bind 0.0.0.0:8000 --workers 3 --certfile=/app/certs/server.crt --keyfile=/app/certs/server.key
       
       # 挂载卷，实现文件共享
       volumes:
         - .:/app  # 将当前目录挂载到容器内的/app目录
         - /Users/red/Documents/JigSol.Image/关卡图片库:/app/media/image_library  # 图片库挂载
         - /Users/red/Documents/JigSol.Image/关卡图片库/tags:/app/media/tags  # 标签文件夹挂载
         - /Users/red/Documents/json:/app/media/json_files  # JSON文件挂载
       
       # 端口映射，将容器内的8000端口映射到宿主机的8000端口
       # 这样可以通过宿主机的8000端口访问Django应用
       ports:
         - "8000:8000"
       
       # 引用环境配置文件
       env_file:
         - .env
       
       # 环境变量，覆盖或补充.env文件中的配置
       environment:
         - CELERY_BROKER_URL=redis://redis:6379/0
         - CELERY_RESULT_BACKEND=redis://redis:6379/0
       
       # 依赖关系，确保db和redis服务健康后再启动web服务
       depends_on:
         db:
           condition: service_healthy  # 只有当db服务健康时才启动
         redis:
           condition: service_healthy  # 只有当redis服务健康时才启动
       
       # 网络配置
       networks:
         - jig_network
   
     # -------------------- 🚀 Celery Worker服务 --------------------
     celery:
       # 构建镜像，使用与web服务相同的Dockerfile
       build: .
       
       # 启动命令，运行Celery worker
       command: celery -A jigtool worker -l info
       
       # 挂载卷，与web服务相同
       volumes:
         - .:/app
         - /Users/red/Documents/JigSol.Image/关卡图片库:/app/media/image_library
         - /Users/red/Documents/JigSol.Image/关卡图片库/tags:/app/media/tags
         - /Users/red/Documents/json:/app/media/json_files
       
       # 引用环境配置文件
       env_file:
         - .env
       
       # 环境变量
       environment:
         - CELERY_BROKER_URL=redis://redis:6379/0
         - CELERY_RESULT_BACKEND=redis://redis:6379/0
       
       # 依赖关系，确保redis和db服务启动后再启动celery服务
       depends_on:
         - redis
         - db
       
       # 网络配置
       networks:
         - jig_network
   
     # -------------------- ⏰ Celery Beat服务 --------------------
     celery-beat:
       # 构建镜像，使用与web服务相同的Dockerfile
       build: .
       
       # 启动命令，运行Celery beat（定时任务调度器）
       command: celery -A jigtool beat -l info
       
       # 挂载卷，与web服务相同
       volumes:
         - .:/app
         - /Users/red/Documents/JigSol.Image/关卡图片库:/app/media/image_library
         - /Users/red/Documents/JigSol.Image/关卡图片库/tags:/app/media/tags
         - /Users/red/Documents/json:/app/media/json_files
       
       # 引用环境配置文件
       env_file:
         - .env
       
       # 环境变量
       environment:
         - CELERY_BROKER_URL=redis://redis:6379/0
         - CELERY_RESULT_BACKEND=redis://redis:6379/0
       
       # 依赖关系，确保redis和db服务启动后再启动celery-beat服务
       depends_on:
         - redis
         - db
       
       # 网络配置
       networks:
         - jig_network
   
   # -------------------- 💾 定义挂载卷 --------------------
   volumes:
     postgres_data:  # 数据库数据卷
     redis_data:  # Redis数据卷
   
   # -------------------- 🌐 定义网络 --------------------
   networks:
     jig_network:  # 自定义网络，用于连接所有服务
       driver: bridge  # 使用bridge网络驱动
   ```

3. **修改挂载路径（重要）**：
   - 你需要将配置文件中的挂载路径修改为你Mac上的实际路径
   - 找到所有包含`/Users/red/`的路径，替换为你的实际路径
   - 例如：
     ```yaml
     # 将
     - /Users/red/Documents/JigSol.Image/关卡图片库:/app/media/image_library
     # 替换为
     - /Users/你的用户名/Documents/关卡图片库:/app/media/image_library
     ```
   - 确保你修改了以下所有挂载路径：
     - 图片库路径：`/app/media/image_library`
     - 标签文件夹路径：`/app/media/tags`
     - JSON文件路径：`/app/media/json_files`

4. **验证Docker Compose配置文件**：
   ```bash
   # 进入项目目录
   cd ~/JigTool-Production
   
   # 验证docker-compose.yml文件的语法是否正确
   docker compose config
   ```

5. **预期输出**：
   - 如果配置文件语法正确，会显示完整的配置信息
   - 如果配置文件语法错误，会显示错误信息
   - 请根据错误信息修改配置文件，直到验证通过

##### **Docker Compose配置文件详解**

为了帮助你更好地理解Docker Compose配置文件，我们提供了详细的说明：

| 配置项 | 用途 |
|--------|------|
| `version` | 指定Docker Compose文件的版本，不同版本支持不同的功能 |
| `services` | 定义所有需要运行的Docker服务 |
| `db` | PostgreSQL数据库服务配置 |
| `redis` | Redis缓存服务配置 |
| `web` | Django Web应用服务配置 |
| `celery` | Celery Worker服务配置，用于处理异步任务 |
| `celery-beat` | Celery Beat服务配置，用于调度定时任务 |
| `volumes` | 定义挂载卷，用于持久化数据 |
| `networks` | 定义网络，用于服务之间的通信 |

##### **关键配置项说明**

1. **`image`**：指定使用的Docker镜像，格式为`镜像名:标签`
2. **`build`**：指定Dockerfile的位置，用于构建自定义镜像
3. **`command`**：指定容器启动时执行的命令
4. **`volumes`**：配置挂载卷，格式为`宿主机路径:容器内路径`或`命名卷:容器内路径`
5. **`ports`**：配置端口映射，格式为`宿主机端口:容器内端口`
6. **`environment`**：配置环境变量
7. **`env_file`**：引用外部环境配置文件
8. **`depends_on`**：配置服务之间的依赖关系
9. **`healthcheck`**：配置服务的健康检查
10. **`networks`**：配置服务所属的网络

##### **常见问题及解决方法**

- **问题**：`docker compose config`显示语法错误
  **解决**：仔细检查配置文件的语法，确保所有冒号、缩进、引号等都正确
  
- **问题**：挂载路径不存在
  **解决**：确保你修改的挂载路径在你的Mac上实际存在
  
- **问题**：服务之间无法通信
  **解决**：确保所有服务都在同一个网络中，默认情况下都是`jig_network`
  
- **问题**：端口被占用
  **解决**：修改端口映射，使用未被占用的端口，例如将`8000:8000`改为`8001:8000`

##### **Docker Compose的最佳实践**

1. **使用命名卷**：对于需要持久化的数据，使用命名卷而不是主机挂载
2. **使用轻量级镜像**：例如使用Alpine镜像，减少镜像大小和启动时间
3. **配置健康检查**：为所有服务配置健康检查，确保服务正常运行
4. **使用环境变量**：将配置与代码分离，使用环境变量或.env文件
5. **配置依赖关系**：使用`depends_on`和健康检查，确保服务按正确顺序启动
6. **使用网络隔离**：为不同的服务组配置不同的网络，提高安全性

### **配置端口映射与访问方式**

#### **服务器部署配置**

如果是在服务器上部署，需要确保端口映射正确，并且防火墙允许访问：

1. **检查端口占用**：
   ```bash
   # 检查8000端口是否被占用
   sudo lsof -i :8000
   ```

2. **配置防火墙**：
   ```bash
   # Ubuntu/Debian系统
   sudo ufw allow 8000/tcp
   
   # CentOS/RHEL系统
   sudo firewall-cmd --permanent --add-port=8000/tcp
   sudo firewall-cmd --reload
   ```

3. **配置端口转发（可选，用于公网访问）**：
   - 如果需要通过公网访问，需要在云服务商控制台配置端口转发
   - 将公网IP的8000端口转发到服务器的8000端口

#### **访问服务的方式**

部署完成后，你可以通过以下方式访问服务：

1. **本地访问**：
   - `https://localhost:8000`

2. **局域网访问**：
   - 找到服务器的局域网IP地址（例如：10.10.3.76）
   - 使用 `https://10.10.3.76:8000` 访问

3. **公网访问（可选）**：
   - 使用服务器的公网IP地址或域名访问
   - 例如：`https://your-domain.com:8000` 或 `https://your-public-ip:8000`

现在，你已经成功创建了Docker Compose配置文件，接下来我们将创建Dockerfile，用于构建Django应用的Docker镜像。

#### **步骤7：创建Dockerfile**

Dockerfile是用于构建Docker镜像的脚本文件，它定义了从基础镜像开始，如何安装依赖、复制文件、配置环境，以及如何启动应用。

##### **为什么需要Dockerfile？**

- **自动化构建**：可以自动化构建Docker镜像，确保每次构建的一致性
- **可重复性**：相同的Dockerfile可以构建出相同的镜像，避免环境差异
- **版本控制**：Dockerfile可以纳入版本控制，便于跟踪和回滚
- **可扩展性**：可以根据需要修改Dockerfile，扩展镜像功能

##### **详细创建步骤**

1. **确保你在项目主目录**：
   ```bash
   cd ~/JigTool-Production
   pwd  # 应该输出：/Users/你的用户名/JigTool-Production
   ```

2. **创建Dockerfile文件**：
   ```dockerfile
   # Dockerfile
   # JigTool项目的Docker镜像构建文件
   
   # -------------------- 🐍 选择基础镜像 --------------------
   # 使用Python 3.11的Slim镜像（轻量级，适合生产环境）
   # Slim镜像比Full镜像小，只包含核心Python环境
   FROM python:3.11-slim
   
   # -------------------- 📁 设置工作目录 --------------------
   # 在容器内创建/app目录，并将其设置为工作目录
   # 后续所有命令都将在这个目录下执行
   WORKDIR /app
   
   # -------------------- 🛠️ 安装系统依赖 --------------------
   # 安装项目所需的系统依赖包
   # 这些依赖包括：
   # - postgresql-client：PostgreSQL客户端工具
   # - gcc, python3-dev, libpq-dev：编译Python依赖所需的开发工具
   RUN apt-get update && apt-get install -y --fix-missing \
       postgresql-client \
       gcc \
       python3-dev \
       libpq-dev \
       && rm -rf /var/lib/apt/lists/*  # 清理apt缓存，减少镜像大小
   
   # -------------------- 📦 安装Python依赖 --------------------
   # 先复制requirements.txt文件，这样可以利用Docker的层缓存
   # 如果requirements.txt没有变化，Docker会直接使用缓存的层，不需要重新安装依赖
   COPY requirements.txt /app/  # 复制requirements.txt到容器的/app目录
   
   # 使用pip安装Python依赖
   # --no-cache-dir：不使用缓存，减少镜像大小
   # -r requirements.txt：从requirements.txt文件中读取依赖列表
   RUN pip install --no-cache-dir -r requirements.txt && \
       pip install gunicorn  # 安装Gunicorn作为生产服务器
   
   # -------------------- 📁 复制项目文件 --------------------
   # 复制当前目录下的所有文件到容器的/app目录
   # 注意：.dockerignore文件中列出的文件不会被复制
   COPY . /app/
   
   # -------------------- 🌐 暴露端口 --------------------
   # 暴露容器内的8000端口
   # 这个端口是Django开发服务器监听的端口
   # 注意：这只是一个声明，实际的端口映射在docker-compose.yml中配置
   EXPOSE 8000
   
   # -------------------- 🚀 设置默认命令 --------------------
   # 容器启动时执行的默认命令
   # 这里使用Django的开发服务器启动应用
   # 生产环境建议使用更强大的服务器，如Gunicorn或uWSGI
   CMD ["python", "manage.py", "runserver", "0.0.0.0:8000"]
   ```

3. **验证Dockerfile**：
   ```bash
   # 进入项目目录
   cd ~/JigTool-Production
   
   # 检查Dockerfile是否存在
   ls -la Dockerfile  # 应该看到Dockerfile文件
   
   # 查看Dockerfile内容（可选）
   cat Dockerfile
   ```

4. **创建.dockerignore文件（可选但推荐）**：
   - .dockerignore文件用于指定哪些文件和目录不应该被复制到Docker镜像中
   - 这样可以减少镜像大小，避免敏感信息泄露
   ```bash
   # 创建.dockerignore文件
   cat > .dockerignore << 'EOF'
   # 忽略Git相关文件
   .git
   .gitignore
   
   # 忽略Python缓存文件
   __pycache__/
   *.pyc
   *.pyo
   *.pyd
   
   # 忽略虚拟环境
   venv/
   env/
   .venv/
   
   # 忽略IDE相关文件
   .vscode/
   .idea/
   *.swp
   *.swo
   *~
   
   # 忽略操作系统文件
   .DS_Store
   Thumbs.db
   
   # 忽略日志文件
   logs/
   *.log
   
   # 忽略备份文件
   backups/
   *.bak
   
   # 忽略环境配置文件（可选，根据实际情况决定）
   # .env
   
   # 忽略编译生成的文件
   build/
   dist/
   *.egg-info/
   
   # 忽略测试文件（可选，根据实际情况决定）
   tests/
   pytest.ini
   EOF
   ```

##### **Dockerfile指令详解**

为了帮助你更好地理解Dockerfile，我们提供了每个指令的详细说明：

| 指令 | 用途 |
|------|------|
| `FROM` | 指定基础镜像，所有后续指令都基于这个镜像 |
| `WORKDIR` | 设置工作目录，后续命令都在这个目录下执行 |
| `RUN` | 执行命令，用于安装依赖、配置环境等 |
| `COPY` | 复制文件或目录到容器中 |
| `EXPOSE` | 声明容器要暴露的端口，只是一个声明，不实际映射 |
| `CMD` | 设置容器启动时执行的默认命令，只能有一个CMD指令 |
| `ENTRYPOINT` | 设置容器的入口点，与CMD类似，但优先级更高 |
| `ENV` | 设置环境变量 |
| `ARG` | 定义构建时的参数 |
| `VOLUME` | 声明挂载点，用于持久化数据 |

##### **常见问题及解决方法**

- **问题**：构建镜像时出现"requirements.txt not found"错误
  **解决**：确保requirements.txt文件存在于项目根目录中
  
- **问题**：构建镜像时出现"permission denied"错误
  **解决**：检查文件权限，确保当前用户有足够的权限读取文件
  
- **问题**：镜像构建成功，但运行时出现"module not found"错误
  **解决**：确保requirements.txt文件中包含了所有必要的依赖
  
- **问题**：镜像大小过大
  **解决**：使用轻量级基础镜像（如Alpine），清理缓存，使用.dockerignore文件

##### **Dockerfile的最佳实践**

1. **使用轻量级基础镜像**：如`python:3.11-slim`或`python:3.11-alpine`
2. **利用Docker层缓存**：将不经常变化的指令（如安装依赖）放在前面
3. **清理缓存**：安装依赖后清理apt或pip缓存，减少镜像大小
4. **使用.dockerignore文件**：忽略不必要的文件和目录
5. **避免在Dockerfile中使用敏感信息**：敏感信息应通过环境变量传递
6. **使用多阶段构建**：将构建和运行环境分离，减少最终镜像大小
7. **为每个服务创建单独的Dockerfile**：如果有多个服务，建议为每个服务创建单独的Dockerfile

### **关于SSL证书**

项目中已经包含了自签名SSL证书，用于HTTPS访问：
- 证书文件：`/app/certs/server.crt`
- 密钥文件：`/app/certs/server.key`

**注意事项**：
- 自签名证书在浏览器中会显示安全警告，这是正常现象
- 生产环境建议使用正规CA颁发的SSL证书
- 证书包含在项目文件中，无需额外创建

现在，你已经成功创建了Dockerfile和可选的.dockerignore文件，接下来我们将创建辅助脚本，用于简化部署和管理过程。

#### **步骤8：创建辅助脚本**

辅助脚本可以自动化部署过程，减少手动操作的错误，提高工作效率。我们将创建一个启动脚本，用于一键部署JigTool项目。

##### **为什么需要辅助脚本？**

- **自动化部署**：一键完成构建镜像、启动服务、执行数据库迁移等操作
- **减少错误**：避免手动执行命令时的拼写错误或顺序错误
- **提高效率**：节省部署时间，提高工作效率
- **标准化流程**：确保每次部署都遵循相同的流程
- **便于维护**：可以根据需要修改脚本，适应不同的部署场景

##### **详细创建步骤**

1. **确保scripts目录存在**：
   ```bash
   # 进入项目目录
   cd ~/JigTool-Production
   
   # 创建scripts目录（如果不存在）
   mkdir -p scripts
   ```

2. **创建启动脚本**：
   ```bash
   # 创建scripts/start.sh文件
   cat > scripts/start.sh << 'EOF'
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
   echo "🌐 访问地址:"\n   echo "   - Django应用: https://localhost:8000"\n   echo "   - Admin后台: https://localhost:8000/admin"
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
   EOF
   ```

3. **给脚本添加执行权限**：
   ```bash
   # 给start.sh脚本添加执行权限
   chmod +x scripts/start.sh
   ```

4. **创建其他辅助脚本（可选）**：
   - **停止脚本**：
     ```bash
     cat > scripts/stop.sh << 'EOF'
     #!/bin/bash
     echo "⏹️ 停止JigTool生产环境..."
     docker-compose down
     echo "✅ 服务已停止"
     EOF
     chmod +x scripts/stop.sh
     ```
   
   - **重启脚本**：
     ```bash
     cat > scripts/restart.sh << 'EOF'
     #!/bin/bash
     echo "🔄 重启JigTool生产环境..."
     docker-compose restart
     echo "✅ 服务已重启"
     EOF
     chmod +x scripts/restart.sh
     ```
   
   - **查看日志脚本**：
     ```bash
     cat > scripts/logs.sh << 'EOF'
     #!/bin/bash
     echo "📋 查看JigTool日志..."
     docker-compose logs -f
     EOF
     chmod +x scripts/logs.sh
     ```

##### **脚本使用说明**

| 脚本名称 | 用途 | 使用方法 |
|----------|------|----------|
| `start.sh` | 启动服务 | `./scripts/start.sh` 或 `./scripts/start.sh --build` |
| `stop.sh` | 停止服务 | `./scripts/stop.sh` |
| `restart.sh` | 重启服务 | `./scripts/restart.sh` |
| `logs.sh` | 查看实时日志 | `./scripts/logs.sh` |

##### **常见问题及解决方法**

- **问题**：执行脚本时出现"permission denied"错误
  **解决**：确保脚本已经添加了执行权限，执行`chmod +x scripts/*.sh`
  
- **问题**：脚本执行到一半失败
  **解决**：查看错误信息，根据错误信息进行修复。常见错误包括Docker未启动、端口被占用、挂载路径不存在等
  
- **问题**：数据库迁移失败
  **解决**：检查数据库服务是否正常运行，查看数据库日志获取详细错误信息
  
- **问题**：创建超级用户失败
  **解决**：检查Django配置是否正确，查看web容器日志获取详细错误信息

##### **辅助脚本的最佳实践**

1. **脚本模块化**：将不同的功能拆分为多个脚本，便于维护和使用
2. **添加注释**：为脚本添加详细的注释，便于理解和修改
3. **错误处理**：添加适当的错误处理机制，提高脚本的健壮性
4. **日志输出**：添加详细的日志输出，便于跟踪脚本执行过程
5. **参数支持**：支持不同的参数，适应不同的使用场景
6. **权限管理**：确保脚本具有正确的执行权限

现在，你已经成功创建了辅助脚本，接下来我们将使用这些脚本来启动服务。

#### **步骤9：启动服务**

现在，我们已经准备好启动JigTool项目了。这是部署过程中的最后一个关键步骤，执行启动脚本后，项目将开始运行。

##### **为什么需要使用启动脚本？**

- **自动化流程**：启动脚本会自动完成所有必要的步骤，包括构建镜像、启动服务、执行数据库迁移等
- **减少错误**：避免手动执行命令时的顺序错误或遗漏
- **标准化操作**：确保每次启动都遵循相同的流程
- **便于维护**：可以根据需要修改脚本，适应不同的启动需求

##### **详细启动步骤**

1. **确保你在项目主目录**：
   ```bash
   cd ~/JigTool-Production
   pwd  # 应该输出：/Users/你的用户名/JigTool-Production
   ```

2. **给所有脚本添加执行权限**：
   ```bash
   # 给scripts目录下的所有脚本添加执行权限
   chmod +x scripts/*.sh
   ```

3. **启动服务（首次运行）**：
   ```bash
   # 首次运行需要使用--build参数，构建Docker镜像
   ./scripts/start.sh --build
   ```

4. **启动服务（后续运行）**：
   ```bash
   # 后续运行不需要重新构建镜像，可以直接启动
   ./scripts/start.sh
   ```

5. **直接使用docker-compose命令（可选）**：
   ```bash
   # 如果你不想使用脚本，也可以直接使用docker-compose命令
   # 构建镜像并启动服务
   docker-compose up -d --build
   ```

##### **启动过程说明**

启动脚本执行后，会依次完成以下操作：

1. **检查Docker是否运行**：如果Docker未运行，会自动打开Docker Desktop并等待启动
2. **构建Docker镜像**：如果使用了--build参数，会构建所有服务的Docker镜像
3. **启动所有服务**：使用docker-compose up -d启动所有服务
4. **执行数据库迁移**：确保数据库结构与代码一致
5. **收集静态文件**：将所有静态文件收集到一个目录中
6. **创建超级用户**：如果超级用户不存在，会自动创建
7. **显示部署结果**：显示服务状态、访问地址、默认账号等信息

##### **预期输出**

启动成功后，你会看到类似以下的输出：

```
🚀 启动JigTool生产环境...
🔨 构建Docker镜像...
⏳ 启动服务...
🗄️ 执行数据库迁移...
📁 收集静态文件...
👤 检查超级用户...
超级用户创建成功

✅ 部署完成！
📊 服务状态:
      Name                    Command               State           Ports
---------------------------------------------------------------------------
postgres-db         docker-entrypoint.sh postgres    Up      0.0.0.0:5432->5432/tcp
redis-cache         docker-entrypoint.sh redis ...   Up      0.0.0.0:6379->6379/tcp
jigtool-celery      celery -A jigtool worker -l info   Up      
jigtool-celery-beat celery -A jigtool beat -l info     Up      
jigtool-web         python manage.py runserver ...   Up      0.0.0.0:8000->8000/tcp

🌐 访问地址:
   - Django应用: http://localhost:8000
   - Admin后台: http://localhost:8000/admin

🔑 默认管理员账号:
   - 用户名: admin
   - 密码: admin123
   - 建议: 登录后立即修改密码

🔧 常用管理命令:
   - 查看日志: docker-compose logs
   - 查看实时日志: docker-compose logs -f
   - 停止服务: docker-compose down
   - 重启服务: docker-compose restart
   - 进入web容器: docker-compose exec web bash
   - 查看数据库状态: docker-compose exec db psql -U jiguser -d jigtool -c '\l'
```

##### **验证服务是否正常运行**

服务启动后，我们需要验证服务是否正常运行：

1. **检查服务状态**：
   ```bash
   # 查看所有服务的状态
   docker-compose ps
   # 所有服务的State应该是Up，表示正常运行
   ```

2. **访问Web应用**：
   - 打开浏览器，访问http://localhost:8000
   - 如果你能看到JigTool的登录页面或首页，表示Web服务正常运行

3. **访问Admin后台**：
   - 打开浏览器，访问http://localhost:8000/admin
   - 使用默认账号（admin/admin123）登录
   - 如果你能成功登录并看到Admin后台，表示Django管理功能正常

4. **检查数据库连接**：
   ```bash
   # 进入web容器，执行Django命令检查数据库连接
   docker-compose exec web python manage.py dbshell
   # 如果能成功进入数据库shell，表示数据库连接正常
   # 输入\q退出数据库shell
   ```

##### **常见问题及解决方法**

- **问题**：执行`./scripts/start.sh`时出现"permission denied"错误
  **解决**：确保脚本已经添加了执行权限，执行`chmod +x scripts/*.sh`
  
- **问题**：服务启动后，访问http://localhost:8000显示"无法访问此网站"
  **解决**：
    1. 检查服务状态：`docker-compose ps`，确保jigtool-web服务的State是Up
    2. 查看Web服务日志：`docker-compose logs web`，查找错误信息
    3. 检查端口是否被占用：`lsof -i :8000`，如果被占用，可以修改docker-compose.yml中的端口映射
  
- **问题**：启动脚本执行到"执行数据库迁移"时失败
  **解决**：
    1. 检查数据库服务状态：`docker-compose ps db`，确保数据库服务正常运行
    2. 查看数据库日志：`docker-compose logs db`，查找错误信息
    3. 检查数据库配置：确保.env文件和docker-compose.yml中的数据库配置一致
  
- **问题**：启动脚本执行到"构建Docker镜像"时失败
  **解决**：
    1. 检查网络连接：确保能访问Docker Hub
    2. 查看构建日志：`docker-compose build --no-cache`，查看详细的构建错误
    3. 检查Dockerfile：确保Dockerfile语法正确，依赖项完整

##### **服务启动的最佳实践**

1. **首次启动必须使用--build参数**：确保构建最新的Docker镜像
2. **后续启动可以不使用--build参数**：节省启动时间
3. **定期重启服务**：建议每周重启一次服务，清理内存和缓存
4. **重启前备份数据**：重要数据请在重启前备份
5. **监控服务状态**：定期检查服务状态，确保所有服务正常运行

现在，你已经成功启动了JigTool项目！接下来，我们将介绍如何验证和测试项目，确保所有功能都正常运行。

### **3.2 方案B：混合部署（简化版）**

#### **步骤1：安装必要软件**
```bash
# 安装Python和虚拟环境
brew install python@3.9
python3 -m pip install --upgrade pip
python3 -m pip install virtualenv

# 仅安装Redis的Docker
brew install redis
# 或使用Docker只运行Redis
docker run -d --name redis -p 6379:6379 redis:alpine

# 安装SQLite（macOS自带）
```

#### **步骤2：创建Python虚拟环境**
```bash
mkdir ~/JigTool-Light
cd ~/JigTool-Light

# 创建虚拟环境
python3 -m venv venv
source venv/bin/activate

# 安装Django依赖
pip install django==4.2
pip install djangorestframework
pip install pillow
pip install celery
pip install redis
```

#### **步骤3：配置简化settings**
```python
# settings_light.py
import os

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

SECRET_KEY = 'django-insecure-light-deployment-key'
DEBUG = True
ALLOWED_HOSTS = ['*']

# 使用SQLite数据库
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.sqlite3',
        'NAME': os.path.join(BASE_DIR, 'db.sqlite3'),
    }
}

# 使用本地文件存储
MEDIA_ROOT = os.path.join(BASE_DIR, 'media')
STATIC_ROOT = os.path.join(BASE_DIR, 'static')

# 简化的Redis配置（使用本地Redis）
CELERY_BROKER_URL = 'redis://localhost:6379/0'
CELERY_RESULT_BACKEND = 'redis://localhost:6379/0'
```

#### **步骤4：启动服务**
```bash
# 启动Redis
redis-server --daemonize yes

# 启动Django开发服务器
python manage.py runserver 0.0.0.0:8000

# 启动Celery
celery -A your_project worker -l INFO
```

### **3.3 方案C：简易开发部署**

```bash
# 一键启动脚本
#!/bin/bash
cd ~/Desktop/JigTool-Quick

# 创建虚拟环境
python3 -m venv venv
source venv/bin/activate

# 安装最小依赖
pip install django pillow

# 启动SQLite数据库和开发服务器
python manage.py migrate
python manage.py runserver

# 访问 http://localhost:8000
```

---

## 4️⃣ **第四章：配置优化**

### **4.1 Docker资源配置优化**
```json
// Docker Desktop Preferences -> Resources
{
  "cpus": 4,
  "memory": "8GB",
  "swap": "1GB",
  "diskImageSize": "60GB",
  "useVirtualizationFramework": true,
  "useRosetta": true,  // Apple Silicon需要
  "vmType": "virtiofs"
}
```

### **4.2 Django优化设置**
```python
# settings.py 优化建议

# 数据库连接池设置
DATABASES['default']['CONN_MAX_AGE'] = 600

# 静态文件设置
STATICFILES_STORAGE = 'django.contrib.staticfiles.storage.ManifestStaticFilesStorage'

# 模板缓存
TEMPLATES[0]['OPTIONS']['loaders'] = [
    ('django.template.loaders.cached.Loader', [
        'django.template.loaders.filesystem.Loader',
        'django.template.loaders.app_directories.Loader',
    ]),
]
```

---

## 5️⃣ **第五章：验证与测试**

### **5.1 部署验证清单**
```bash
#!/bin/bash
echo "=== 部署验证清单 ==="
echo ""

# 1. 服务状态检查
echo "1. 服务状态:"
docker-compose ps
echo ""

# 2. 端口检查
echo "2. 端口监听:"
netstat -an | grep -E '8000|5432|6379' | grep LISTEN
echo ""

# 3. 网络连通性
echo "3. 容器网络:"
docker network inspect jig_network --format='{{range .Containers}}{{.Name}}: {{.IPv4Address}}{{println}}{{end}}'
echo ""

# 4. 健康检查
echo "4. 健康检查:"
# 检查Web服务是否运行
echo "  - 检查Web服务..."
curl -f http://localhost:8000/ || echo "  ❌ Web服务异常"

# 检查数据库连接
echo "  - 检查数据库..."
docker-compose exec db pg_isready -U jiguser -d jigtool && echo "  ✅ 数据库健康" || echo "  ❌ 数据库异常"

# 检查Redis连接
echo "  - 检查Redis..."
docker-compose exec redis redis-cli ping | grep -q PONG && echo "  ✅ Redis健康" || echo "  ❌ Redis异常"
echo ""

# 5. 功能测试
echo "5. 功能测试:"
echo "  - 访问Admin后台: http://localhost:8000/admin"
echo "  - 访问API根路径: http://localhost:8000/api/"
echo "  - 检查静态文件: http://localhost:8000/static/"
echo ""

# 6. 日志检查
echo "6. 最近日志:"
docker-compose logs --tail=10 web
docker-compose logs --tail=10 celery
```

---

## 6️⃣ **第六章：维护与监控**

### **6.1 日常维护脚本**
```bash
# scripts/maintenance.sh
#!/bin/bash

case "$1" in
    backup)
        echo "🗄️  执行数据库备份..."
        BACKUP_DIR="backups/$(date +%Y%m%d_%H%M%S)"
        mkdir -p $BACKUP_DIR
        docker-compose exec -T db pg_dumpall -U jigtool_user > $BACKUP_DIR/full_backup.sql
        gzip $BACKUP_DIR/full_backup.sql
        echo "✅ 备份完成: $BACKUP_DIR/full_backup.sql.gz"
        ;;
    
    clean-logs)
        echo "🧹 清理旧日志..."
        find logs -name "*.log" -mtime +7 -delete
        docker system prune -f --volumes
        echo "✅ 日志清理完成"
        ;;
    
    update)
        echo "🔄 更新代码并重启..."
        git pull origin main
        docker-compose down
        docker-compose up -d --build
        echo "✅ 更新完成"
        ;;
    
    stats)
        echo "📊 系统统计:"
        echo "容器状态:"
        docker-compose ps
        echo ""
        echo "资源使用:"
        docker stats --no-stream
        echo ""
        echo "磁盘使用:"
        du -sh data/ media/ static/
        ;;
    
    *)
        echo "用法: $0 {backup|clean-logs|update|stats}"
        exit 1
        ;;
esac
```

### **6.2 监控面板设置**
```bash
# 安装监控工具
docker run -d \
  -p 9090:9090 \
  -v $(pwd)/monitoring/prometheus.yml:/etc/prometheus/prometheus.yml \
  --name prometheus \
  prom/prometheus

docker run -d \
  -p 3000:3000 \
  -e GF_SECURITY_ADMIN_PASSWORD=admin123 \
  --name grafana \
  grafana/grafana

# 创建Prometheus配置
mkdir -p monitoring
cat > monitoring/prometheus.yml << 'EOF'
global:
  scrape_interval: 15s

scrape_configs:
  - job_name: 'django'
    static_configs:
      - targets: ['host.docker.internal:8000']
    
  - job_name: 'postgres'
    static_configs:
      - targets: ['host.docker.internal:5432']
    
  - job_name: 'redis'
    static_configs:
      - targets: ['host.docker.internal:6379']
EOF
```

### **6.3 自动化任务**
```bash
# 设置定时任务
crontab -e

# 添加以下内容
# 每天凌晨2点备份
0 2 * * * cd ~/JigTool-Production && ./scripts/maintenance.sh backup

# 每周一凌晨3点清理日志
0 3 * * 1 cd ~/JigTool-Production && ./scripts/maintenance.sh clean-logs

# 每小时检查服务状态
0 * * * * cd ~/JigTool-Production && docker-compose ps | grep -q "Up" || ./scripts/start.sh
```

---

## 7️⃣ **第七章：故障排除**

### **7.1 常见问题解决**

#### **问题1：Docker Desktop启动失败**
```bash
# 解决方案：
# 1. 重启Docker Desktop
killall Docker
open -a Docker

# 2. 重置Docker Desktop
rm -rf ~/Library/Containers/com.docker.docker
rm -rf ~/.docker

# 3. 检查虚拟机
diskutil list
VBoxManage list vms
```

#### **问题2：端口被占用**
```bash
# 查看占用端口的进程
lsof -i :8000
lsof -i :5432
lsof -i :6379

# 停止占用进程
kill -9 <PID>

# 或修改docker-compose.yml中的端口映射
# ports:
#   - "8001:8000"  # 改为其他端口
```

#### **问题3：数据库连接失败**
```bash
# 检查数据库日志
docker-compose logs db

# 进入数据库容器
docker-compose exec db bash

# 手动创建数据库
psql -U postgres -c "CREATE DATABASE j