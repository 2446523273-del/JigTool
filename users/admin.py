from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as DefaultUserAdmin
from django.contrib.auth.models import User
from .models import ToolPermission, JsonSubmission, SystemLog

# 注册工具权限模型到Django admin
@admin.register(ToolPermission)
class ToolPermissionAdmin(admin.ModelAdmin):
    list_display = ('user', 'tool_name', 'can_access', 'can_edit', 'can_submit', 'assigned_by', 'assigned_at')
    list_filter = ('tool_name', 'can_access', 'can_edit', 'can_submit')
    search_fields = ('user__username', 'tool_name', 'assigned_by__username')
    ordering = ('user', 'tool_name')
    fieldsets = (
        (None, {
            'fields': ('user', 'tool_name')
        }),
        ('权限设置', {
            'fields': ('can_access', 'can_edit', 'can_submit')
        }),
        ('分配信息', {
            'fields': ('assigned_by',)
        }),
    )

# 注册JSON提交模型到Django admin
@admin.register(JsonSubmission)
class JsonSubmissionAdmin(admin.ModelAdmin):
    list_display = ('submitted_by', 'file_name', 'status', 'created_at', 'updated_at', 'reviewed_by', 'pushed_at')
    list_filter = ('status', 'created_at', 'updated_at')
    search_fields = ('file_name', 'submitted_by__username', 'reviewed_by__username')
    ordering = ('-created_at',)

# 注册系统日志模型到Django admin
@admin.register(SystemLog)
class SystemLogAdmin(admin.ModelAdmin):
    list_display = ('user', 'action_type', 'target_type', 'target_id', 'description', 'ip_address', 'created_at')
    list_filter = ('action_type', 'target_type', 'created_at')
    search_fields = ('user__username', 'description', 'ip_address', 'target_id')
    ordering = ('-created_at',)
    readonly_fields = ('created_at',)  # 操作时间为只读字段

# 保留默认的UserAdmin配置
admin.site.unregister(User)
admin.site.register(User, DefaultUserAdmin)
