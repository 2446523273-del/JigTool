from rest_framework import serializers
from .models import Image, ImageReviewTask, ReviewRule, Tag, ImageTag


class TagSerializer(serializers.ModelSerializer):
    """标签序列化器，处理标签数据的序列化和反序列化，支持嵌套的标签树结构"""
    children = serializers.SerializerMethodField(read_only=True)
    
    class Meta:
        model = Tag
        fields = [
            'id', 'name', 'parent', 'path', 'is_group', 'is_active',
            'priority', 'created_at', 'updated_at', 'children'
        ]
        read_only_fields = ['id', 'path', 'created_at', 'updated_at']
    
    def get_children(self, obj):
        """获取子标签"""
        if obj.is_group:
            children = obj.children.filter(is_active=True)
            return TagSerializer(children, many=True).data
        return []


class ImageSerializer(serializers.ModelSerializer):
    """图片序列化器，处理图片资源的数据序列化，包括基本信息、标签关联和元数据"""
    tags = serializers.SerializerMethodField(read_only=True)
    tag_paths = serializers.SerializerMethodField(read_only=True)
    
    class Meta:
        model = Image
        fields = [
            'id', 'name', 'path', 'url', 'file_size', 'width', 'height',
            'format', 'is_used', 'upload_time', 'last_modified', 'metadata',
            'tags', 'tag_paths'
        ]
        read_only_fields = ['id', 'upload_time', 'last_modified']
    
    def get_tags(self, obj):
        """获取图片标签列表"""
        tags = obj.tags.all().select_related('tag')
        return [{
            'id': tag.tag.id,
            'name': tag.tag.name,
            'path': tag.tag.path,
            'added_at': tag.added_at
        } for tag in tags]
    
    def get_tag_paths(self, obj):
        """获取图片标签路径列表"""
        return [tag.tag.path for tag in obj.tags.all()]


class ImageReviewTaskSerializer(serializers.ModelSerializer):
    """图片评审任务序列化器，处理图片评审任务的数据序列化，包括任务状态、结果和关联图片信息"""
    
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    image_info = serializers.SerializerMethodField(read_only=True)
    
    class Meta:
        model = ImageReviewTask
        fields = [
            'id', 'task_id', 'image', 'image_path', 'image_url',
            'status', 'status_display', 'result', 'error_message',
            'created_at', 'updated_at', 'completed_at', 'metadata',
            'image_info'
        ]
        read_only_fields = ['id', 'task_id', 'created_at', 'updated_at', 'completed_at']
    
    def get_image_info(self, obj):
        """获取关联图片信息"""
        if obj.image:
            return ImageSerializer(obj.image).data
        return None


class ImageReviewTaskCreateSerializer(serializers.Serializer):
    """创建图片评审任务序列化器，用于处理图片评审任务的创建请求，支持多种图片来源"""
    
    image_path = serializers.CharField(required=False, allow_blank=True)
    image_url = serializers.URLField(required=False, allow_blank=True)
    image_id = serializers.IntegerField(required=False, allow_null=True)
    metadata = serializers.JSONField(required=False, default=dict)
    
    def validate(self, data):
        if not any([data.get('image_path'), data.get('image_url'), data.get('image_id')]):
            raise serializers.ValidationError("必须提供 image_path、image_url 或 image_id")
        return data


class ReviewRuleSerializer(serializers.ModelSerializer):
    """评审规则序列化器，处理图片评审规则的数据序列化，包括规则配置和类型信息"""
    
    rule_type_display = serializers.CharField(source='get_rule_type_display', read_only=True)
    
    class Meta:
        model = ReviewRule
        fields = [
            'id', 'name', 'rule_type', 'rule_type_display',
            'config', 'is_active', 'priority',
            'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']


class ImageTagSerializer(serializers.ModelSerializer):
    """图片标签关联序列化器，用于处理图片与标签之间的关联关系数据"""
    
    image = serializers.SlugRelatedField(slug_field='name', queryset=Image.objects.all())
    tag = serializers.SlugRelatedField(slug_field='path', queryset=Tag.objects.all())
    
    class Meta:
        model = ImageTag
        fields = ['id', 'image', 'tag', 'added_at']
        read_only_fields = ['id', 'added_at']

