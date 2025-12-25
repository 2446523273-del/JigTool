from django.contrib import admin
from .models import AdPlayableTask, PlayableConfig


@admin.register(AdPlayableTask)
class AdPlayableTaskAdmin(admin.ModelAdmin):
    list_display = ['task_id', 'ad_name', 'playable_type', 'status', 'created_at', 'completed_at']
    list_filter = ['status', 'playable_type', 'created_at']
    search_fields = ['task_id', 'ad_name', 'file_path', 'file_url']
    readonly_fields = ['task_id', 'created_at', 'updated_at', 'completed_at']
    
    fieldsets = (
        ('基本信息', {
            'fields': ('task_id', 'ad_name', 'playable_type')
        }),
        ('文件信息', {
            'fields': ('file_path', 'file_url', 'file_size')
        }),
        ('状态信息', {
            'fields': ('status', 'result', 'error_message', 'metadata')
        }),
        ('时间信息', {
            'fields': ('created_at', 'updated_at', 'completed_at')
        }),
    )


@admin.register(PlayableConfig)
class PlayableConfigAdmin(admin.ModelAdmin):
    list_display = ['name', 'config_type', 'is_active', 'priority', 'created_at']
    list_filter = ['config_type', 'is_active', 'created_at']
    search_fields = ['name']
    list_editable = ['is_active', 'priority']

