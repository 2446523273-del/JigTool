# 部署指南

## 安全部署策略

### 1. 部署前检查清单

- [ ] 代码已通过测试
- [ ] 数据库迁移脚本已测试
- [ ] 依赖包版本已检查
- [ ] 配置文件已更新
- [ ] 备份已创建

### 2. 分App部署迁移

**推荐方式**：只迁移特定app，避免影响其他服务

```bash
# 只迁移 ad_playable
docker-compose exec web python manage.py migrate ad_playable

# 只迁移 image_review
docker-compose exec web python manage.py migrate image_review

# ❌ 不推荐：迁移所有app（可能影响其他服务）
# docker-compose exec web python manage.py migrate
```

### 3. 零停机部署步骤

#### 方法1: 滚动重启（当前架构）

```bash
# 1. 构建新镜像（不停止服务）
docker-compose build web

# 2. 创建新容器（使用新镜像）
docker-compose up -d --no-deps --build web

# 3. 等待新容器健康检查通过
docker-compose ps

# 4. 停止旧容器
docker-compose stop web
docker-compose rm -f web
docker-compose up -d web
```

#### 方法2: 使用健康检查端点

```bash
# 1. 部署新版本到临时端口
docker-compose -f docker-compose.override.yml up -d web-new

# 2. 验证新版本健康
curl http://localhost:8001/api/ad-playable/tasks/health/

# 3. 切换流量（使用负载均衡器或nginx）
# 4. 停止旧版本
```

### 4. 回滚策略

```bash
# 快速回滚到上一个版本
docker-compose pull web:previous
docker-compose up -d web

# 或使用git回滚
git checkout <previous-commit>
docker-compose build web
docker-compose up -d web
```

### 5. 监控部署

```bash
# 监控服务状态
docker-compose ps

# 查看日志
docker-compose logs -f web

# 检查健康状态
curl http://localhost:8000/api/ad-playable/tasks/health/
curl http://localhost:8000/api/image-review/tasks/health/
```

## 生产环境建议

### 1. 使用独立服务

考虑将每个微服务部署为独立服务，实现完全隔离。

### 2. 使用CI/CD

自动化部署流程，减少人为错误。

### 3. 使用容器编排

考虑使用 Kubernetes 或 Docker Swarm 实现更好的服务管理。


