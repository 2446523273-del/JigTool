# Jig Tool Web - Django微服务架构

基于Django的图片处理工具平台，采用微服务+任务队列架构。

## 项目结构

```
JigTool-Production/
├── docker-compose.yml      # Docker编排配置
├── Dockerfile              # Django应用镜像
├── requirements.txt        # Python依赖
├── manage.py              # Django管理脚本
├── jigtool/               # Django主项目
│   ├── settings.py        # 项目配置
│   ├── urls.py           # URL路由
│   ├── celery.py         # Celery配置
│   └── wsgi.py           # WSGI配置
└── services/              # 微服务目录
    ├── ad_playable/       # 广告可播放性服务
    │   ├── models.py      # 数据模型
    │   ├── views.py       # API视图
    │   ├── serializers.py # 序列化器
    │   ├── tasks.py       # Celery任务
    │   └── urls.py        # 服务路由
    ├── image_review/      # 图片评审服务
    │   ├── models.py      # 数据模型
    │   ├── views.py       # API视图
    │   ├── serializers.py # 序列化器
    │   ├── tasks.py       # Celery任务
    │   └── urls.py        # 服务路由
    └── level/             # 关卡工具服务
        ├── models.py      # 数据模型
        ├── views.py       # API视图
        ├── serializers.py # 序列化器
        ├── tasks.py       # Celery任务
        └── urls.py        # 服务路由
```

## 功能模块

### 已实现
- ✅ 图片评审服务 (image_review)
  - 图片上传和评审任务创建
  - 异步任务处理（Celery）
  - 评审规则管理
  - 任务状态查询
- ✅ 关卡工具服务 (level)
  - 关卡任务创建和处理
  - 异步任务处理（Celery）
  - 关卡规则管理
  - 任务状态查询
- ✅ 广告可播放性服务 (ad_playable)
  - 广告可播放性检查
  - 异步任务处理（Celery）
  - 任务状态查询

### 计划中
- ⏳ 图片编辑服务 (image_edit)
- ⏳ 图片入库服务 (image_storage)
- ⏳ 图片查重服务 (image_dedupe)

## 技术栈

- **后端框架**: Django 4.2.7
- **API框架**: Django REST Framework 3.14.0
- **认证系统**: JWT (djangorestframework-simplejwt)
- **任务队列**: Celery 5.3.4 + Redis 4.6.0
- **数据库**: PostgreSQL 15
- **容器化**: Docker + Docker Compose
- **图像处理**: Pillow 10.1.0
- **静态文件**: WhiteNoise 6.5.0
- **WSGI服务器**: Gunicorn 21.2.0

## 快速开始

### 前置要求

- Docker Desktop (或 Docker + Docker Compose)
- Git

### 安装步骤

1. **克隆项目**（如果从仓库）
   ```bash
   git clone <repository-url>
   cd JigTool-Production
   ```

2. **创建环境变量文件**
   ```bash
   cp .env.example .env
   ```
   编辑 `.env` 文件，根据需要修改配置。

3. **启动服务**
   ```bash
   docker-compose up -d
   ```

4. **初始化数据库**
   ```bash
   docker-compose exec web python manage.py migrate
   docker-compose exec web python manage.py createsuperuser
   ```

5. **访问服务**
   - Django Admin: http://localhost:8000/admin
   - 用户登录: http://localhost:8000/login
   - 仪表盘: http://localhost:8000/dashboard
   - 关卡编辑器: http://localhost:8000/level-editor
   - 拼图编辑器: http://localhost:8000/puzzle-editor
   - 图片评审系统: http://localhost:8000/image-review
   - API端点:
     - 用户认证: http://localhost:8000/api/
     - 图片评审: http://localhost:8000/api/image-review/
     - 广告可播放性: http://localhost:8000/api/ad-playable/
     - 关卡工具: http://localhost:8000/api/level/

## 开发指南

### 本地开发

1. **进入Django容器**
   ```bash
   docker-compose exec web bash
   ```

2. **创建新的微服务**
   ```bash
   python manage.py startapp <service_name> services/
   ```

3. **运行迁移**
   ```bash
   python manage.py makemigrations
   python manage.py migrate
   ```

4. **查看Celery日志**
   ```bash
   docker-compose logs -f celery
   ```

### API使用示例

#### 创建图片评审任务

```bash
curl -X POST http://localhost:8000/api/image-review/tasks/ \
  -H "Content-Type: multipart/form-data" \
  -F "image=@/path/to/image.jpg" \
  -F "metadata={\"source\":\"upload\"}"
```

#### 查询图片评审任务状态

```bash
curl http://localhost:8000/api/image-review/tasks/{task_id}/
```

#### 获取待处理图片评审任务

```bash
curl http://localhost:8000/api/image-review/tasks/pending/
```

#### 创建广告可播放性检查任务

```bash
curl -X POST http://localhost:8000/api/ad-playable/tasks/ \
  -H "Content-Type: multipart/form-data" \
  -F "file=@/path/to/ad_file.mp4"
```

#### 创建关卡任务

```bash
curl -X POST http://localhost:8000/api/level/tasks/ \
  -H "Content-Type: application/json" \
  -d '{"level_data": {"width": 100, "height": 100, "elements": []}}'
```

## Docker服务说明

- **db**: PostgreSQL 15数据库服务
  - 端口映射: 5432:5432
  - 数据持久化: postgres_data卷
  - 健康检查: 定期检查数据库连接
- **redis**: Redis 7缓存服务
  - 端口映射: 6379:6379
  - 数据持久化: redis_data卷
  - 健康检查: 定期发送PING命令
- **web**: Django Web应用服务
  - 构建: 使用当前目录的Dockerfile
  - 命令: Gunicorn服务器（SSL启用）
  - 端口映射: 0.0.0.0:8000:8000
  - 依赖: db和redis服务健康后启动
- **celery**: Celery Worker服务
  - 负责处理异步任务
  - 依赖: redis和db服务
- **celery-beat**: Celery定时任务调度器
  - 负责调度定时任务
  - 依赖: redis和db服务

## 环境变量

主要环境变量（在 `.env` 文件中配置）：

### 核心配置
- `SECRET_KEY`: Django密钥
- `DEBUG`: 调试模式（True/False）
- `ALLOWED_HOSTS`: 允许访问的主机列表

### 数据库配置
- `DB_NAME`: 数据库名称
- `DB_USER`: 数据库用户名
- `DB_PASSWORD`: 数据库密码
- `DB_HOST`: 数据库主机（Docker服务名: db）
- `DB_PORT`: 数据库端口（默认: 5432）

### Redis配置
- `REDIS_URL`: Redis连接URL

### Celery配置
- `CELERY_BROKER_URL`: Celery消息代理URL
- `CELERY_RESULT_BACKEND`: Celery结果后端URL

### 文件路径配置
- `MEDIA_ROOT`: 媒体文件根目录
- `STATIC_ROOT`: 静态文件根目录
- `IMAGE_LIBRARY_PATH`: 图片库路径
- `TAGS_FOLDER_PATH`: 标签文件夹路径
- `JSON_FILES_PATH`: JSON文件路径

## 常见问题

### 数据库连接失败
确保PostgreSQL容器已启动并健康：
```bash
docker-compose ps
docker-compose logs db
```

### Celery任务不执行
检查Redis连接和Celery worker状态：
```bash
docker-compose logs celery
docker-compose exec redis redis-cli ping
```

### Web服务无法访问
检查SSL证书配置和端口映射：
```bash
docker-compose logs web
```

### 媒体文件无法访问
确保挂载卷配置正确，检查文件权限：
```bash
docker-compose exec web ls -la /app/media
```

## 开发流程

1. **代码提交**
   - 遵循Git Flow工作流
   - 提交前运行测试和lint检查

2. **测试**
   ```bash
   python manage.py test
   ```

3. **部署**
   ```bash
docker-compose build
docker-compose up -d
   ```

## 许可证

MIT License

## 贡献

### 贡献指南
1. Fork项目仓库
2. 创建特性分支 (`git checkout -b feature/AmazingFeature`)
3. 提交更改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 开启Pull Request

### 开发规范
- 代码风格: 遵循PEP 8
- 提交信息: 清晰描述更改内容
- 测试: 为新功能添加单元测试
- 文档: 更新相关文档

## 版本控制

使用SemVer进行版本管理。查看[tags](https://github.com/your-username/jigtool-web/tags)获取可用版本。

## 联系方式

- 项目维护者: [Your Name]
- 项目链接: [https://github.com/your-username/jigtool-web](https://github.com/your-username/jigtool-web)

