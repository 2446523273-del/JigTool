from django.db import models
from django.contrib.auth.models import User as DefaultUser
from django.utils.translation import gettext_lazy as _


class ToolPermission(models.Model):
    """工具权限模型"""
    user = models.ForeignKey(DefaultUser, on_delete=models.CASCADE, related_name='tool_permissions')
    tool_name = models.CharField(_('工具名称'), max_length=50)
    can_access = models.BooleanField(_('可访问'), default=True)
    can_edit = models.BooleanField(_('可编辑'), default=False)
    can_submit = models.BooleanField(_('可提交'), default=False)
    assigned_by = models.ForeignKey(DefaultUser, on_delete=models.SET_NULL, null=True, related_name='assigned_permissions')
    assigned_at = models.DateTimeField(_('分配时间'), auto_now_add=True)
    
    class Meta:
        verbose_name = _('工具权限')
        verbose_name_plural = _('工具权限')
        unique_together = ['user', 'tool_name']  # 每个用户对每个工具只能有一个权限记录
    
    def __str__(self):
        return f"{self.user.username} - {self.tool_name} ({'可访问' if self.can_access else '不可访问'})"


class JsonSubmission(models.Model):
    """JSON文件提交模型"""
    SUBMISSION_STATUS_CHOICES = (
        ('pending', _('待审核')),
        ('approved', _('已通过')),
        ('rejected', _('已驳回')),
        ('pushed', _('已推送')),
    )
    
    submitted_by = models.ForeignKey(DefaultUser, on_delete=models.CASCADE, related_name='submissions')
    file_name = models.CharField(_('文件名'), max_length=255)
    file_path = models.CharField(_('文件路径'), max_length=512)
    content = models.JSONField(_('JSON内容'))
    status = models.CharField(
        _('状态'),
        max_length=20,
        choices=SUBMISSION_STATUS_CHOICES,
        default='pending'
    )
    created_at = models.DateTimeField(_('提交时间'), auto_now_add=True)
    updated_at = models.DateTimeField(_('更新时间'), auto_now=True)
    reviewed_by = models.ForeignKey(DefaultUser, on_delete=models.SET_NULL, null=True, related_name='reviewed_submissions')
    review_comments = models.TextField(_('审核意见'), blank=True)
    pushed_at = models.DateTimeField(_('推送时间'), null=True, blank=True)
    pushed_by = models.ForeignKey(DefaultUser, on_delete=models.SET_NULL, null=True, related_name='pushed_submissions')
    
    class Meta:
        verbose_name = _('JSON文件提交')
        verbose_name_plural = _('JSON文件提交')
        ordering = ['-created_at']
    
    def __str__(self):
        return f"{self.file_name} - {self.get_status_display()}"


class SystemLog(models.Model):
    """系统操作日志模型"""
    ACTION_TYPE_CHOICES = (
        ('login', _('登录')),
        ('logout', _('登出')),
        ('create', _('创建')),
        ('update', _('更新')),
        ('delete', _('删除')),
        ('submit', _('提交')),
        ('review', _('审核')),
        ('push', _('推送')),
        ('revoke', _('撤回')),
    )
    
    user = models.ForeignKey(DefaultUser, on_delete=models.SET_NULL, null=True, related_name='logs')
    action_type = models.CharField(_('操作类型'), max_length=20, choices=ACTION_TYPE_CHOICES)
    target_type = models.CharField(_('目标类型'), max_length=50, blank=True)
    target_id = models.CharField(_('目标ID'), max_length=100, blank=True)
    description = models.TextField(_('操作描述'))
    ip_address = models.GenericIPAddressField(_('IP地址'), null=True, blank=True)
    user_agent = models.TextField(_('用户代理'), blank=True)
    created_at = models.DateTimeField(_('操作时间'), auto_now_add=True)
    
    class Meta:
        verbose_name = _('系统操作日志')
        verbose_name_plural = _('系统操作日志')
        ordering = ['-created_at']
    
    def __str__(self):
        return f"{self.user.username if self.user else '未知用户'} - {self.get_action_type_display()} - {self.created_at}"



