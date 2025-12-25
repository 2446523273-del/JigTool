"""
jigtool URL Configuration

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/4.2/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.contrib import admin
from django.urls import path, include, re_path
from django.views.generic import TemplateView
from django.conf import settings
from django.conf.urls.static import static

urlpatterns = [
    # 自定义管理员页面 - 必须放在默认admin路径之前
    path('admin/users/', TemplateView.as_view(template_name='admin_users.html')),
    path('admin/review/', TemplateView.as_view(template_name='admin_review.html')),
    path('admin/cloud/', TemplateView.as_view(template_name='admin_cloud.html')),
    path('admin/local-saves/', TemplateView.as_view(template_name='admin-local-saves.html')),
    # 本地保存记录页面的简短路径
    path('local-saves/', TemplateView.as_view(template_name='admin-local-saves.html')),
    
    # Django默认admin路径
    path('admin/', admin.site.urls),
    
    # 用户认证和权限系统API - 必须放在所有其他api路径之前
    path('api/', include('users.urls')),
    
    # 其他API路径
    path('api/image-review/', include('services.image_review.urls')),
    path('api/ad-playable/', include('services.ad_playable.urls')),
    path('api/level/', include('services.level.urls')),
    
    # 用户登录页面
    path('login/', TemplateView.as_view(template_name='login.html')),
    
    # 仪表盘页面
    path('dashboard/', TemplateView.as_view(template_name='dashboard.html')),
    
    # 关卡编辑器页面（两种路径支持）
    path('level-editor/', TemplateView.as_view(template_name='level-editor.html')),
    path('tools/level/', TemplateView.as_view(template_name='level-editor.html')),
    
    # 拼图编辑器页面
    path('puzzle-editor/', TemplateView.as_view(template_name='puzzle-editor.html')),
    
    # 图片评审系统前端页面
    path('image-review/', TemplateView.as_view(template_name='image-review.html')),
    
    # 根路径重定向到登录页面
    path('', TemplateView.as_view(template_name='login.html')),
]

# 静态文件服务配置
# 使用WhiteNoise中间件处理静态文件，不需要根据DEBUG模式进行条件配置
urlpatterns += static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)
urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
