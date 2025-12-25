from rest_framework import serializers
from .models import AdPlayableTask, PlayableConfig


class AdPlayableTaskSerializer(serializers.ModelSerializer):
    """广告可玩性任务序列化器"""
    
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    playable_type_display = serializers.CharField(source='get_playable_type_display', read_only=True)
    
    class Meta:
        model = AdPlayableTask
        fields = [
            'id', 'task_id', 'ad_name', 'playable_type', 'playable_type_display',
            'file_path', 'file_url', 'file_size',
            'status', 'status_display', 'result', 'error_message',
            'created_at', 'updated_at', 'completed_at', 'metadata'
        ]
        read_only_fields = ['id', 'task_id', 'created_at', 'updated_at', 'completed_at']


class AdPlayableTaskCreateSerializer(serializers.Serializer):
    """创建广告可玩性任务序列化器"""
    
    ad_name = serializers.CharField(max_length=200, required=True)
    playable_type = serializers.ChoiceField(
        choices=AdPlayableTask.PLAYABLE_TYPE_CHOICES,
        default='html5',
        required=False
    )
    file_path = serializers.CharField(required=False, allow_blank=True)
    file_url = serializers.URLField(required=False, allow_blank=True)
    metadata = serializers.JSONField(required=False, default=dict)
    
    def validate(self, data):
        if not data.get('file_path') and not data.get('file_url'):
            raise serializers.ValidationError("必须提供 file_path 或 file_url")
        return data


class PlayableConfigSerializer(serializers.ModelSerializer):
    """可玩性配置序列化器"""
    
    config_type_display = serializers.CharField(source='get_config_type_display', read_only=True)
    
    class Meta:
        model = PlayableConfig
        fields = [
            'id', 'name', 'config_type', 'config_type_display',
            'config', 'is_active', 'priority',
            'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

