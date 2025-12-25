# 微服务部署隔离说明

## 当前架构分析

### 现状
当前所有微服务（`image_review`、`ad_playable`）都在**同一个Django项目**中运行，存在以下共享资源：

1. **共享Docker容器** - 所有服务运行在同一个 `web` 容器中
2. **共享数据库** - 使用同一个PostgreSQL数据库
3. **共享Celery Worker** - 所有异步任务在同一个worker中处理
4. **共享Python进程** - 所有服务在同一个Django进程中

### 部署影响分析

#### ❌ 会受到影响的情况

如果 `ad-playable` 有改动并部署，**会影响到** `image-review`：

1. **服务重启影响**
   - 部署时需要重启整个 `web` 容器
   - `image-review` 服务会短暂不可用（重启期间）
   - 正在处理的请求会中断

2. **数据库迁移风险**
   - 如果 `ad-playable` 的迁移有问题，可能影响整个数据库
   - 迁移失败可能导致两个服务都无法使用

3. **代码错误传播**
   - 如果 `ad-playable` 的代码有严重bug（如内存泄漏、死循环）
   - 可能影响整个Django进程，导致 `image-review` 也无法响应

4. **依赖冲突**
   - 如果 `ad-playable` 需要新的Python包或不同版本
   - 可能与 `image-review` 的依赖冲突

5. **配置变更影响**
   - 如果修改了 `settings.py` 中的共享配置
   - 可能影响所有服务

#### ✅ 不会受到影响的情况

1. **数据库表隔离**
   - 两个服务使用不同的数据表（`image_review_*` vs `ad_playable_*`）
   - 表结构变更不会直接影响对方

2. **URL路由隔离**
   - 使用不同的URL前缀（`/api/image-review/` vs `/api/ad-playable/`）
   - 路由配置相对独立

## 改进方案

### 方案1: 数据库隔离（推荐用于当前架构）

保持同一Django项目，但使用**数据库路由**实现数据隔离：

```python
# settings.py
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.postgresql',
        'NAME': 'jigtool',
        # ...
    },
    'image_review': {
        'ENGINE': 'django.db.backends.postgresql',
        'NAME': 'image_review_db',
        # ...
    },
    'ad_playable': {
        'ENGINE': 'django.db.backends.postgresql',
        'NAME': 'ad_playable_db',
        # ...
    },
}

DATABASE_ROUTERS = ['jigtool.db_router.DatabaseRouter']
```

**优点**：
- 数据库迁移互不影响
- 实现相对简单
- 仍共享代码和容器

**缺点**：
- 仍需重启整个服务
- 代码错误仍可能影响其他服务

### 方案2: 独立Docker服务（推荐用于生产环境）

将每个微服务部署为**独立的Docker服务**：

```yaml
# docker-compose.yml
services:
  web-image-review:
    build: .
    command: python manage.py runserver 0.0.0.0:8001
    environment:
      - SERVICE_NAME=image_review
    # 只加载 image_review app
    
  web-ad-playable:
    build: .
    command: python manage.py runserver 0.0.0.0:8002
    environment:
      - SERVICE_NAME=ad_playable
    # 只加载 ad_playable app
```

**优点**：
- 完全隔离，互不影响
- 可以独立扩展和部署
- 故障隔离

**缺点**：
- 需要重构代码结构
- 资源消耗增加

### 方案3: 蓝绿部署（推荐用于零停机）

使用**蓝绿部署**策略，实现零停机更新：

```yaml
services:
  web-blue:
    # 当前运行版本
    
  web-green:
    # 新版本
    # 部署完成后切换流量
```

**优点**：
- 零停机部署
- 可以快速回滚

**缺点**：
- 需要负载均衡器
- 资源消耗增加

## 当前架构的最佳实践

在保持当前架构的情况下，建议：

### 1. 数据库迁移策略

```bash
# 只迁移特定app，避免影响其他服务
docker-compose exec web python manage.py migrate ad_playable

# 而不是迁移所有app
# docker-compose exec web python manage.py migrate  # ❌ 可能影响其他服务
```

### 2. 分阶段部署

1. **测试环境验证**
   ```bash
   # 先在测试环境部署
   docker-compose -f docker-compose.test.yml up
   ```

2. **灰度发布**
   ```bash
   # 先部署到部分实例
   # 验证无问题后再全量部署
   ```

3. **回滚准备**
   ```bash
   # 保留旧版本镜像
   # 准备快速回滚脚本
   ```

### 3. 健康检查

为每个服务添加独立的健康检查端点：

```python
# services/ad_playable/views.py
@action(detail=False, methods=['get'])
def health(self, request):
    return Response({'status': 'healthy', 'service': 'ad_playable'})
```

### 4. 监控和告警

- 监控每个服务的独立指标
- 设置告警，及时发现影响

## 总结

**当前架构下**：部署 `ad-playable` **会影响到** `image-review`，主要体现在：
- 服务重启时的短暂中断
- 数据库迁移的潜在风险
- 代码错误的传播风险

**建议**：
- 开发环境：当前架构足够
- 生产环境：考虑方案2（独立服务）或方案3（蓝绿部署）


