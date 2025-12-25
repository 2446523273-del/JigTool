from django.db import models
from django.utils import timezone


class AdPlayableTask(models.Model):
    """广告可玩性任务模型"""
    
    STATUS_CHOICES = [
        ('pending', '待处理'),
        ('processing', '处理中'),
        ('completed', '已完成'),
        ('failed', '处理失败'),
    ]
    
    PLAYABLE_TYPE_CHOICES = [
        ('html5', 'HTML5'),
        ('unity', 'Unity'),
        ('cocos', 'Cocos Creator'),
        ('other', '其他'),
    ]
    
    # 基本信息
    task_id = models.CharField(max_length=100, unique=True, verbose_name='任务ID')
    ad_name = models.CharField(max_length=200, verbose_name='广告名称')
    playable_type = models.CharField(max_length=20, choices=PLAYABLE_TYPE_CHOICES, default='html5', verbose_name='可玩类型')
    
    # 文件信息
    file_path = models.CharField(max_length=500, blank=True, null=True, verbose_name='文件路径')
    file_url = models.URLField(blank=True, null=True, verbose_name='文件URL')
    file_size = models.BigIntegerField(blank=True, null=True, verbose_name='文件大小(字节)')
    
    # 状态信息
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending', verbose_name='状态')
    result = models.JSONField(default=dict, blank=True, verbose_name='处理结果')
    error_message = models.TextField(blank=True, null=True, verbose_name='错误信息')
    
    # 时间信息
    created_at = models.DateTimeField(auto_now_add=True, verbose_name='创建时间')
    updated_at = models.DateTimeField(auto_now=True, verbose_name='更新时间')
    completed_at = models.DateTimeField(blank=True, null=True, verbose_name='完成时间')
    
    # 元数据
    metadata = models.JSONField(default=dict, blank=True, verbose_name='元数据')
    
    class Meta:
        verbose_name = '广告可玩性任务'
        verbose_name_plural = '广告可玩性任务'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['task_id']),
            models.Index(fields=['status']),
            models.Index(fields=['playable_type']),
            models.Index(fields=['created_at']),
        ]
    
    def __str__(self):
        return f"AdPlayableTask {self.task_id} - {self.ad_name}"


class PlayableConfig(models.Model):
    """可玩性配置模型"""
    
    CONFIG_TYPE_CHOICES = [
        ('size_limit', '大小限制'),
        ('performance', '性能要求'),
        ('compatibility', '兼容性要求'),
        ('content', '内容要求'),
    ]
    
    name = models.CharField(max_length=100, verbose_name='配置名称')
    config_type = models.CharField(max_length=20, choices=CONFIG_TYPE_CHOICES, verbose_name='配置类型')
    config = models.JSONField(default=dict, verbose_name='配置内容')
    is_active = models.BooleanField(default=True, verbose_name='是否启用')
    priority = models.IntegerField(default=0, verbose_name='优先级')
    
    created_at = models.DateTimeField(auto_now_add=True, verbose_name='创建时间')
    updated_at = models.DateTimeField(auto_now=True, verbose_name='更新时间')
    
    class Meta:
        verbose_name = '可玩性配置'
        verbose_name_plural = '可玩性配置'
        ordering = ['-priority', 'name']
    
    def __str__(self):
        return f"{self.name} ({self.config_type})"

