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
# - build-essential：编译Python依赖所需的开发工具集合
# - postgresql-client：PostgreSQL客户端工具
# - libpq-dev：PostgreSQL开发库
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    postgresql-client \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*  # 清理apt缓存，减少镜像大小

# -------------------- 📦 安装Python依赖 --------------------
# 先复制requirements.txt文件，这样可以利用Docker的层缓存
# 如果requirements.txt没有变化，Docker会直接使用缓存的层，不需要重新安装依赖
# 复制requirements.txt到容器的/app目录
COPY requirements.txt /app/

# 使用pip安装Python依赖和Gunicorn
# --no-cache-dir：不使用缓存，减少镜像大小
# -r requirements.txt：从requirements.txt文件中读取依赖列表
RUN pip install --no-cache-dir -r requirements.txt && \
    pip install gunicorn  # 安装Gunicorn作为生产服务器

# -------------------- 📁 复制项目文件 --------------------
# 复制当前目录下的所有文件到容器的/app目录
# 注意：.dockerignore文件中列出的文件不会被复制
COPY . /app/

# -------------------- 📁 创建媒体文件目录 --------------------
# 创建媒体文件相关的目录
RUN mkdir -p /app/media/tags /app/media/image_library /app/media/json_files

# -------------------- 📦 收集静态文件 --------------------
# 收集Django静态文件到STATIC_ROOT目录
RUN python manage.py collectstatic --noinput

# -------------------- 🌐 暴露端口 --------------------
# 暴露容器内的8000端口
# 这个端口是Gunicorn服务器监听的端口
# 注意：这只是一个声明，实际的端口映射在docker-compose.yml中配置
EXPOSE 8000

# -------------------- 🚀 设置默认命令 --------------------
# 容器启动时执行的默认命令
# 使用Gunicorn作为生产服务器，比Django开发服务器更稳定和高效
# --workers 3：使用3个工作进程，根据实际情况调整
CMD ["gunicorn", "jigtool.wsgi:application", "--bind", "0.0.0.0:8000", "--workers", "3"]