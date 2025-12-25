from django.contrib import admin
from .models import ImageReviewTask, ReviewRule


@admin.register(ImageReviewTask)
class ImageReviewTaskAdmin(admin.ModelAdmin):
    list_display = ['task_id', 'status', 'created_at', 'completed_at']
    list_filter = ['status', 'created_at']
    search_fields = ['task_id', 'image_path', 'image_url']
    readonly_fields = ['task_id', 'created_at', 'updated_at', 'completed_at']
    
    fieldsets = (
        ('基本信息', {
            'fields': ('task_id', 'image_path', 'image_url', 'status')
        }),
        ('结果信息', {
            'fields': ('result', 'error_message', 'metadata')
        }),
        ('时间信息', {
            'fields': ('created_at', 'updated_at', 'completed_at')
        }),
    )


@admin.register(ReviewRule)
class ReviewRuleAdmin(admin.ModelAdmin):
    list_display = ['name', 'rule_type', 'is_active', 'priority', 'created_at']
    list_filter = ['rule_type', 'is_active', 'created_at']
    search_fields = ['name']
    list_editable = ['is_active', 'priority']

