# Jig.tool.web 开发文档

## 1. 项目概述

Jig.tool.web 是一个基于 Django 框架开发的关卡编辑器和管理平台，主要用于创建、编辑和管理拼图关卡数据。该平台支持多人协作、云端存储和版本管理等功能。

## 2. 技术栈

### 2.1 后端技术
- **Django 4.2.7** - Web 框架
- **PostgreSQL** - 关系型数据库
- **Redis 5.0.1** - 缓存和消息队列
- **Celery 5.3.4** - 异步任务队列
- **Django REST Framework 3.14.0** - REST API 开发
- **JWT** - 身份认证
- **python-dotenv** - 环境变量管理
- **django-cors-headers** - CORS 支持
- **django-extensions** - Django 扩展工具

### 2.2 前端技术
- **HTML5/CSS3** - 页面结构和样式
- **JavaScript (ES6+)** - 前端交互逻辑
- **Bootstrap 5** - UI 框架
- **Font Awesome 6** - 图标库

### 2.3 部署技术
- **Docker** - 容器化部署
- **Docker Compose** - 多容器管理
- **Nginx** - Web 服务器（可选）
- **SSL 证书管理** - 支持 HTTPS

### 2.4 开发工具
- **Black** - Python 代码格式化
- **Flake8** - Python 代码检查
- **Django Extensions** - 开发辅助工具

## 3. 项目结构

```
Jig.tool.web/
├── jigtool/              # Django 项目配置
├── services/             # 业务服务模块
│   ├── level/            # 关卡编辑器服务
│   ├── image_review/     # 图片评审服务
│   └── ad_playable/      # 广告可玩服务
├── users/                # 用户管理服务（独立模块）
├── static/               # 静态资源
├── staticfiles/          # 收集的静态资源（用于生产环境）
├── templates/            # HTML 模板
├── media/                # 媒体文件存储
├── docs/                 # 文档目录
├── backups/              # 备份文件目录
├── certs/                # SSL 证书目录
├── scripts/              # 脚本文件目录
├── monitoring/           # 监控配置目录
├── logs/                 # 日志文件目录
├── Dockerfile            # Docker 构建文件
├── docker-compose.yml    # Docker Compose 配置
├── manage.py             # Django 管理脚本
├── requirements.txt      # Python 依赖
├── start.sh              # 启动脚本
├── set_up_nginx.sh       # Nginx 配置脚本
├── brew_install.sh       # 依赖安装脚本
└── .env                  # 环境变量配置
```

## 4. 核心功能模块

### 4.1 关卡编辑器 (level)

#### 功能描述
- JSON 关卡文件管理
- 图片库管理和筛选
- 标签管理和分类
- 关卡数据编辑和预览
- 本地保存和云端同步

#### 关键文件
- `services/level/views.py` - 核心业务逻辑
- `services/level/models.py` - 数据模型
- `services/level/serializers.py` - 数据序列化
- `templates/level-editor.html` - 前端页面
- `static/level-editor.js` - 前端交互逻辑

### 4.2 图片评审 (image_review)

#### 功能描述
- 图片自动评审规则
- 评审结果管理
- 图片标签管理

#### 关键文件
- `services/image_review/views.py`
- `services/image_review/models.py`
- `services/image_review/serializers.py`

### 4.3 用户管理 (users)

#### 功能描述
- 用户注册和登录
- 角色权限管理
- 个人信息管理

#### 关键文件
- `users/views.py`
- `users/models.py`
- `users/serializers.py`
- `users/urls.py`

## 5. 开发环境搭建

### 5.1 本地开发环境

#### 5.1.1 安装依赖
```bash
pip install -r requirements.txt
```

#### 5.1.2 配置环境变量
复制 `.env.example` 为 `.env` 并配置相关参数：
```bash
cp .env.example .env
```

#### 5.1.3 数据库迁移
```bash
python manage.py makemigrations
python manage.py migrate
```

#### 5.1.4 启动开发服务器
```bash
python manage.py runserver
```

#### 5.1.5 启动 Celery
```bash
celery -A jigtool worker -l info
celery -A jigtool beat -l info
```

### 5.2 Docker 开发环境

#### 5.2.1 构建并启动容器
```bash
docker-compose up -d --build
```

#### 5.2.2 进入容器
```bash
docker-compose exec web bash
```

#### 5.2.3 查看日志
```bash
docker-compose logs -f
```

## 6. API 接口

### 6.1 身份认证

- **登录** - `POST /api/auth/login/`
- **登出** - `POST /api/auth/logout/`
- **获取当前用户信息** - `GET /api/auth/me/`

### 6.2 用户管理

- **获取用户列表** - `GET /api/users/`
- **获取用户详情** - `GET /api/users/{id}/`
- **创建用户** - `POST /api/users/`
- **更新用户** - `PUT /api/users/{id}/`
- **删除用户** - `DELETE /api/users/{id}/`

### 6.3 工具权限管理

- **获取工具权限列表** - `GET /api/tool-permissions/`
- **获取工具权限详情** - `GET /api/tool-permissions/{id}/`
- **创建工具权限** - `POST /api/tool-permissions/`
- **更新工具权限** - `PUT /api/tool-permissions/{id}/`
- **删除工具权限** - `DELETE /api/tool-permissions/{id}/`

### 6.4 关卡管理

- **获取关卡任务列表** - `GET /api/level/tasks/`
- **获取关卡任务详情** - `GET /api/level/tasks/{id}/`
- **创建关卡任务** - `POST /api/level/tasks/`
- **更新关卡任务** - `PUT /api/level/tasks/{id}/`
- **删除关卡任务** - `DELETE /api/level/tasks/{id}/`
- **获取关卡规则列表** - `GET /api/level/rules/`
- **获取关卡规则详情** - `GET /api/level/rules/{id}/`
- **创建关卡规则** - `POST /api/level/rules/`
- **更新关卡规则** - `PUT /api/level/rules/{id}/`
- **删除关卡规则** - `DELETE /api/level/rules/{id}/`
- **获取通知列表** - `GET /api/level/notifications/`
- **获取通知详情** - `GET /api/level/notifications/{id}/`
- **创建通知** - `POST /api/level/notifications/`
- **更新通知** - `PUT /api/level/notifications/{id}/`
- **删除通知** - `DELETE /api/level/notifications/{id}/`
- **获取目录图片列表** - `GET /api/level/directory-images/`
- **获取图片库** - `GET /api/level/get-image-library/`
- **获取图片文件** - `GET /api/level/image-file/`
- **获取标签** - `GET /api/level/get-tags-from-folder/`
- **获取 JSON 文件列表** - `GET /api/level/get-json-files/`
- **获取 JSON 文件内容** - `GET /api/level/get-json-file-content/`
- **根据标签获取图片** - `GET /api/level/images-by-tags/`
- **保存关卡草稿** - `POST /api/level/save-draft/`
- **提交关卡审核** - `POST /api/level/submit-for-review/`
- **更新图片标签** - `POST /api/level/update-image-tags/`
- **上传 JSON 文件** - `POST /api/level/upload-json-file/`
- **获取用户提交记录** - `GET /api/level/user-submissions/`

### 6.5 图片评审

- **获取评审任务列表** - `GET /api/image-review/tasks/`
- **获取评审任务详情** - `GET /api/image-review/tasks/{id}/`
- **创建评审任务** - `POST /api/image-review/tasks/`
- **更新评审任务** - `PUT /api/image-review/tasks/{id}/`
- **删除评审任务** - `DELETE /api/image-review/tasks/{id}/`
- **获取评审规则列表** - `GET /api/image-review/rules/`
- **获取评审规则详情** - `GET /api/image-review/rules/{id}/`
- **创建评审规则** - `POST /api/image-review/rules/`
- **更新评审规则** - `PUT /api/image-review/rules/{id}/`
- **删除评审规则** - `DELETE /api/image-review/rules/{id}/`
- **获取图片列表** - `GET /api/image-review/images/`
- **获取图片详情** - `GET /api/image-review/images/{id}/`
- **创建图片** - `POST /api/image-review/images/`
- **更新图片** - `PUT /api/image-review/images/{id}/`
- **删除图片** - `DELETE /api/image-review/images/{id}/`
- **获取标签列表** - `GET /api/image-review/tags/`
- **获取标签详情** - `GET /api/image-review/tags/{id}/`
- **创建标签** - `POST /api/image-review/tags/`
- **更新标签** - `PUT /api/image-review/tags/{id}/`
- **删除标签** - `DELETE /api/image-review/tags/{id}/`

### 6.6 JSON提交管理

- **获取JSON提交列表** - `GET /api/json-submissions/`
- **获取JSON提交详情** - `GET /api/json-submissions/{id}/`
- **创建JSON提交** - `POST /api/json-submissions/`
- **更新JSON提交** - `PUT /api/json-submissions/{id}/`
- **删除JSON提交** - `DELETE /api/json-submissions/{id}/`
- **获取所有提交记录** - `GET /api/submissions/all/`

### 6.7 系统日志

- **获取系统日志列表** - `GET /api/system-logs/`
- **获取系统日志详情** - `GET /api/system-logs/{id}/`
- **获取系统日志计数** - `GET /api/system-logs/count/`

## 7. 代码规范

### 7.1 Python 代码规范
- 遵循 PEP 8 规范
- 使用 Black 进行代码格式化
- 使用 Flake8 进行代码检查

### 7.2 JavaScript 代码规范
- 遵循 ES6+ 语法
- 使用一致的缩进和命名规范
- 避免使用全局变量

### 7.3 HTML/CSS 代码规范
- 使用语义化 HTML 标签
- 使用 BEM 命名规范
- 避免使用内联样式

## 8. 测试

### 8.1 单元测试
```bash
python manage.py test
```

### 8.2 集成测试
使用 Django REST Framework 的测试框架进行 API 测试。

## 9. 部署

### 9.1 生产环境部署

#### 9.1.1 使用 Docker Compose
```bash
docker-compose up -d --build
```

#### 9.1.2 环境变量配置
确保在生产环境中配置正确的环境变量，特别是数据库连接信息和密钥。主要环境变量包括：
- `DB_NAME` - 数据库名称
- `DB_USER` - 数据库用户名
- `DB_PASSWORD` - 数据库密码
- `DB_HOST` - 数据库主机地址
- `DB_PORT` - 数据库端口
- `REDIS_URL` - Redis连接URL
- `SECRET_KEY` - Django密钥
- `DEBUG` - 调试模式

#### 9.1.3 持久化存储
- 数据库数据通过命名卷 `postgres_data` 持久化
- Redis数据通过命名卷 `redis_data` 持久化
- 图片库、标签和JSON文件通过主机目录挂载实现持久化

### 9.2 容器化部署

#### 9.2.1 服务组成
- **db**: PostgreSQL 15 数据库服务
- **redis**: Redis 7 缓存和消息队列服务
- **web**: Django Web 应用服务（使用 Gunicorn 运行）
- **celery**: Celery Worker 异步任务服务
- **celery-beat**: Celery Beat 定时任务调度服务

#### 9.2.2 构建镜像
```bash
docker build -t jigtool/web .
```

#### 9.2.3 运行容器
```bash
# 使用 Docker Compose 运行所有服务
docker-compose up -d

# 查看服务状态
docker-compose ps

# 查看服务日志
docker-compose logs -f <service-name>

# 进入容器
docker-compose exec <service-name> bash
```

#### 9.2.4 服务访问
- Django应用: http://localhost:8000
- PostgreSQL: localhost:5432
- Redis: localhost:6379

### 9.3 静态资源管理

在生产环境中，确保正确配置了静态资源收集：
```bash
docker-compose exec web python manage.py collectstatic
```

## 10. 开发流程

### 10.1 分支管理
- `main` - 主分支，用于生产环境
- `develop` - 开发分支，用于集成测试
- `feature/*` - 功能分支，用于开发新功能
- `fix/*` - 修复分支，用于修复 bug

### 10.2 提交规范

遵循 Conventional Commits 规范：
- `feat:` 新功能
- `fix:` 修复 bug
- `docs:` 文档更新
- `style:` 代码样式修改
- `refactor:` 代码重构
- `test:` 测试相关
- `chore:` 构建过程或辅助工具的变动

## 11. 常见问题

### 11.1 数据库连接问题
确保 PostgreSQL 和 Redis 服务正常运行，并且环境变量配置正确。

### 11.2 静态资源问题
在生产环境中，确保正确配置了静态资源收集：
```bash
python manage.py collectstatic
```

### 11.3 Celery 任务问题
确保 Redis 服务正常运行，并且 Celery worker 和 beat 进程已启动。

## 12. 联系方式

- 项目维护者：[项目团队]
- 技术支持：[支持邮箱]
- 代码仓库：[GitHub 地址]

## 13. 版本历史

| 版本 | 日期 | 描述 |
|------|------|------|
| v1.0.0 | 2025-12-17 | 初始版本 |
| v1.0.1 | 2025-12-23 | 更新技术栈信息，修正项目结构，完善API接口文档，更新部署配置 |

**文档更新日期**：2025-12-23
**文档版本**：v1.0.1
