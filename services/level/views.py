from rest_framework import viewsets, status, permissions
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.response import Response
from rest_framework.parsers import JSONParser
from rest_framework.permissions import AllowAny
from django.http import HttpResponse, HttpResponseBadRequest
from django.conf import settings
from django.utils import timezone
from .models import LevelTask, LevelRule, Notification
from .serializers import LevelTaskSerializer, LevelRuleSerializer, NotificationSerializer
from .tasks import process_level_task
import uuid
import os
import json
import urllib.parse
import time
from io import BytesIO
from PIL import Image as PILImage

# 添加缓存变量
image_library_cache = {}
image_library_cache_timeout = 300  # 缓存5分钟
image_directory_cache = {}
image_directory_cache_timeout = 300  # 缓存5分钟
tags_cache = {}
tags_cache_timeout = 300  # 缓存5分钟
json_files_cache = {}
json_files_cache_timeout = 300  # 缓存5分钟

# 导入权限类
from users.views import IsSuperAdmin, IsToolAdmin


class LevelTaskViewSet(viewsets.ModelViewSet):
    """关卡任务视图集"""
    queryset = LevelTask.objects.all()
    serializer_class = LevelTaskSerializer
    lookup_field = 'task_id'
    pagination_class = None  # 禁用默认分页，使用自定义分页
    
    def get_permissions(self):
        """根据操作设置权限"""
        # 直接推送到云端的操作仅允许超级管理员
        if self.action == 'push':
            return [IsSuperAdmin()]
        # 其他操作的权限设置
        return [permissions.IsAuthenticated()]
    
    def create(self, request, *args, **kwargs):
        """创建关卡任务"""
        # 生成唯一任务ID
        task_id = str(uuid.uuid4())
        
        # 准备任务数据
        data = request.data.copy()
        data['task_id'] = task_id
        data['created_by'] = request.user.username if hasattr(request.user, 'username') else 'anonymous'
        data['status'] = 'draft'  # 默认创建为草稿
        
        # 验证并保存任务
        serializer = self.get_serializer(data=data)
        serializer.is_valid(raise_exception=True)
        self.perform_create(serializer)
        
        # 返回任务ID和状态
        return Response({
            'task_id': task_id,
            'status': 'draft',
            'message': '任务已创建为草稿'
        }, status=status.HTTP_201_CREATED)
    
    @action(detail=True, methods=['post'], url_path='save-draft')
    def save_draft(self, request, task_id=None):
        """保存草稿"""
        task = self.get_object()
        
        # 更新任务数据
        serializer = self.get_serializer(task, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        
        return Response({
            'task_id': task_id,
            'status': 'draft',
            'message': '草稿已保存'
        }, status=status.HTTP_200_OK)
    
    @action(detail=True, methods=['post'], url_path='submit-for-review')
    def submit_for_review(self, request, task_id=None):
        """提交审核"""
        task = self.get_object()
        
        # 更新任务状态为已提交审核
        task.status = 'submitted'
        task.review_status = 'pending'
        task.save()
        
        serializer = self.get_serializer(task)
        return Response({
            'task_id': task_id,
            'status': 'submitted',
            'message': '任务已提交审核',
            'data': serializer.data
        }, status=status.HTTP_200_OK)
    
    @action(detail=True, methods=['post'], url_path='approve')
    def approve(self, request, task_id=None):
        """批准任务"""
        task = self.get_object()
        
        # 更新任务状态为已批准
        task.status = 'approved'
        task.review_status = 'approved'
        task.reviewed_by = request.user.username if hasattr(request.user, 'username') else 'anonymous'
        task.approved_by = request.user.username if hasattr(request.user, 'username') else 'anonymous'
        task.review_time = timezone.now()
        task.save()
        
        serializer = self.get_serializer(task)
        return Response({
            'task_id': task_id,
            'status': 'approved',
            'message': '任务已批准',
            'data': serializer.data
        }, status=status.HTTP_200_OK)
    
    @action(detail=True, methods=['post'], url_path='reject')
    def reject(self, request, task_id=None):
        """拒绝任务"""
        task = self.get_object()
        
        # 获取拒绝理由
        reason = request.data.get('reason', '')
        
        # 更新任务状态为已拒绝
        task.status = 'rejected'
        task.review_status = 'rejected'
        task.reviewed_by = request.user.username if hasattr(request.user, 'username') else 'anonymous'
        task.review_comments = reason
        task.review_time = timezone.now()
        task.save()
        
        serializer = self.get_serializer(task)
        return Response({
            'task_id': task_id,
            'status': 'rejected',
            'message': '任务已拒绝',
            'data': serializer.data
        }, status=status.HTTP_200_OK)
    
    @action(detail=True, methods=['post'], url_path='return-for-revision')
    def return_for_revision(self, request, task_id=None):
        """退回任务修改"""
        task = self.get_object()
        
        # 获取退回理由
        reason = request.data.get('reason', '')
        
        # 更新任务状态为退回修改
        task.status = 'submitted'
        task.review_status = 'returned'
        task.reviewed_by = request.user.username if hasattr(request.user, 'username') else 'anonymous'
        task.review_comments = reason
        task.review_time = timezone.now()
        task.save()
        
        serializer = self.get_serializer(task)
        return Response({
            'task_id': task_id,
            'status': 'returned',
            'message': '任务已退回修改',
            'data': serializer.data
        }, status=status.HTTP_200_OK)
    
    @action(detail=True, methods=['post'], url_path='push')
    def push(self, request, task_id=None):
        """推送到云端"""
        current_task = self.get_object()
        
        # 获取推送方式
        push_method = request.data.get('push_method', 'direct')
        
        # 查找当前最新版本（同一JSON文件的已推送版本）
        current_latest_version = LevelTask.objects.filter(
            json_name=current_task.json_name,
            status='pushed',
            is_latest=True
        ).first()
        
        # 查找同一JSON文件的所有已推送版本，计算新的版本序号
        existing_versions = LevelTask.objects.filter(
            json_name=current_task.json_name,
            status__in=['pushed', 'overridden', 'revoked']
        ).order_by('-version_number')
        
        # 计算新的版本序号
        new_version_number = 1
        if existing_versions.exists():
            new_version_number = existing_versions.first().version_number + 1
        
        # 创建新版本任务，而不是更新现有任务
        new_task = LevelTask.objects.create(
            # 基本信息
            json_name=current_task.json_name,
            levels=current_task.levels,
            level_images=current_task.level_images,
            description=current_task.description,
            created_by=current_task.created_by,
            
            # 状态信息
            status='pushed',
            push_status='pushed',
            push_method=push_method,
            pushed_by=request.user.username if hasattr(request.user, 'username') else 'anonymous',
            push_time=timezone.now(),
            cloud_version=f'v{timezone.now().strftime("%Y.%m.%d.%H.%M.%S")}',
            
            # 版本信息
            previous_version_id=current_latest_version.task_id if current_latest_version else None,
            is_latest=True,
            version_number=new_version_number
        )
        
        # 如果有当前最新版本，将其状态改为覆盖，并标记为非最新
        if current_latest_version:
            current_latest_version.status = 'overridden'
            current_latest_version.push_status = 'overridden'
            current_latest_version.is_latest = False
            current_latest_version.save()
        
        # 将新版本的JSON内容写入磁盘
        json_file_path = os.path.join(settings.JSON_FILES_PATH, new_task.json_name)
        with open(json_file_path, 'w', encoding='utf-8') as f:
            json.dump(new_task.levels, f, ensure_ascii=False, indent=2)
        
        # 异步执行推送任务
        # process_level_task.delay(new_task.task_id)
        
        serializer = self.get_serializer(new_task)
        return Response({
            'task_id': new_task.task_id,
            'status': 'pushed',
            'message': '新版本已推送到云端',
            'cloud_version': new_task.cloud_version,
            'version_number': new_task.version_number,
            'data': serializer.data
        }, status=status.HTTP_200_OK)
    
    @action(detail=True, methods=['post'], url_path='revoke')
    def revoke(self, request, task_id=None):
        """撤回任务"""
        current_task = self.get_object()
        
        # 获取撤回理由
        reason = request.data.get('reason', '')
        
        # 查找被覆盖的版本（即要恢复的版本）
        previous_version = None
        if current_task.previous_version_id:
            previous_version = LevelTask.objects.filter(
                task_id=current_task.previous_version_id
            ).first()
        
        # 更新当前任务状态为已撤回，并标记为非最新
        current_task.status = 'revoked'
        current_task.push_status = 'revoked'
        current_task.is_latest = False
        current_task.revoked_by = request.user.username if hasattr(request.user, 'username') else 'anonymous'
        current_task.revoke_reason = reason
        current_task.revoke_time = timezone.now()
        current_task.save()
        
        # 如果有被覆盖的版本，将其恢复为活跃状态，并标记为最新
        if previous_version:
            previous_version.status = 'pushed'
            previous_version.push_status = 'pushed'
            previous_version.is_latest = True
            previous_version.save()
            
            # 将被恢复版本的JSON内容写入磁盘
            json_file_path = os.path.join(settings.JSON_FILES_PATH, previous_version.json_name)
            with open(json_file_path, 'w', encoding='utf-8') as f:
                json.dump(previous_version.levels, f, ensure_ascii=False, indent=2)
        
        serializer = self.get_serializer(current_task)
        return Response({
            'task_id': task_id,
            'status': 'revoked',
            'message': '任务已撤回，已恢复到被覆盖前的版本' if previous_version else '任务已撤回',
            'restored_version_id': previous_version.task_id if previous_version else None,
            'restored_version': previous_version.cloud_version if previous_version else None,
            'restored_version_number': previous_version.version_number if previous_version else None,
            'data': serializer.data
        }, status=status.HTTP_200_OK)
    
    @action(detail=False, methods=['get'], url_path='pending-review')
    def get_pending_review_tasks(self, request):
        """获取待审核任务列表"""
        # 获取分页参数
        page = int(request.query_params.get('page', 1))
        page_size = int(request.query_params.get('page_size', 20))
        
        # 获取待审核任务
        pending_tasks = LevelTask.objects.filter(review_status='pending').order_by('-created_at')
        
        # 获取总记录数
        total = pending_tasks.count()
        
        # 计算偏移量和分页数据
        offset = (page - 1) * page_size
        paginated_tasks = pending_tasks[offset:offset + page_size]
        total_pages = (total + page_size - 1) // page_size
        
        serializer = self.get_serializer(paginated_tasks, many=True)
        return Response({
            'tasks': serializer.data,
            'pagination': {
                'total': total,
                'page': page,
                'page_size': page_size,
                'total_pages': total_pages
            }
        })
    
    @action(detail=False, methods=['get'], url_path='draft')
    def get_draft_tasks(self, request):
        """获取草稿任务列表"""
        # 获取分页参数
        page = int(request.query_params.get('page', 1))
        page_size = int(request.query_params.get('page_size', 20))
        
        # 获取草稿任务
        draft_tasks = LevelTask.objects.filter(status='draft').order_by('-created_at')
        
        # 获取总记录数
        total = draft_tasks.count()
        
        # 计算偏移量和分页数据
        offset = (page - 1) * page_size
        paginated_tasks = draft_tasks[offset:offset + page_size]
        total_pages = (total + page_size - 1) // page_size
        
        serializer = self.get_serializer(paginated_tasks, many=True)
        return Response({
            'tasks': serializer.data,
            'pagination': {
                'total': total,
                'page': page,
                'page_size': page_size,
                'total_pages': total_pages
            }
        })
    
    @action(detail=False, methods=['get'], url_path='submitted')
    def get_submitted_tasks(self, request):
        """获取已提交任务列表"""
        # 获取分页参数
        page = int(request.query_params.get('page', 1))
        page_size = int(request.query_params.get('page_size', 20))
        
        # 获取已提交任务
        submitted_tasks = LevelTask.objects.filter(status='submitted').order_by('-created_at')
        
        # 获取总记录数
        total = submitted_tasks.count()
        
        # 计算偏移量和分页数据
        offset = (page - 1) * page_size
        paginated_tasks = submitted_tasks[offset:offset + page_size]
        total_pages = (total + page_size - 1) // page_size
        
        serializer = self.get_serializer(paginated_tasks, many=True)
        return Response({
            'tasks': serializer.data,
            'pagination': {
                'total': total,
                'page': page,
                'page_size': page_size,
                'total_pages': total_pages
            }
        })
    
    @action(detail=False, methods=['get'], url_path='approved')
    def get_approved_tasks(self, request):
        """获取已批准任务列表"""
        # 获取分页参数
        page = int(request.query_params.get('page', 1))
        page_size = int(request.query_params.get('page_size', 20))
        
        # 获取已批准任务
        approved_tasks = LevelTask.objects.filter(status='approved').order_by('-created_at')
        
        # 获取总记录数
        total = approved_tasks.count()
        
        # 计算偏移量和分页数据
        offset = (page - 1) * page_size
        paginated_tasks = approved_tasks[offset:offset + page_size]
        total_pages = (total + page_size - 1) // page_size
        
        serializer = self.get_serializer(paginated_tasks, many=True)
        return Response({
            'tasks': serializer.data,
            'pagination': {
                'total': total,
                'page': page,
                'page_size': page_size,
                'total_pages': total_pages
            }
        })
    
    @action(detail=False, methods=['get'], url_path='pushed')
    def get_pushed_tasks(self, request):
        """获取已推送任务列表"""
        # 获取分页参数
        page = int(request.query_params.get('page', 1))
        page_size = int(request.query_params.get('page_size', 20))
        
        # 获取已推送任务
        pushed_tasks = LevelTask.objects.filter(status='pushed').order_by('-created_at')
        
        # 获取总记录数
        total = pushed_tasks.count()
        
        # 计算偏移量和分页数据
        offset = (page - 1) * page_size
        paginated_tasks = pushed_tasks[offset:offset + page_size]
        total_pages = (total + page_size - 1) // page_size
        
        serializer = self.get_serializer(paginated_tasks, many=True)
        return Response({
            'tasks': serializer.data,
            'pagination': {
                'total': total,
                'page': page,
                'page_size': page_size,
                'total_pages': total_pages
            }
        })
    
    @action(detail=False, methods=['get'], url_path='revoked')
    def get_revoked_tasks(self, request):
        """获取已撤回任务列表"""
        # 获取分页参数
        page = int(request.query_params.get('page', 1))
        page_size = int(request.query_params.get('page_size', 20))
        
        # 获取已撤回任务
        revoked_tasks = LevelTask.objects.filter(status='revoked').order_by('-created_at')
        
        # 获取总记录数
        total = revoked_tasks.count()
        
        # 计算偏移量和分页数据
        offset = (page - 1) * page_size
        paginated_tasks = revoked_tasks[offset:offset + page_size]
        total_pages = (total + page_size - 1) // page_size
        
        serializer = self.get_serializer(paginated_tasks, many=True)
        return Response({
            'tasks': serializer.data,
            'pagination': {
                'total': total,
                'page': page,
                'page_size': page_size,
                'total_pages': total_pages
            }
        })
    
    @action(detail=False, methods=['get'], url_path='versions')
    def get_versions(self, request):
        """获取特定JSON文件的版本列表"""
        # 获取分页参数
        page = int(request.query_params.get('page', 1))
        page_size = int(request.query_params.get('page_size', 20))
        
        json_name = request.query_params.get('json_name')
        if not json_name:
            return Response({'error': '参数 json_name 不能为空'}, status=status.HTTP_400_BAD_REQUEST)
        
        # 获取该JSON文件的所有版本
        versions = LevelTask.objects.filter(
            json_name=json_name,
            status__in=['pushed', 'overridden', 'revoked']
        ).order_by('-version_number')
        
        # 获取总记录数
        total = versions.count()
        
        # 计算偏移量和分页数据
        offset = (page - 1) * page_size
        paginated_versions = versions[offset:offset + page_size]
        total_pages = (total + page_size - 1) // page_size
        
        serializer = self.get_serializer(paginated_versions, many=True)
        return Response({
            'versions': serializer.data,
            'pagination': {
                'total': total,
                'page': page,
                'page_size': page_size,
                'total_pages': total_pages
            }
        })
    
    @action(detail=True, methods=['get'], url_path='version-details')
    def get_version_details(self, request, task_id=None):
        """获取特定版本的详细信息"""
        task = self.get_object()
        serializer = self.get_serializer(task)
        return Response(serializer.data)


class LevelRuleViewSet(viewsets.ModelViewSet):
    """关卡规则视图集"""
    queryset = LevelRule.objects.all()
    serializer_class = LevelRuleSerializer
    
    @action(detail=False, methods=['get'], url_path='active')
    def get_active_rules(self, request):
        """获取启用的规则列表"""
        active_rules = LevelRule.objects.filter(is_active=True)
        serializer = self.get_serializer(active_rules, many=True)
        return Response(serializer.data)
    
    @action(detail=True, methods=['post'], url_path='toggle')
    def toggle_rule(self, request, pk=None):
        """切换规则启用状态"""
        rule = self.get_object()
        rule.is_active = not rule.is_active
        rule.save()
        return Response({
            'id': rule.id,
            'is_active': rule.is_active,
            'message': f'规则 "{rule.name}" 已{"启用" if rule.is_active else "禁用"}'
        })


@api_view(['GET'])
def get_directory_images(request):
    """
    获取指定目录下的图片列表
    
    Parameters:
        directory: 目录路径
        page: 页码（可选，默认1）
        page_size: 每页数量（可选，默认20）
    """
    image_extensions = ['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp']
    
    try:
        directory = request.query_params.get('directory')
        if not directory:
            return HttpResponseBadRequest("参数 'directory' 不能为空")
        
        # 获取分页参数
        page = int(request.query_params.get('page', 1))
        page_size = int(request.query_params.get('page_size', 20))
        
        # 检查缓存
        cache_key = f"image_directory_{directory}"
        current_time = time.time()
        
        # 如果缓存存在且未过期，直接返回缓存数据
        if cache_key in image_directory_cache and (
            'timestamp' in image_directory_cache[cache_key] and 
            current_time - image_directory_cache[cache_key]['timestamp'] < image_directory_cache_timeout
        ):
            cached_data = image_directory_cache[cache_key]['data']
            images = cached_data['images']
        else:
            # 否则从文件系统读取
            images = []
            
            # 检查目录是否存在
            if os.path.exists(directory) and os.path.isdir(directory):
                # 遍历目录中的文件
                for filename in os.listdir(directory):
                    # 获取文件完整路径
                    file_path = os.path.join(directory, filename)
                    
                    # 检查是否为文件
                    if os.path.isfile(file_path):
                        # 获取文件扩展名
                        ext = os.path.splitext(filename)[1].lower()
                        
                        # 检查是否为图片文件
                        if ext in image_extensions:
                            # 获取文件大小
                            file_size = os.path.getsize(file_path)
                            
                            # 获取文件最后修改时间
                            last_modified = os.path.getmtime(file_path)
                            
                            # 构造图片信息
                            image_url = f'/api/level/image-file/?path={urllib.parse.quote(file_path)}'
                            image_info = {
                                'filename': filename,
                                'path': file_path,
                                'size': file_size,
                                'last_modified': last_modified,
                                'extension': ext[1:],  # 去掉点号
                                'url': image_url  # 图片访问URL
                            }
                            
                            images.append(image_info)
            
            # 按文件名排序
            images.sort(key=lambda x: x['filename'])
            
            # 缓存数据
            image_directory_cache[cache_key] = {
                'data': {
                    'images': images,
                    'directory': directory
                },
                'timestamp': current_time
            }
        
        # 计算总数量和分页数据
        total = len(images)
        start = (page - 1) * page_size
        end = start + page_size
        paginated_images = images[start:end]
        total_pages = (total + page_size - 1) // page_size
        
        return Response({
            'directory': directory,
            'count': total,
            'images': paginated_images,
            'pagination': {
                'total': total,
                'page': page,
                'page_size': page_size,
                'total_pages': total_pages
            }
        })
    except Exception as e:
        return Response({
            'error': str(e),
            'directory': directory,
            'count': 0,
            'images': [],
            'pagination': {
                'total': 0,
                'page': 1,
                'page_size': 20,
                'total_pages': 0
            }
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(['GET'])
@permission_classes([AllowAny])
def get_image_file(request):
    """
    获取图片文件的二进制数据，支持缩略图生成
    
    Parameters:
        path: 图片文件的完整路径
        thumbnail: 是否返回缩略图 (true/false)
    """
    try:
        path = request.query_params.get('path')
        thumbnail = request.query_params.get('thumbnail', 'false').lower() == 'true'
        
        if not path:
            return HttpResponseBadRequest("参数 'path' 不能为空")
        
        # 检查文件是否存在
        if os.path.exists(path) and os.path.isfile(path):
            # 获取文件扩展名
            ext = os.path.splitext(path)[1].lower()
            
            # 设置Content-Type
            content_types = {
                '.jpg': 'image/jpeg',
                '.jpeg': 'image/jpeg',
                '.png': 'image/png',
                '.gif': 'image/gif',
                '.bmp': 'image/bmp',
                '.webp': 'image/webp'
            }
            content_type = content_types.get(ext, 'application/octet-stream')
            
            # 如果不需要缩略图，直接返回原文件
            if not thumbnail:
                with open(path, 'rb') as f:
                    content = f.read()
                return HttpResponse(content, content_type=content_type)
            
            # 生成缩略图
            try:
                # 打开图片
                with PILImage.open(path) as img:
                    # 根据图片比例设置不同的最大尺寸
                    if img.width > img.height:
                        # 横向图片
                        max_size = (300, 225)
                    else:
                        # 纵向图片
                        max_size = (200, 300)
                    
                    # 保持比例缩放
                    img.thumbnail(max_size, PILImage.LANCZOS)
                    
                    # 保存到内存
                    buffer = BytesIO()
                    
                    # 设置压缩质量为55%，减少文件大小
                    quality = 55
                    
                    # 添加优化参数
                    save_params = {
                        'format': 'JPEG',
                        'quality': quality,
                        'optimize': True,
                        'progressive': True,
                        'subsampling': 2  # 使用4:2:0子采样，进一步减小文件大小
                    }
                    
                    img.save(buffer, **save_params)
                    buffer.seek(0)
                    content = buffer.getvalue()
                    content_type = 'image/jpeg'  # 缩略图返回JPEG格式
                    
                return HttpResponse(content, content_type=content_type)
            except Exception as e:
                # 如果生成缩略图失败，返回原文件
                with open(path, 'rb') as f:
                    content = f.read()
                return HttpResponse(content, content_type=content_type)
        else:
            return Response({'error': f'文件不存在: {path}'}, status=status.HTTP_404_NOT_FOUND)
    except Exception as e:
        return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(['GET'])
def get_tags_from_folder(request):
    """
    从标签文件夹中获取标签信息
    
    Parameters:
        directory: 标签文件夹路径（可选，默认使用settings中的TAGS_FOLDER_PATH）
        page: 页码（可选，默认1）
        page_size: 每页数量（可选，默认20）
    """
    try:
        # 获取分页参数
        page = int(request.query_params.get('page', 1))
        page_size = int(request.query_params.get('page_size', 20))
        
        # 使用请求参数中的directory，若没有则使用settings中的默认路径
        directory = request.query_params.get('directory', settings.TAGS_FOLDER_PATH)
        
        # 检查缓存
        cache_key = f"tags_{directory}"
        current_time = time.time()
        
        # 如果缓存存在且未过期，直接返回缓存数据
        if cache_key in tags_cache and (
            'timestamp' in tags_cache[cache_key] and 
            current_time - tags_cache[cache_key]['timestamp'] < tags_cache_timeout
        ):
            cached_data = tags_cache[cache_key]['data']
            tags = cached_data['tags']
            tag_categories = cached_data['categories']
        else:
            # 否则从文件系统读取
            tags = []
            tag_categories = []
            
            # 检查目录是否存在
            if os.path.exists(directory) and os.path.isdir(directory):
                # 遍历目录中的文件和子目录
                for item in os.listdir(directory):
                    item_path = os.path.join(directory, item)
                    
                    if os.path.isdir(item_path):
                        # 如果是目录，将其作为标签分类
                        category_tags = []
                        
                        # 遍历子目录中的文件
                        for tag_file in os.listdir(item_path):
                            tag_file_path = os.path.join(item_path, tag_file)
                            if os.path.isfile(tag_file_path):
                                # 获取标签文件名（不含扩展名）作为标签名称
                                tag_name = os.path.splitext(tag_file)[0]
                                category_tags.append(tag_name)
                        
                        # 添加标签分类
                        tag_categories.append({
                            'name': item,
                            'tags': category_tags
                        })
                    elif os.path.isfile(item_path):
                        # 如果是文件，直接作为标签
                        tag_name = os.path.splitext(item)[0]
                        tags.append(tag_name)
            
            # 按名称排序
            tags.sort()
            tag_categories.sort(key=lambda x: x['name'])
            
            # 缓存数据
            tags_cache[cache_key] = {
                'data': {
                    'tags': tags,
                    'categories': tag_categories,
                    'directory': directory
                },
                'timestamp': current_time
            }
        
        # 计算总数量和分页数据
        total = len(tags) + sum(len(category['tags']) for category in tag_categories)
        
        # 对标签进行分页（这里主要对根标签进行分页，分类标签保持完整）
        start = (page - 1) * page_size
        end = start + page_size
        paginated_tags = tags[start:end]
        total_pages = (len(tags) + page_size - 1) // page_size
        
        return Response({
            'directory': directory,
            'tags': paginated_tags,
            'categories': tag_categories,
            'count': total,
            'root_tags_count': len(tags),
            'categories_count': len(tag_categories),
            'pagination': {
                'total': len(tags),
                'page': page,
                'page_size': page_size,
                'total_pages': total_pages
            }
        })
    except Exception as e:
        return Response({
            'directory': directory,
            'tags': [],
            'categories': [],
            'count': 0,
            'root_tags_count': 0,
            'categories_count': 0,
            'pagination': {
                'total': 0,
                'page': 1,
                'page_size': 20,
                'total_pages': 0
            },
            'error': str(e)
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(['GET'])
@permission_classes([AllowAny])
def get_json_files(request):
    """
    从JSON文件目录获取JSON文件列表
    
    Parameters:
        directory: JSON文件目录路径（可选，默认使用settings中的JSON_FILES_PATH）
        page: 页码（可选，默认1）
        page_size: 每页数量（可选，默认20）
    """
    try:
        # 获取分页参数
        page = int(request.query_params.get('page', 1))
        page_size = int(request.query_params.get('page_size', 20))
        
        # 使用请求参数中的directory，若没有则使用settings中的默认路径
        directory = request.query_params.get('directory', settings.JSON_FILES_PATH)
        
        # 支持的JSON扩展名
        json_extensions = ['.json']
        
        # 检查缓存
        cache_key = f"json_files_{directory}"
        current_time = time.time()
        
        # 如果缓存存在且未过期，直接返回缓存数据
        if cache_key in json_files_cache and (
            'timestamp' in json_files_cache[cache_key] and 
            current_time - json_files_cache[cache_key]['timestamp'] < json_files_cache_timeout
        ):
            cached_data = json_files_cache[cache_key]['data']
            json_files = cached_data['files']
        else:
            # 否则从文件系统读取
            json_files = []
            
            # 检查目录是否存在
            if os.path.exists(directory) and os.path.isdir(directory):
                # 遍历目录中的文件
                for filename in os.listdir(directory):
                    # 获取文件完整路径
                    file_path = os.path.join(directory, filename)
                    
                    # 检查是否为文件
                    if os.path.isfile(file_path):
                        # 获取文件扩展名
                        ext = os.path.splitext(filename)[1].lower()
                        
                        # 检查是否为JSON文件
                        if ext in json_extensions:
                            # 获取文件大小
                            file_size = os.path.getsize(file_path)
                            
                            # 获取文件最后修改时间
                            last_modified = os.path.getmtime(file_path)
                            
                            # 构造JSON文件信息
                            json_files.append({
                                'id': len(json_files) + 1,  # 临时ID
                                'name': filename,
                                'path': file_path,
                                'size': file_size,
                                'last_modified': last_modified,
                                'extension': ext[1:]  # 去掉点号
                            })
            
            # 按文件名排序
            json_files.sort(key=lambda x: x['name'])
            
            # 缓存数据
            json_files_cache[cache_key] = {
                'data': {
                    'files': json_files,
                    'directory': directory
                },
                'timestamp': current_time
            }
        
        # 计算总数量和分页数据
        total = len(json_files)
        start = (page - 1) * page_size
        end = start + page_size
        paginated_files = json_files[start:end]
        total_pages = (total + page_size - 1) // page_size
        
        return Response({
            'directory': directory,
            'count': total,
            'files': paginated_files,
            'pagination': {
                'total': total,
                'page': page,
                'page_size': page_size,
                'total_pages': total_pages
            }
        })
    except Exception as e:
        return Response({
            'directory': directory,
            'count': 0,
            'files': [],
            'pagination': {
                'total': 0,
                'page': 1,
                'page_size': 20,
                'total_pages': 0
            },
            'error': str(e)
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(['GET'])
def get_json_file_content(request):
    """
    获取JSON文件内容
    """
    try:
        filename = request.query_params.get('filename')
        version_id = request.query_params.get('version_id')
        
        if not filename:
            return HttpResponseBadRequest("参数 'filename' 不能为空")
        
        # 如果提供了version_id，从数据库中获取指定版本的JSON内容
        if version_id:
            # 查找指定版本的任务
            version = LevelTask.objects.filter(
                task_id=version_id,
                json_name=filename
            ).first()
            
            if version:
                # 返回该版本的JSON内容
                return Response(version.levels)
            else:
                return Response({'error': f'版本不存在: {version_id}'}, status=status.HTTP_404_NOT_FOUND)
        
        # 构建完整的文件路径
        file_path = os.path.join(settings.JSON_FILES_PATH, filename)
        
        # 检查文件是否存在
        if os.path.exists(file_path) and os.path.isfile(file_path):
            # 读取文件内容
            with open(file_path, 'r', encoding='utf-8') as f:
                content = json.load(f)
            
            return Response(content)
        else:
            return Response({'error': f'文件不存在: {file_path}'}, status=status.HTTP_404_NOT_FOUND)
    except Exception as e:
        return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(['POST'])
def upload_json_file(request):
    """
    上传JSON文件
    """
    try:
        # 检查是否有文件上传
        if 'file' not in request.FILES:
            return HttpResponseBadRequest("请提供要上传的JSON文件")
        
        # 获取上传的文件
        uploaded_file = request.FILES['file']
        
        # 确保文件是JSON格式
        if not uploaded_file.name.endswith('.json'):
            return HttpResponseBadRequest("只能上传JSON格式的文件")
        
        # 确保JSON_FILES_PATH目录存在
        if not os.path.exists(settings.JSON_FILES_PATH):
            os.makedirs(settings.JSON_FILES_PATH)
        
        # 构建文件路径
        file_path = os.path.join(settings.JSON_FILES_PATH, uploaded_file.name)
        
        # 保存文件
        with open(file_path, 'wb+') as destination:
            for chunk in uploaded_file.chunks():
                destination.write(chunk)
        
        return Response({
            'success': True,
            'message': f'文件上传成功: {uploaded_file.name}',
            'filename': uploaded_file.name
        }, status=status.HTTP_201_CREATED)
    except Exception as e:
        return Response({
            'success': False,
            'message': f'文件上传失败: {str(e)}'
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(['POST'])
def save_draft(request):
    """
    保存关卡草稿
    """
    try:
        data = request.data
        
        json_name = data.get('json_name')
        levels = data.get('levels')
        level_images = data.get('level_images', [])
        description = data.get('description', '')
        
        if not json_name or not levels:
            return HttpResponseBadRequest("参数 'json_name' 和 'levels' 不能为空")
        
        # 查找或创建草稿任务
        # 首先尝试查找同一JSON文件的草稿
        try:
            task = LevelTask.objects.get(json_name=json_name, status='draft')
            # 更新现有草稿
            task.levels = levels
            task.level_images = level_images
            task.description = description
            task.updated_by = request.user.username if hasattr(request.user, 'username') else 'anonymous'
            task.updated_at = timezone.now()
            task.save()
        except LevelTask.DoesNotExist:
            # 创建新草稿
            task = LevelTask.objects.create(
                json_name=json_name,
                levels=levels,
                level_images=level_images,
                description=description,
                status='draft',
                created_by=request.user.username if hasattr(request.user, 'username') else 'anonymous'
            )
        
        serializer = LevelTaskSerializer(task)
        return Response({
            'success': True,
            'message': '草稿已保存',
            'task_id': task.task_id,
            'data': serializer.data
        })
    except Exception as e:
        return Response({
            'success': False,
            'message': str(e)
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(['POST'])
def submit_for_review(request):
    """
    提交关卡审核
    """
    try:
        data = request.data
        
        json_name = data.get('json_name')
        levels = data.get('levels')
        level_images = data.get('level_images', [])
        description = data.get('description', '')
        
        if not json_name or not levels:
            return HttpResponseBadRequest("参数 'json_name' 和 'levels' 不能为空")
        
        # 查找或创建任务
        try:
            task = LevelTask.objects.get(json_name=json_name)
            # 更新任务数据
            task.levels = levels
            task.level_images = level_images
            task.description = description
            task.status = 'submitted'
            task.review_status = 'pending'
            task.updated_by = request.user.username if hasattr(request.user, 'username') else 'anonymous'
            task.updated_at = timezone.now()
            task.save()
        except LevelTask.DoesNotExist:
            # 创建新任务
            task = LevelTask.objects.create(
                json_name=json_name,
                levels=levels,
                level_images=level_images,
                description=description,
                status='submitted',
                review_status='pending',
                created_by=request.user.username if hasattr(request.user, 'username') else 'anonymous'
            )
        
        # 获取当前用户名
        current_username = request.user.username if hasattr(request.user, 'username') else 'anonymous'
        
        # 创建通知发送给超级管理员
        Notification.objects.create(
            type='submission',
            title='新的提交请求',
            content=f'用户 {current_username} 提交了关卡任务 {json_name} 进行审核',
            recipient='superadmin',
            sender=current_username,
            related_task=task.task_id,
            related_json=json_name
        )
        
        # 创建通知发送给提交者，告知提交成功
        Notification.objects.create(
            type='submission',
            title='提交成功通知',
            content=f'您提交的关卡任务 {json_name} 已成功提交审核，请等待审核结果',
            recipient=current_username,
            sender='system',
            related_task=task.task_id,
            related_json=json_name
        )
        
        serializer = LevelTaskSerializer(task)
        return Response({
            'success': True,
            'message': '已提交审核',
            'task_id': task.task_id,
            'data': serializer.data
        })
    except Exception as e:
        return Response({
            'success': False,
            'message': str(e)
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(['GET'])
def get_images_by_tags(request):
    """
    根据标签获取对应的图片文件名列表
    
    Parameters:
        tags: 标签列表，用逗号分隔。特殊值 'all' 表示获取所有已标签图片
    """
    try:
        # 获取标签列表
        tags_param = request.query_params.get('tags', '')
        
        if not tags_param:
            return HttpResponseBadRequest("参数 'tags' 不能为空")
        
        # 分割标签列表
        tags = [tag.strip() for tag in tags_param.split(',')]
        
        tag_images = {}
        tag_folder = settings.TAGS_FOLDER_PATH
        
        # 特殊处理：如果标签包含'all'，获取所有已标签图片
        if 'all' in tags:
            all_tagged_images = set()
            
            # 遍历所有标签分类目录
            for category in os.listdir(tag_folder):
                category_path = os.path.join(tag_folder, category)
                if os.path.isdir(category_path):
                    # 遍历分类下的所有标签文件
                    for tag_file in os.listdir(category_path):
                        tag_file_path = os.path.join(category_path, tag_file)
                        if os.path.isfile(tag_file_path):
                            # 读取标签文件内容，忽略解码错误
                            with open(tag_file_path, 'r', encoding='utf-8', errors='ignore') as f:
                                # 读取所有行，去掉换行符和空行
                                file_names = [line.strip() for line in f if line.strip()]
                                # 将所有图片添加到集合中
                                all_tagged_images.update(file_names)
            
            # 转换为列表并排序
            unique_images = sorted(list(all_tagged_images))
            
            return Response({
                'tags': tags,
                'tag_images': tag_images,
                'images': unique_images,
                'count': len(unique_images)
            })
        
        # 常规标签处理逻辑
        # 遍历所有标签分类目录
        for category in os.listdir(tag_folder):
            category_path = os.path.join(tag_folder, category)
            if os.path.isdir(category_path):
                # 遍历分类下的所有标签文件
                for tag_file in os.listdir(category_path):
                    tag_file_path = os.path.join(category_path, tag_file)
                    if os.path.isfile(tag_file_path):
                        # 获取标签名
                        tag_name = tag_file
                        
                        # 如果标签在请求列表中
                        if tag_name in tags:
                            # 读取标签文件内容，忽略解码错误
                            with open(tag_file_path, 'r', encoding='utf-8', errors='ignore') as f:
                                # 读取所有行，去掉换行符和空行
                                file_names = [line.strip() for line in f if line.strip()]
                                tag_images[tag_name] = file_names
        
        # 计算标签的交集
        if len(tags) == 0:
            unique_images = []
        elif len(tags) == 1:
            # 只有一个标签，直接返回该标签的图片
            unique_images = tag_images.get(tags[0], [])
        else:
            # 多个标签，计算交集
            # 获取第一个标签的图片集合
            first_tag = tags[0]
            if first_tag not in tag_images:
                unique_images = []
            else:
                # 初始化为第一个标签的图片集合
                common_images = set(tag_images[first_tag])
                
                # 遍历剩余的标签，计算交集
                for tag in tags[1:]:
                    if tag not in tag_images:
                        # 如果有任何一个标签没有图片，交集为空
                        common_images = set()
                        break
                    # 计算当前交集和下一个标签图片的交集
                    common_images = common_images.intersection(set(tag_images[tag]))
                
                unique_images = list(common_images)
        
        # 排序
        unique_images.sort()
        
        return Response({
            'tags': tags,
            'tag_images': tag_images,
            'images': unique_images,
            'count': len(unique_images)
        })
    except Exception as e:
        return Response({
            'tags': tags,
            'tag_images': {},
            'images': [],
            'count': 0,
            'error': str(e)
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(['GET'])
def get_image_library(request):
    """
    获取图片库中的图片列表
    
    Parameters:
        directory: 子目录路径（可选）
        page: 页码（可选，默认1）
        page_size: 每页数量（可选，默认20）
    """
    try:
        # 获取分页参数
        page = int(request.query_params.get('page', 1))
        page_size = int(request.query_params.get('page_size', 20))
        
        # 使用固定的图片库路径
        base_path = settings.IMAGE_LIBRARY_PATH
        
        # 获取子目录参数
        subdirectory = request.query_params.get('directory', '')
        full_path = os.path.join(base_path, subdirectory)
        
        # 支持的图片扩展名
        image_extensions = ['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp']
        
        # 检查缓存
        cache_key = f"image_library_{subdirectory}"
        current_time = time.time()
        
        # 如果缓存存在且未过期，直接返回缓存数据
        if cache_key in image_library_cache and (
            'timestamp' in image_library_cache[cache_key] and 
            current_time - image_library_cache[cache_key]['timestamp'] < image_library_cache_timeout
        ):
            cached_data = image_library_cache[cache_key]['data']
            images = cached_data['images']
        else:
            # 否则从文件系统读取
            images = []
            
            # 检查目录是否存在
            if os.path.exists(full_path) and os.path.isdir(full_path):
                # 遍历目录中的文件
                for filename in os.listdir(full_path):
                    # 获取文件完整路径
                    file_path = os.path.join(full_path, filename)
                    
                    # 检查是否为文件
                    if os.path.isfile(file_path):
                        # 获取文件扩展名
                        ext = os.path.splitext(filename)[1].lower()
                        
                        # 检查是否为图片文件
                        if ext in image_extensions:
                            # 获取文件大小
                            file_size = os.path.getsize(file_path)
                            
                            # 获取文件最后修改时间
                            last_modified = os.path.getmtime(file_path)
                            
                            # 构造图片信息
                            image_info = {
                                'filename': filename,
                                'path': file_path,
                                'relative_path': subdirectory,
                                'size': file_size,
                                'last_modified': last_modified,
                                'extension': ext[1:],  # 去掉点号
                                'url': f'/api/level/image-file/?path={urllib.parse.quote(file_path)}',  # 图片访问URL
                                'thumbnail_url': f'/api/level/image-file/?path={urllib.parse.quote(file_path)}&thumbnail=true'  # 缩略图URL
                            }
                            
                            images.append(image_info)
            
            # 按文件名排序
            images.sort(key=lambda x: x['filename'])
            
            # 缓存数据
            image_library_cache[cache_key] = {
                'data': {
                    'images': images,
                    'base_path': base_path,
                    'directory': subdirectory
                },
                'timestamp': current_time
            }
        
        # 计算总数量和分页数据
        total = len(images)
        start = (page - 1) * page_size
        end = start + page_size
        paginated_images = images[start:end]
        total_pages = (total + page_size - 1) // page_size
        
        return Response({
            'base_path': base_path,
            'directory': subdirectory,
            'count': total,
            'images': paginated_images,
            'pagination': {
                'total': total,
                'page': page,
                'page_size': page_size,
                'total_pages': total_pages
            }
        })
    except Exception as e:
        return Response({
            'base_path': settings.IMAGE_LIBRARY_PATH,
            'directory': subdirectory,
            'count': 0,
            'images': [],
            'error': str(e)
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(['POST'])
def update_image_tags(request):
    """
    更新图片标签
    
    Parameters:
        filename: 图片文件名
        tags: 标签列表
    """
    try:
        data = request.data
        filename = data.get('filename')
        tags = data.get('tags', [])
        
        if not filename:
            return HttpResponseBadRequest("参数 'filename' 不能为空")
        
        # 确保tags是列表
        if isinstance(tags, str):
            tags = [tag.strip() for tag in tags.split(',')]
        
        # 标签文件夹路径
        tag_folder = settings.TAGS_FOLDER_PATH
        
        # 1. 获取当前所有标签文件中的图片名映射
        current_tag_map = {}
        
        # 遍历所有标签分类目录
        for category in os.listdir(tag_folder):
            category_path = os.path.join(tag_folder, category)
            if os.path.isdir(category_path):
                # 遍历分类下的所有标签文件
                for tag_file in os.listdir(category_path):
                    tag_file_path = os.path.join(category_path, tag_file)
                    if os.path.isfile(tag_file_path):
                        # 获取标签名（不带扩展名）
                        tag_name = os.path.splitext(tag_file)[0]
                        # 读取标签文件内容，忽略解码错误
                        with open(tag_file_path, 'r', encoding='utf-8', errors='ignore') as f:
                            file_names = [line.strip() for line in f if line.strip()]
                        current_tag_map[tag_name] = {
                            'category': category,
                            'file_path': tag_file_path,
                            'images': file_names
                        }
        
        # 2. 处理新增标签：将图片名添加到对应的标签文件中
        for tag in tags:
            if tag in current_tag_map:
                # 获取标签文件信息
                tag_info = current_tag_map[tag]
                tag_file_path = tag_info['file_path']
                images = tag_info['images']
                
                # 如果图片名不在列表中，添加
                if filename not in images:
                    images.append(filename)
                    # 写回文件
                    with open(tag_file_path, 'w', encoding='utf-8') as f:
                        for img_name in images:
                            f.write(f"{img_name}\n")
        
        # 3. 处理移除标签：从其他标签文件中移除图片名
        for tag_name, tag_info in current_tag_map.items():
            if tag_name not in tags:
                # 获取标签文件信息
                tag_file_path = tag_info['file_path']
                images = tag_info['images']
                
                # 如果图片名在列表中，移除
                if filename in images:
                    images.remove(filename)
                    # 写回文件
                    with open(tag_file_path, 'w', encoding='utf-8') as f:
                        for img_name in images:
                            f.write(f"{img_name}\n")
        
        return Response({
            'success': True,
            'message': '图片标签已更新',
            'filename': filename,
            'tags': tags
        })
    except Exception as e:
        return Response({
            'success': False,
            'message': str(e)
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(['GET'])
def get_user_submissions(request):
    """
    获取用户提交记录
    
    Parameters:
        page: 页码（默认1）
        page_size: 每页数量（默认20）
    
    Returns:
        包含用户提交记录的分页列表，包括推送到云端的记录
    """
    try:
        # 获取分页参数
        page = int(request.query_params.get('page', 1))
        page_size = int(request.query_params.get('page_size', 20))
        
        # 计算偏移量
        offset = (page - 1) * page_size
        
        # 获取当前用户的所有提交记录，包括推送到云端的记录
        # 这里假设当前用户是通过request.user获取的
        # 由于没有实际的用户认证，我们返回所有提交记录
        submissions = LevelTask.objects.filter(
            status__in=['submitted', 'approved', 'rejected', 'returned', 'pushed']
        ).order_by('-created_at')  # 按创建时间倒序排序
        
        # 获取总记录数
        total = submissions.count()
        
        # 获取分页数据
        paginated_submissions = submissions[offset:offset + page_size]
        
        # 转换为前端需要的格式
        result = []
        for submission in paginated_submissions:
            # 获取拒绝原因，如果有
            rejection_reason = submission.review_comments if submission.review_status in ['rejected', 'returned'] else None
            
            # 准备推送相关信息
            push_info = {}
            if submission.status == 'pushed':
                push_info = {
                    'pushed_by': submission.pushed_by,
                    'push_time': submission.push_time,
                    'push_method': submission.push_method,
                    'cloud_version': submission.cloud_version,
                    'version_number': submission.version_number
                }
            
            result.append({
                'task_id': submission.task_id,
                'json_name': submission.json_name,
                'review_status': submission.review_status,
                'status': submission.status,  # 新增：任务状态
                'created_at': submission.created_at,
                'rejection_reason': rejection_reason,
                'created_by': submission.created_by,
                **push_info  # 新增：推送相关信息
            })
        
        # 计算总页数
        total_pages = (total + page_size - 1) // page_size
        
        return Response({
            'submissions': result,
            'pagination': {
                'total': total,
                'page': page,
                'page_size': page_size,
                'total_pages': total_pages
            }
        })
    except Exception as e:
        return Response({
            'success': False,
            'message': str(e),
            'submissions': [],
            'pagination': {
                'total': 0,
                'page': 1,
                'page_size': 20,
                'total_pages': 0
            }
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class NotificationViewSet(viewsets.ModelViewSet):
    """通知视图集"""
    queryset = Notification.objects.all()
    serializer_class = NotificationSerializer
    permission_classes = [AllowAny]
    
    @action(detail=False, methods=['get'], url_path='user-notifications')
    def get_user_notifications(self, request):
        """
        获取用户通知
        
        Parameters:
            page: 页码（可选，默认1）
            page_size: 每页数量（可选，默认20）
        """
        try:
            # 获取分页参数
            page = int(request.query_params.get('page', 1))
            page_size = int(request.query_params.get('page_size', 20))
            
            # 获取当前用户信息
            # 由于没有实际的用户认证，我们从请求头或本地存储获取用户名
            # 在实际应用中，应使用request.user获取当前登录用户
            # 更安全的用户信息获取方式，避免访问不存在的属性
            current_username = request.headers.get('X-Username')
            if not current_username:
                # 安全检查request.user是否有username属性
                current_username = request.user.username if hasattr(request.user, 'username') and request.user.username else 'anonymous'
            
            user_role = request.headers.get('X-User-Role') or 'admin'  # 默认角色为普通管理员
            
            # 获取通知：超级管理员看到所有通知，普通管理员只能看到自己的通知
            notifications = Notification.objects.all().order_by('-created_at')
            
            # 过滤通知：超级管理员看到所有通知，普通管理员只能看到自己作为接收者的通知
            if user_role != 'superadmin':
                notifications = notifications.filter(recipient=current_username)
            
            # 获取总记录数
            total = notifications.count()
            
            # 计算偏移量和分页数据
            offset = (page - 1) * page_size
            paginated_notifications = notifications[offset:offset + page_size]
            total_pages = (total + page_size - 1) // page_size
            
            # 转换为前端需要的格式
            result = []
            for notification in paginated_notifications:
                result.append({
                    'id': notification.notification_id,
                    'type': notification.type,
                    'status': notification.status,
                    'title': notification.title,
                    'content': notification.content,
                    'created_at': notification.created_at,
                    'sender': notification.sender,
                    'related_task': notification.related_task,
                    'related_json': notification.related_json
                })
            
            return Response({
                'notifications': result,
                'pagination': {
                    'total': total,
                    'page': page,
                    'page_size': page_size,
                    'total_pages': total_pages
                }
            })
        except Exception as e:
            return Response({
                'success': False,
                'message': str(e),
                'notifications': [],
                'pagination': {
                    'total': 0,
                    'page': 1,
                    'page_size': 20,
                    'total_pages': 0
                }
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
    
    @action(detail=False, methods=['post'], url_path='mark-read')
    def mark_notification_read(self, request):
        """标记通知已读"""
        try:
            # 检查是否要标记所有通知为已读
            mark_all = request.data.get('all', False)
            notification_id = request.data.get('notification_id')
            
            # 处理标记所有通知为已读的情况
            if mark_all:
                # 获取当前用户信息
                current_username = request.headers.get('X-Username')
                if not current_username:
                    current_username = request.user.username if hasattr(request.user, 'username') and request.user.username else 'anonymous'
                
                user_role = request.headers.get('X-User-Role') or 'admin'  # 默认角色为普通管理员
                
                # 超级管理员可以标记所有通知为已读，普通管理员只能标记自己的通知
                if user_role == 'superadmin':
                    # 超级管理员标记所有通知为已读
                    updated_count = Notification.objects.all().update(status='read')
                else:
                    # 普通管理员只能标记自己作为接收者的通知
                    updated_count = Notification.objects.filter(recipient=current_username).update(status='read')
                
                return Response({
                    'success': True,
                    'message': f'已标记{updated_count}条通知为已读'
                })
            
            # 处理标记单个通知为已读的情况
            if not notification_id:
                return Response({
                    'success': False,
                    'message': 'notification_id is required when not marking all notifications'
                }, status=status.HTTP_400_BAD_REQUEST)
            
            # 查找通知并标记为已读
            notification = Notification.objects.get(notification_id=notification_id)
            notification.status = 'read'
            notification.save()
            
            return Response({
                'success': True,
                'message': '通知已标记为已读'
            })
        except Notification.DoesNotExist:
            return Response({
                'success': False,
                'message': '通知不存在'
            }, status=status.HTTP_404_NOT_FOUND)
        except Exception as e:
            return Response({
                'success': False,
                'message': str(e)
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
    
    @action(detail=False, methods=['post'], url_path='create')
    def create_notification(self, request):
        """创建通知"""
        try:
            notification_type = request.data.get('type')
            title = request.data.get('title')
            content = request.data.get('content')
            recipient = request.data.get('recipient')
            sender = request.data.get('sender')
            related_task = request.data.get('related_task')
            related_json = request.data.get('related_json')
            
            # 验证必填字段
            if not notification_type or not title or not content or not recipient or not sender:
                return Response({
                    'success': False,
                    'message': 'type, title, content, recipient, sender are required'
                }, status=status.HTTP_400_BAD_REQUEST)
            
            # 创建通知
            notification = Notification(
                type=notification_type,
                title=title,
                content=content,
                recipient=recipient,
                sender=sender,
                related_task=related_task,
                related_json=related_json
            )
            notification.save()
            
            return Response({
                'success': True,
                'message': '通知已创建',
                'notification_id': notification.notification_id
            })
        except Exception as e:
            return Response({
                'success': False,
                'message': str(e)
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
