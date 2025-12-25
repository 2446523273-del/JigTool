from rest_framework import serializers
from .models import LevelTask, LevelRule, Notification


class LevelTaskSerializer(serializers.ModelSerializer):
    """关卡任务序列化器"""
    class Meta:
        model = LevelTask
        fields = '__all__'
        read_only_fields = ['id', 'task_id', 'created_at', 'updated_at', 
                           'status', 'review_status', 'reviewed_by', 'approved_by', 
                           'pushed_by', 'revoked_by', 'review_time', 'push_time', 
                           'revoke_time', 'cloud_version', 'result', 'error_message']


class LevelTaskStatusSerializer(serializers.ModelSerializer):
    """关卡任务状态序列化器"""
    class Meta:
        model = LevelTask
        fields = ['task_id', 'status', 'result', 'error_message', 'updated_at']
        read_only_fields = ['task_id', 'status', 'result', 'error_message', 'updated_at']


class LevelRuleSerializer(serializers.ModelSerializer):
    """关卡规则序列化器"""
    class Meta:
        model = LevelRule
        fields = '__all__'
        read_only_fields = ['id', 'created_at', 'updated_at']


class NotificationSerializer(serializers.ModelSerializer):
    """通知序列化器"""
    class Meta:
        model = Notification
        fields = '__all__'
        read_only_fields = ['id', 'notification_id', 'created_at']
