from django.db import models
import uuid


class LevelTask(models.Model):
    """关卡任务模型"""
    # 任务状态
    STATUS_CHOICES = (
        ('pending', '待处理'),
        ('processing', '处理中'),
        ('completed', '已完成'),
        ('failed', '失败'),
        ('draft', '草稿'),
        ('submitted', '已提交审核'),
        ('approved', '已批准'),
        ('rejected', '已拒绝'),
        ('pushed', '已推送'),
        ('revoked', '已撤回'),
    )
    
    # 推送方式
    PUSH_METHOD_CHOICES = (
        ('direct', '直接推送'),
        ('scheduled', '计划推送'),
        ('manual', '手动推送'),
    )
    
    # 任务基本信息
    task_id = models.CharField(max_length=128, unique=True, default=uuid.uuid4, editable=False, verbose_name='任务ID')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='draft', verbose_name='任务状态')
    created_at = models.DateTimeField(auto_now_add=True, verbose_name='创建时间')
    updated_at = models.DateTimeField(auto_now=True, verbose_name='更新时间')
    
    # 任务创建者和审核者
    created_by = models.CharField(max_length=100, default='anonymous', verbose_name='创建者')
    updated_by = models.CharField(max_length=100, null=True, blank=True, verbose_name='更新者')
    reviewed_by = models.CharField(max_length=100, null=True, blank=True, verbose_name='审核者')
    approved_by = models.CharField(max_length=100, null=True, blank=True, verbose_name='批准者')
    pushed_by = models.CharField(max_length=100, null=True, blank=True, verbose_name='推送者')
    revoked_by = models.CharField(max_length=100, null=True, blank=True, verbose_name='撤回者')
    
    # 任务参数 - 与views.py中的代码保持一致
    json_name = models.CharField(max_length=255, verbose_name='JSON文件名')
    levels = models.JSONField(verbose_name='关卡数据')
    level_images = models.JSONField(null=True, blank=True, verbose_name='关卡图片列表')
    description = models.TextField(null=True, blank=True, verbose_name='修改描述')
    
    # 审核信息
    review_status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending', verbose_name='审核状态')
    review_comments = models.TextField(null=True, blank=True, verbose_name='审核备注')
    review_time = models.DateTimeField(null=True, blank=True, verbose_name='审核时间')
    
    # 推送信息
    push_status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending', verbose_name='推送状态')
    push_method = models.CharField(max_length=20, choices=PUSH_METHOD_CHOICES, null=True, blank=True, verbose_name='推送方式')
    push_time = models.DateTimeField(null=True, blank=True, verbose_name='推送时间')
    cloud_version = models.CharField(max_length=50, null=True, blank=True, verbose_name='云端版本号')
    
    # 撤回信息
    revoke_reason = models.TextField(null=True, blank=True, verbose_name='撤回理由')
    revoke_time = models.DateTimeField(null=True, blank=True, verbose_name='撤回时间')
    
    # 版本跟踪
    previous_version_id = models.CharField(max_length=128, null=True, blank=True, verbose_name='被覆盖的版本ID')
    is_latest = models.BooleanField(default=False, verbose_name='是否为最新版本')
    version_number = models.IntegerField(default=1, verbose_name='版本序号')
    
    # 任务结果
    result = models.JSONField(null=True, blank=True, verbose_name='处理结果')
    error_message = models.TextField(null=True, blank=True, verbose_name='错误信息')
    
    class Meta:
        verbose_name = '关卡任务'
        verbose_name_plural = '关卡任务'
        ordering = ['-created_at']
    
    def __str__(self):
        return f"LevelTask {self.task_id} - {self.get_status_display()}"


class LevelRule(models.Model):
    """关卡规则模型"""
    RULE_TYPE_CHOICES = (
        ('validation', '验证规则'),
        ('optimization', '优化规则'),
        ('scoring', '评分规则'),
    )
    
    name = models.CharField(max_length=100, verbose_name='规则名称')
    rule_type = models.CharField(max_length=20, choices=RULE_TYPE_CHOICES, verbose_name='规则类型')
    description = models.TextField(verbose_name='规则描述')
    is_active = models.BooleanField(default=True, verbose_name='是否启用')
    created_at = models.DateTimeField(auto_now_add=True, verbose_name='创建时间')
    updated_at = models.DateTimeField(auto_now=True, verbose_name='更新时间')
    
    # 规则配置
    config = models.JSONField(verbose_name='规则配置')
    
    class Meta:
        verbose_name = '关卡规则'
        verbose_name_plural = '关卡规则'
    
    def __str__(self):
        return f"{self.name} ({self.get_rule_type_display()})"


class Notification(models.Model):
    """通知模型"""
    # 通知类型
    NOTIFICATION_TYPE_CHOICES = (
        ('submission', '提交提醒'),
        ('approval', '审批结果'),
        ('system', '系统通知'),
    )
    
    # 通知状态
    STATUS_CHOICES = (
        ('unread', '未读'),
        ('read', '已读'),
    )
    
    # 通知基本信息
    notification_id = models.CharField(max_length=128, unique=True, default=uuid.uuid4, editable=False, verbose_name='通知ID')
    type = models.CharField(max_length=20, choices=NOTIFICATION_TYPE_CHOICES, verbose_name='通知类型')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='unread', verbose_name='通知状态')
    title = models.CharField(max_length=255, verbose_name='通知标题')
    content = models.TextField(verbose_name='通知内容')
    created_at = models.DateTimeField(auto_now_add=True, verbose_name='创建时间')
    
    # 通知接收人和发送人
    recipient = models.CharField(max_length=100, verbose_name='接收人')
    sender = models.CharField(max_length=100, verbose_name='发送人')
    
    # 关联数据
    related_task = models.CharField(max_length=128, null=True, blank=True, verbose_name='关联任务ID')
    related_json = models.CharField(max_length=255, null=True, blank=True, verbose_name='关联JSON文件名')
    
    class Meta:
        verbose_name = '通知'
        verbose_name_plural = '通知'
        ordering = ['-created_at']
    
    def __str__(self):
        return f"Notification {self.notification_id} - {self.title}"
