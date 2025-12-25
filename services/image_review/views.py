from rest_framework import viewsets, status
from rest_framework.decorators import action, api_view
from rest_framework.response import Response
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from django.utils import timezone
import uuid
import os
from django.conf import settings
from .models import Image, ImageReviewTask, ReviewRule, Tag, ImageTag
from .serializers import (
    ImageReviewTaskSerializer,
    ImageReviewTaskCreateSerializer,
    ReviewRuleSerializer,
    ImageSerializer,
    TagSerializer,
    ImageTagSerializer
)
from .tasks import process_image_review_task


class ImageViewSet(viewsets.ModelViewSet):
    """图片视图集，提供图片资源的完整CRUD操作和标签管理功能"""
    
    queryset = Image.objects.all()
    serializer_class = ImageSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    
    def perform_create(self, serializer):
        """保存图片，在创建图片后可以添加自定义处理逻辑，如压缩、格式转换等"""
        image = serializer.save()
        # 可以在这里添加图片处理逻辑，如压缩、格式转换、AI分析等
    
    @action(detail=True, methods=['post'])
    def add_tag(self, request, pk=None):
        """为图片添加标签，通过标签路径查找并关联标签"""
        image = self.get_object()
        tag_path = request.data.get('tag_path')
        
        if not tag_path:
            return Response({'error': '必须提供tag_path'}, status=status.HTTP_400_BAD_REQUEST)
        
        try:
            tag = Tag.objects.get(path=tag_path, is_active=True)
            ImageTag.objects.get_or_create(image=image, tag=tag)
            return Response({'status': 'success', 'message': f'标签 {tag_path} 已添加到图片'}, status=status.HTTP_200_OK)
        except Tag.DoesNotExist:
            return Response({'error': f'标签 {tag_path} 不存在或未启用'}, status=status.HTTP_404_NOT_FOUND)
    
    @action(detail=True, methods=['post'])
    def remove_tag(self, request, pk=None):
        """从图片中移除标签，通过标签路径查找并删除关联"""
        image = self.get_object()
        tag_path = request.data.get('tag_path')
        
        if not tag_path:
            return Response({'error': '必须提供tag_path'}, status=status.HTTP_400_BAD_REQUEST)
        
        try:
            tag = Tag.objects.get(path=tag_path)
            image_tag = ImageTag.objects.get(image=image, tag=tag)
            image_tag.delete()
            return Response({'status': 'success', 'message': f'标签 {tag_path} 已从图片移除'}, status=status.HTTP_200_OK)
        except (Tag.DoesNotExist, ImageTag.DoesNotExist):
            return Response({'error': f'图片未关联标签 {tag_path}'}, status=status.HTTP_404_NOT_FOUND)
    
    @action(detail=False, methods=['get'])
    def unused(self, request):
        """获取系统中未被使用的图片资源"""
        images = self.queryset.filter(is_used=False)
        serializer = self.get_serializer(images, many=True)
        return Response(serializer.data)
    
    @action(detail=False, methods=['get'])
    def tagged(self, request):
        """获取已关联至少一个标签的图片资源"""
        images = self.queryset.filter(tags__isnull=False).distinct()
        serializer = self.get_serializer(images, many=True)
        return Response(serializer.data)
    
    @action(detail=False, methods=['get'])
    def search(self, request):
        """根据文件名关键词搜索图片资源"""
        query = request.query_params.get('q', '')
        if query:
            images = self.queryset.filter(name__icontains=query)
        else:
            images = self.queryset.all()
        serializer = self.get_serializer(images, many=True)
        return Response(serializer.data)


class TagViewSet(viewsets.ModelViewSet):
    """标签视图集，提供标签资源的完整CRUD操作和层级树结构查询"""
    
    queryset = Tag.objects.all()
    serializer_class = TagSerializer
    
    def perform_create(self, serializer):
        """保存标签，自动生成标签路径，支持层级标签结构"""
        tag = serializer.save()
        # 可以在这里添加标签处理逻辑，如层级关系维护等
    
    @action(detail=False, methods=['get'])
    def tree(self, request):
        """获取标签树结构，以根标签为起点返回完整的层级关系"""
        root_tags = self.queryset.filter(parent__isnull=True, is_active=True)
        serializer = self.get_serializer(root_tags, many=True)
        return Response(serializer.data)
    
    @action(detail=False, methods=['get'])
    def active(self, request):
        """获取所有启用状态的标签资源"""
        tags = self.queryset.filter(is_active=True)
        serializer = self.get_serializer(tags, many=True)
        return Response(serializer.data)
    
    @action(detail=True, methods=['get'])
    def images(self, request, pk=None):
        """获取与指定标签关联的所有图片资源"""
        tag = self.get_object()
        images = tag.images.all().select_related('image')
        return Response([{
            'id': img.image.id,
            'name': img.image.name,
            'path': img.image.path,
            'url': img.image.url,
            'added_at': img.added_at
        } for img in images])


class ImageReviewTaskViewSet(viewsets.ModelViewSet):
    """图片评审任务视图集，提供图片评审任务的完整生命周期管理"""
    
    queryset = ImageReviewTask.objects.all()
    serializer_class = ImageReviewTaskSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    
    def get_serializer_class(self):
        if self.action == 'create':
            return ImageReviewTaskCreateSerializer
        return ImageReviewTaskSerializer
    
    def create(self, request, *args, **kwargs):
        """创建图片评审任务，支持多种图片来源，生成唯一任务ID并异步处理"""
        serializer = ImageReviewTaskCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        
        # 处理文件上传
        image_file = request.FILES.get('image')
        image_path = serializer.validated_data.get('image_path')
        image_url = serializer.validated_data.get('image_url')
        image_id = serializer.validated_data.get('image_id')
        metadata = serializer.validated_data.get('metadata', {})
        
        # 如果上传了文件，保存文件
        image_instance = None
        if image_file:
            # 这里可以添加文件保存逻辑
            image_path = f"uploads/{image_file.name}"
            # TODO: 实际保存文件到media目录
        elif image_id:
            try:
                image_instance = Image.objects.get(id=image_id)
                image_path = image_instance.path
                image_url = image_instance.url
            except Image.DoesNotExist:
                return Response({'error': f'图片ID {image_id} 不存在'}, status=status.HTTP_404_NOT_FOUND)
        
        # 创建任务
        task_id = str(uuid.uuid4())
        task = ImageReviewTask.objects.create(
            task_id=task_id,
            image=image_instance,
            image_path=image_path or '',
            image_url=image_url or '',
            metadata=metadata,
            status='pending'
        )
        
        # 异步处理任务
        process_image_review_task.delay(task.id)
        
        return Response(
            ImageReviewTaskSerializer(task).data,
            status=status.HTTP_201_CREATED
        )
    
    @action(detail=True, methods=['get'])
    def status(self, request, pk=None):
        """获取指定评审任务的详细状态和结果信息"""
        task = self.get_object()
        return Response(ImageReviewTaskSerializer(task).data)
    
    @action(detail=False, methods=['get'])
    def pending(self, request):
        """获取所有待处理状态的图片评审任务"""
        tasks = self.queryset.filter(status='pending')
        serializer = self.get_serializer(tasks, many=True)
        return Response(serializer.data)
    
    @action(detail=False, methods=['get'])
    def completed(self, request):
        """获取所有已完成（通过或拒绝）的图片评审任务"""
        tasks = self.queryset.filter(status__in=['approved', 'rejected'])
        serializer = self.get_serializer(tasks, many=True)
        return Response(serializer.data)
    
    @action(detail=False, methods=['get'])
    def health(self, request):
        """服务健康检查端点，返回数据库连接状态和任务队列信息"""
        from django.db import connection
        try:
            # 检查数据库连接
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
            db_status = 'healthy'
        except Exception as e:
            db_status = f'unhealthy: {str(e)}'
        
        return Response({
            'status': 'healthy',
            'service': 'image_review',
            'database': db_status,
            'pending_tasks': self.queryset.filter(status='pending').count(),
            'processing_tasks': self.queryset.filter(status='processing').count(),
        })


class ReviewRuleViewSet(viewsets.ModelViewSet):
    """评审规则视图集，提供图片评审规则的完整CRUD操作和配置管理"""
    
    queryset = ReviewRule.objects.all()
    serializer_class = ReviewRuleSerializer
    
    @action(detail=False, methods=['get'])
    def active(self, request):
        """获取所有启用状态的图片评审规则"""
        rules = self.queryset.filter(is_active=True)
        serializer = self.get_serializer(rules, many=True)
        return Response(serializer.data)




