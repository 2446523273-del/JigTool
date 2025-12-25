from rest_framework import serializers
from django.contrib.auth.models import User
from .models import ToolPermission, JsonSubmission, SystemLog


class UserSerializer(serializers.ModelSerializer):
    """用户序列化器"""
    
    class Meta:
        model = User
        fields = [
            'id', 'username', 'email', 'first_name', 'last_name',
            'is_active', 'is_staff', 'is_superuser',
            'date_joined', 'last_login'
        ]
        read_only_fields = ['id', 'date_joined', 'last_login']


class UserCreateSerializer(serializers.ModelSerializer):
    """用户创建序列化器"""
    password = serializers.CharField(
        write_only=True,
        required=True,
        style={'input_type': 'password'}
    )
    
    class Meta:
        model = User
        fields = [
            'id', 'username', 'email', 'password', 'first_name', 'last_name',
            'is_active', 'is_staff'
        ]
        read_only_fields = ['id']
    
    def create(self, validated_data):
        """创建用户"""
        password = validated_data.pop('password')
        user = User.objects.create(**validated_data)
        user.set_password(password)
        user.save()
        return user


class UserUpdateSerializer(serializers.ModelSerializer):
    """用户更新序列化器"""
    password = serializers.CharField(
        write_only=True,
        required=False,
        style={'input_type': 'password'}
    )
    
    class Meta:
        model = User
        fields = [
            'id', 'username', 'first_name', 'last_name', 'email',
            'is_active', 'is_staff', 'is_superuser', 'password'
        ]
        read_only_fields = ['id']
    
    def update(self, instance, validated_data):
        """更新用户"""
        password = validated_data.pop('password', None)
        
        # 更新用户信息
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        
        # 更新密码（如果提供）
        if password:
            instance.set_password(password)
        
        instance.save()
        return instance


class ToolPermissionSerializer(serializers.ModelSerializer):
    """工具权限序列化器"""
    user = serializers.PrimaryKeyRelatedField(queryset=User.objects.all())
    user_email = serializers.ReadOnlyField(source='user.email')
    assigned_by_email = serializers.ReadOnlyField(source='assigned_by.email')
    
    class Meta:
        model = ToolPermission
        fields = [
            'id', 'user', 'user_email', 'tool_name',
            'can_access', 'can_edit', 'can_submit',
            'assigned_by', 'assigned_by_email', 'assigned_at'
        ]
        read_only_fields = ['id', 'assigned_at', 'user_email', 'assigned_by_email', 'assigned_by']


class JsonSubmissionSerializer(serializers.ModelSerializer):
    """JSON文件提交序列化器"""
    submitted_by_email = serializers.ReadOnlyField(source='submitted_by.email')
    reviewed_by_email = serializers.ReadOnlyField(source='reviewed_by.email')
    pushed_by_email = serializers.ReadOnlyField(source='pushed_by.email')
    
    class Meta:
        model = JsonSubmission
        fields = [
            'id', 'submitted_by', 'submitted_by_email',
            'file_name', 'file_path', 'content', 'status',
            'created_at', 'updated_at', 'reviewed_by',
            'reviewed_by_email', 'review_comments',
            'pushed_at', 'pushed_by', 'pushed_by_email'
        ]
        read_only_fields = [
            'id', 'created_at', 'updated_at',
            'submitted_by_email', 'reviewed_by_email',
            'pushed_by_email'
        ]


class SystemLogSerializer(serializers.ModelSerializer):
    """系统操作日志序列化器"""
    user_email = serializers.ReadOnlyField(source='user.email')
    
    class Meta:
        model = SystemLog
        fields = [
            'id', 'user', 'user_email', 'action_type',
            'target_type', 'target_id', 'description',
            'ip_address', 'user_agent', 'created_at'
        ]
        read_only_fields = ['id', 'created_at', 'user_email']


class LoginSerializer(serializers.Serializer):
    """登录序列化器"""
    email = serializers.EmailField(required=True)
    password = serializers.CharField(required=True, style={'input_type': 'password'})


class TokenSerializer(serializers.Serializer):
    """Token序列化器"""
    access = serializers.CharField()
    refresh = serializers.CharField()
    user = UserSerializer()



