from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    CustomTokenObtainPairView,
    logout,
    UserViewSet,
    ToolPermissionViewSet,
    JsonSubmissionViewSet,
    SystemLogViewSet,
    get_all_submissions,
    get_system_log_count
)

# 创建路由器
router = DefaultRouter()

# 注册用户视图集
router.register(r'users', UserViewSet, basename='user')

# 注册工具权限视图集
router.register(r'tool-permissions', ToolPermissionViewSet, basename='tool-permission')

# 注册JSON提交视图集
router.register(r'json-submissions', JsonSubmissionViewSet, basename='json-submission')

# 注册系统日志视图集
router.register(r'system-logs', SystemLogViewSet, basename='system-log')

# API路由配置
urlpatterns = [
    # 认证相关路由
    path('auth/login/', CustomTokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('auth/logout/', logout, name='logout'),
    
    # 用户相关路由
    path('auth/me/', UserViewSet.as_view({'get': 'me'}), name='user-me'),
    

    
    # JSON提交相关路由
    path('submissions/all/', get_all_submissions, name='get-all-submissions'),
    
    # 系统日志相关路由
    path('system-logs/count/', get_system_log_count, name='get-system-log-count'),
    
    # 包含路由器生成的路由
    path('', include(router.urls)),
]
