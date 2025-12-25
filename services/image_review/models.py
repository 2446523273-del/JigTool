from django.db import models
from django.utils import timezone


class Image(models.Model):
    """图片模型，用于管理系统中的图片资源，包括基本信息、元数据和标签关联"""
    
    name = models.CharField(max_length=255, verbose_name='图片名称')
    path = models.CharField(max_length=500, unique=True, verbose_name='图片路径')
    url = models.URLField(blank=True, null=True, verbose_name='图片URL')
    file_size = models.IntegerField(blank=True, null=True, verbose_name='文件大小(字节)')
    width = models.IntegerField(blank=True, null=True, verbose_name='宽度(像素)')
    height = models.IntegerField(blank=True, null=True, verbose_name='高度(像素)')
    format = models.CharField(max_length=20, blank=True, null=True, verbose_name='图片格式')
    is_used = models.BooleanField(default=True, verbose_name='是否已使用')
    upload_time = models.DateTimeField(auto_now_add=True, verbose_name='上传时间')
    last_modified = models.DateTimeField(auto_now=True, verbose_name='最后修改时间')
    metadata = models.JSONField(default=dict, blank=True, verbose_name='元数据')
    
    class Meta:
        verbose_name = '图片'
        verbose_name_plural = '图片'
        ordering = ['-upload_time']
    
    def __str__(self):
        return self.name


class Tag(models.Model):
    """标签模型，支持层级结构，用于对图片进行分类和标记"""
    
    name = models.CharField(max_length=100, verbose_name='标签名称')
    parent = models.ForeignKey('self', null=True, blank=True, on_delete=models.CASCADE, related_name='children', verbose_name='父标签')
    path = models.CharField(max_length=255, unique=True, verbose_name='标签路径')
    is_group = models.BooleanField(default=False, verbose_name='是否为分组')
    is_active = models.BooleanField(default=True, verbose_name='是否启用')
    priority = models.IntegerField(default=0, verbose_name='优先级')
    created_at = models.DateTimeField(auto_now_add=True, verbose_name='创建时间')
    updated_at = models.DateTimeField(auto_now=True, verbose_name='更新时间')
    
    class Meta:
        verbose_name = '标签'
        verbose_name_plural = '标签'
        ordering = ['path']
    
    def __str__(self):
        return self.path
    
    def save(self, *args, **kwargs):
        # 生成标签路径
        if self.parent:
            self.path = f"{self.parent.path}/{self.name}"
        else:
            self.path = self.name
        super().save(*args, **kwargs)


class ImageTag(models.Model):
    """图片标签关联模型，用于建立图片与标签之间的多对多关系"""
    
    image = models.ForeignKey(Image, on_delete=models.CASCADE, related_name='tags', verbose_name='图片')
    tag = models.ForeignKey(Tag, on_delete=models.CASCADE, related_name='images', verbose_name='标签')
    added_at = models.DateTimeField(auto_now_add=True, verbose_name='添加时间')
    
    class Meta:
        verbose_name = '图片标签关联'
        verbose_name_plural = '图片标签关联'
        unique_together = ['image', 'tag']
    
    def __str__(self):
        return f"{self.image.name} - {self.tag.path}"


class ImageReviewTask(models.Model):
    """图片评审任务模型，用于跟踪和管理图片自动评审过程"""
    
    STATUS_CHOICES = [
        ('pending', '待处理'),
        ('processing', '处理中'),
        ('approved', '已通过'),
        ('rejected', '已拒绝'),
        ('failed', '处理失败'),
    ]
    
    # 关联图片
    image = models.ForeignKey(Image, null=True, blank=True, on_delete=models.SET_NULL, related_name='review_tasks', verbose_name='关联图片')
    
    # 基本信息
    task_id = models.CharField(max_length=100, unique=True, verbose_name='任务ID')
    image_path = models.CharField(max_length=500, verbose_name='图片路径')
    image_url = models.URLField(blank=True, null=True, verbose_name='图片URL')
    
    # 状态信息
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending', verbose_name='状态')
    result = models.JSONField(default=dict, blank=True, verbose_name='评审结果')
    error_message = models.TextField(blank=True, null=True, verbose_name='错误信息')
    
    # 时间信息
    created_at = models.DateTimeField(auto_now_add=True, verbose_name='创建时间')
    updated_at = models.DateTimeField(auto_now=True, verbose_name='更新时间')
    completed_at = models.DateTimeField(blank=True, null=True, verbose_name='完成时间')
    
    # 元数据
    metadata = models.JSONField(default=dict, blank=True, verbose_name='元数据')
    
    class Meta:
        verbose_name = '图片评审任务'
        verbose_name_plural = '图片评审任务'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['task_id']),
            models.Index(fields=['status']),
            models.Index(fields=['created_at']),
        ]
    
    def __str__(self):
        return f"ImageReviewTask {self.task_id} - {self.status}"


class ReviewRule(models.Model):
    """评审规则模型，定义图片自动评审的规则和配置"""
    
    RULE_TYPE_CHOICES = [
        ('content', '内容审核'),
        ('quality', '质量检测'),
        ('format', '格式检查'),
        ('size', '尺寸检查'),
        ('tag', '标签检查'),
    ]
    
    name = models.CharField(max_length=100, verbose_name='规则名称')
    rule_type = models.CharField(max_length=20, choices=RULE_TYPE_CHOICES, verbose_name='规则类型')
    config = models.JSONField(default=dict, verbose_name='规则配置')
    is_active = models.BooleanField(default=True, verbose_name='是否启用')
    priority = models.IntegerField(default=0, verbose_name='优先级')
    
    created_at = models.DateTimeField(auto_now_add=True, verbose_name='创建时间')
    updated_at = models.DateTimeField(auto_now=True, verbose_name='更新时间')
    
    class Meta:
        verbose_name = '评审规则'
        verbose_name_plural = '评审规则'
        ordering = ['-priority', 'name']
    
    def __str__(self):
        return f"{self.name} ({self.rule_type})"

