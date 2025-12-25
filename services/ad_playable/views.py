from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from django.utils import timezone
import uuid
import os
from .models import AdPlayableTask, PlayableConfig
from .serializers import (
    AdPlayableTaskSerializer,
    AdPlayableTaskCreateSerializer,
    PlayableConfigSerializer
)
from .tasks import process_ad_playable_task


class AdPlayableTaskViewSet(viewsets.ModelViewSet):
    """广告可玩性任务视图集"""
    
    queryset = AdPlayableTask.objects.all()
    serializer_class = AdPlayableTaskSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    
    def get_serializer_class(self):
        if self.action == 'create':
            return AdPlayableTaskCreateSerializer
        return AdPlayableTaskSerializer
    
    def create(self, request, *args, **kwargs):
        """创建广告可玩性任务"""
        serializer = AdPlayableTaskCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        
        # 处理文件上传
        file = request.FILES.get('file')
        file_path = serializer.validated_data.get('file_path')
        file_url = serializer.validated_data.get('file_url')
        ad_name = serializer.validated_data.get('ad_name')
        playable_type = serializer.validated_data.get('playable_type', 'html5')
        metadata = serializer.validated_data.get('metadata', {})
        
        # 如果上传了文件，保存文件
        file_size = None
        if file:
            # 这里可以添加文件保存逻辑
            # 暂时使用文件路径
            file_path = f"uploads/ad_playable/{file.name}"
            file_size = file.size
            # TODO: 实际保存文件到media目录
        
        # 创建任务
        task_id = str(uuid.uuid4())
        task = AdPlayableTask.objects.create(
            task_id=task_id,
            ad_name=ad_name,
            playable_type=playable_type,
            file_path=file_path or '',
            file_url=file_url or '',
            file_size=file_size,
            metadata=metadata,
            status='pending'
        )
        
        # 异步处理任务
        process_ad_playable_task.delay(task.id)
        
        return Response(
            AdPlayableTaskSerializer(task).data,
            status=status.HTTP_201_CREATED
        )
    
    @action(detail=True, methods=['get'])
    def status(self, request, pk=None):
        """获取任务状态"""
        task = self.get_object()
        return Response(AdPlayableTaskSerializer(task).data)
    
    @action(detail=False, methods=['get'])
    def pending(self, request):
        """获取待处理的任务"""
        tasks = self.queryset.filter(status='pending')
        serializer = self.get_serializer(tasks, many=True)
        return Response(serializer.data)
    
    @action(detail=False, methods=['get'])
    def completed(self, request):
        """获取已完成的任务"""
        tasks = self.queryset.filter(status='completed')
        serializer = self.get_serializer(tasks, many=True)
        return Response(serializer.data)
    
    @action(detail=False, methods=['get'])
    def by_type(self, request):
        """按类型获取任务"""
        playable_type = request.query_params.get('type', None)
        if playable_type:
            tasks = self.queryset.filter(playable_type=playable_type)
        else:
            tasks = self.queryset.all()
        serializer = self.get_serializer(tasks, many=True)
        return Response(serializer.data)
    
    @action(detail=False, methods=['get'])
    def health(self, request):
        """健康检查端点"""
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
            'service': 'ad_playable',
            'database': db_status,
            'pending_tasks': self.queryset.filter(status='pending').count(),
            'processing_tasks': self.queryset.filter(status='processing').count(),
        })


class PlayableConfigViewSet(viewsets.ModelViewSet):
    """可玩性配置视图集"""
    
    queryset = PlayableConfig.objects.all()
    serializer_class = PlayableConfigSerializer
    
    @action(detail=False, methods=['get'])
    def active(self, request):
        """获取启用的配置"""
        configs = self.queryset.filter(is_active=True)
        serializer = self.get_serializer(configs, many=True)
        return Response(serializer.data)
    
    @action(detail=False, methods=['get'])
    def by_type(self, request):
        """按类型获取配置"""
        config_type = request.query_params.get('type', None)
        if config_type:
            configs = self.queryset.filter(config_type=config_type, is_active=True)
        else:
            configs = self.queryset.filter(is_active=True)
        serializer = self.get_serializer(configs, many=True)
        return Response(serializer.data)

