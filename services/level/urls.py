from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    LevelTaskViewSet, 
    LevelRuleViewSet,
    NotificationViewSet,
    get_directory_images,
    get_image_file,
    get_tags_from_folder,
    get_json_files,
    get_json_file_content,
    get_images_by_tags,
    get_image_library,
    save_draft,
    submit_for_review,
    update_image_tags,
    upload_json_file,
    get_user_submissions
)

# 创建路由器
router = DefaultRouter()

# 注册关卡任务视图集
router.register(r'tasks', LevelTaskViewSet, basename='level-task')

# 注册关卡规则视图集
router.register(r'rules', LevelRuleViewSet, basename='level-rule')
# 注册通知视图集
router.register(r'notifications', NotificationViewSet, basename='notification')

# API路由
urlpatterns = [
    path('', include(router.urls)),
    # 获取目录图片列表
    path('directory-images/', get_directory_images, name='get-directory-images'),
    # 获取图片库中的图片列表
    path('get-image-library/', get_image_library, name='get-image-library'),
    # 获取图片文件
    path('image-file/', get_image_file, name='get-image-file'),
    # 获取标签文件夹中的标签
    path('get-tags-from-folder/', get_tags_from_folder, name='get-tags-from-folder'),
    # 获取JSON文件列表
    path('get-json-files/', get_json_files, name='get-json-files'),
    # 获取JSON文件内容
    path('get-json-file-content/', get_json_file_content, name='get-json-file-content'),
    # 根据标签获取图片
    path('images-by-tags/', get_images_by_tags, name='get-images-by-tags'),
    # 保存关卡草稿
    path('save-draft/', save_draft, name='save-draft'),
    # 提交关卡审核
    path('submit-for-review/', submit_for_review, name='submit-for-review'),
    # 更新图片标签
    path('update-image-tags/', update_image_tags, name='update-image-tags'),
    # 上传JSON文件
    path('upload-json-file/', upload_json_file, name='upload-json-file'),
    # 获取用户提交记录
    path('user-submissions/', get_user_submissions, name='get-user-submissions'),
]
