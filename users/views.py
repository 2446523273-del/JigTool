from rest_framework import viewsets, status, permissions
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.response import Response
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView
from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.models import User as DefaultUser
from .models import ToolPermission, JsonSubmission, SystemLog
from .serializers import (
    UserSerializer, UserCreateSerializer, UserUpdateSerializer,
    ToolPermissionSerializer, JsonSubmissionSerializer,
    SystemLogSerializer, LoginSerializer, TokenSerializer
)
from django.utils import timezone

# 获取用户模型
User = get_user_model()


class CustomTokenObtainPairView(TokenObtainPairView):
    """自定义Token获取视图"""
    serializer_class = LoginSerializer
    
    def post(self, request, *args, **kwargs):
        """处理登录请求"""
        email = request.data.get('email')
        password = request.data.get('password')
        
        # 验证用户
        from django.contrib.auth.models import User
        user = None
        
        # 尝试通过用户名或邮箱查找用户
        try:
            # 先尝试作为用户名查找
            user = User.objects.get(username=email)
        except User.DoesNotExist:
            try:
                # 如果失败，再尝试作为邮箱查找
                user = User.objects.get(email=email)
            except User.DoesNotExist:
                pass
        
        # 验证密码
        if user:
            user = authenticate(request, username=user.username, password=password)
        
        if user is not None:
            # 生成令牌
            refresh = RefreshToken.for_user(user)
            
            # 记录登录日志
            try:
                SystemLog.objects.create(
                    user=user,
                    action_type='login',
                    target_type='user',
                    target_id=user.username,
                    description=f'用户 {user.username} 登录成功',
                    ip_address=request.META.get('REMOTE_ADDR'),
                    user_agent=request.META.get('HTTP_USER_AGENT')
                )
            except Exception as log_error:
                import logging
                logger = logging.getLogger(__name__)
                logger.error(f'记录用户登录成功日志失败: {str(log_error)}')
            
            return Response({
                'access': str(refresh.access_token),
                'refresh': str(refresh),
                'user': UserSerializer(user).data
            })
        else:
            # 记录失败登录日志
            try:
                SystemLog.objects.create(
                    action_type='login',
                    target_type='user',
                    target_id=email,
                    description=f'登录失败：用户 {email} 密码错误',
                    ip_address=request.META.get('REMOTE_ADDR'),
                    user_agent=request.META.get('HTTP_USER_AGENT')
                )
            except Exception as log_error:
                import logging
                logger = logging.getLogger(__name__)
                logger.error(f'记录用户登录失败日志失败: {str(log_error)}')
            
            return Response({
                'detail': '邮箱或密码错误'
            }, status=status.HTTP_401_UNAUTHORIZED)


@api_view(['POST'])
def logout(request):
    """用户登出"""
    try:
        # 记录登出日志
        if request.user.is_authenticated:
            try:
                SystemLog.objects.create(
                    user=request.user,
                    action_type='logout',
                    target_type='user',
                    target_id=request.user.username,
                    description=f'用户 {request.user.username} 登出成功',
                    ip_address=request.META.get('REMOTE_ADDR'),
                    user_agent=request.META.get('HTTP_USER_AGENT')
                )
            except Exception as log_error:
                import logging
                logger = logging.getLogger(__name__)
                logger.error(f'记录用户登出日志失败: {str(log_error)}')
        
        return Response({
            'detail': '登出成功'
        })
    except Exception as e:
        return Response({
            'detail': str(e)
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class IsSuperAdmin(permissions.BasePermission):
    """只允许超级管理员访问"""
    
    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.is_superuser


class IsToolAdmin(permissions.BasePermission):
    """只允许工具管理员访问"""
    
    def has_permission(self, request, view):
        return request.user.is_authenticated and not request.user.is_superuser


class UserViewSet(viewsets.ModelViewSet):
    """用户视图集"""
    queryset = User.objects.all()
    serializer_class = UserSerializer
    
    def get_permissions(self):
        """根据操作设置权限"""
        if self.action in ['create', 'list', 'retrieve', 'update', 'destroy']:
            return [IsSuperAdmin()]
        return [permissions.IsAuthenticated()]
    
    def get_serializer_class(self):
        """根据操作选择序列化器"""
        if self.action == 'create':
            return UserCreateSerializer
        elif self.action in ['update', 'partial_update']:
            return UserUpdateSerializer
        return UserSerializer
    
    def perform_create(self, serializer):
        """创建用户"""
        user = serializer.save()
        
        # 记录日志
        try:
            SystemLog.objects.create(
                user=self.request.user,
                action_type='create',
                target_type='user',
                target_id=user.username,
                description=f'用户 {user.username} 创建成功',
                ip_address=self.request.META.get('REMOTE_ADDR'),
                user_agent=self.request.META.get('HTTP_USER_AGENT')
            )
        except Exception as e:
            # 记录日志失败时，打印错误信息但不中断用户创建流程
            import logging
            logger = logging.getLogger(__name__)
            logger.error(f'记录用户创建日志失败: {str(e)}')
    
    def perform_update(self, serializer):
        """更新用户"""
        user = serializer.save()
        
        # 记录日志
        try:
            SystemLog.objects.create(
                user=self.request.user,
                action_type='update',
                target_type='user',
                target_id=user.username,
                description=f'更新用户 {user.username} 信息',
                ip_address=self.request.META.get('REMOTE_ADDR'),
                user_agent=self.request.META.get('HTTP_USER_AGENT')
            )
        except Exception as e:
            import logging
            logger = logging.getLogger(__name__)
            logger.error(f'记录用户更新日志失败: {str(e)}')
    
    def destroy(self, request, *args, **kwargs):
        """删除用户（重写以防止删除超级管理员admin）"""
        instance = self.get_object()
        
        # 防止删除超级管理员admin
        if instance.username == 'admin' or instance.email == 'admin':
            return Response(
                {'detail': '超级管理员admin无法被删除'}, 
                status=status.HTTP_400_BAD_REQUEST
            )
        
        return super().destroy(request, *args, **kwargs)
    
    def perform_destroy(self, instance):
        """删除用户"""
        username = instance.username
        instance.delete()
        
        # 记录日志
        try:
            SystemLog.objects.create(
                user=self.request.user,
                action_type='delete',
                target_type='user',
                target_id=username,
                description=f'删除用户 {username}',
                ip_address=self.request.META.get('REMOTE_ADDR'),
                user_agent=self.request.META.get('HTTP_USER_AGENT')
            )
        except Exception as e:
            import logging
            logger = logging.getLogger(__name__)
            logger.error(f'记录用户删除日志失败: {str(e)}')
    
    @action(detail=False, methods=['get'])
    def me(self, request):
        """获取当前用户信息"""
        serializer = UserSerializer(request.user)
        return Response(serializer.data)


class ToolPermissionViewSet(viewsets.ModelViewSet):
    """工具权限视图集"""
    queryset = ToolPermission.objects.all()
    serializer_class = ToolPermissionSerializer
    
    def get_permissions(self):
        """根据操作设置权限"""
        if self.action in ['create', 'update', 'partial_update', 'destroy']:
            return [IsSuperAdmin()]
        elif self.action in ['list', 'retrieve']:
            return [permissions.IsAuthenticated()]
        return [permissions.IsAuthenticated()]
    
    def get_queryset(self):
        """根据过滤条件获取工具权限"""
        user = self.request.user
        queryset = ToolPermission.objects.all()
        
        # 支持按用户ID过滤
        user_id = self.request.query_params.get('user')
        if user_id:
            # 普通用户只能查看自己的权限
            if not user.is_superuser and str(user.id) != user_id:
                return ToolPermission.objects.none()
            queryset = queryset.filter(user=user_id)
        elif not user.is_superuser:
            # 普通用户只能查看自己的权限
            queryset = queryset.filter(user=user)
        
        return queryset
    
    def perform_create(self, serializer):
        """分配工具权限"""
        permission = serializer.save(assigned_by=self.request.user)
        
        # 记录日志
        SystemLog.objects.create(
            user=self.request.user,
            action_type='create',
            target_type='tool_permission',
            target_id=str(permission.id),
            description=f'为用户 {permission.user.email} 分配 {permission.tool_name} 工具权限',
            ip_address=self.request.META.get('REMOTE_ADDR'),
            user_agent=self.request.META.get('HTTP_USER_AGENT')
        )
    
    def perform_update(self, serializer):
        """更新工具权限"""
        permission = serializer.save()
        
        # 记录日志
        SystemLog.objects.create(
            user=self.request.user,
            action_type='update',
            target_type='tool_permission',
            target_id=str(permission.id),
            description=f'更新用户 {permission.user.email} 的 {permission.tool_name} 工具权限',
            ip_address=self.request.META.get('REMOTE_ADDR'),
            user_agent=self.request.META.get('HTTP_USER_AGENT')
        )
    
    def perform_destroy(self, instance):
        """删除工具权限"""
        user_email = instance.user.email
        tool_name = instance.tool_name
        instance.delete()
        
        # 记录日志
        SystemLog.objects.create(
            user=self.request.user,
            action_type='delete',
            target_type='tool_permission',
            target_id=str(instance.id),
            description=f'移除用户 {user_email} 的 {tool_name} 工具权限',
            ip_address=self.request.META.get('REMOTE_ADDR'),
            user_agent=self.request.META.get('HTTP_USER_AGENT')
        )


class JsonSubmissionViewSet(viewsets.ModelViewSet):
    """JSON文件提交视图集"""
    queryset = JsonSubmission.objects.all()
    serializer_class = JsonSubmissionSerializer
    
    def get_permissions(self):
        """根据操作设置权限"""
        if self.action == 'create':
            return [permissions.IsAuthenticated()]
        elif self.action in ['review', 'push', 'revoke']:
            return [IsSuperAdmin()]
        elif self.action in ['list', 'retrieve']:
            return [permissions.IsAuthenticated()]
        return [permissions.IsAuthenticated()]
    
    def get_queryset(self):
        """根据用户角色过滤查询集"""
        user = self.request.user
        
        if user.is_superuser:
            # 超级管理员可以查看所有提交
            return JsonSubmission.objects.all()
        else:
            # 工具管理员只能查看自己的提交
            return JsonSubmission.objects.filter(submitted_by=user)
    
    def perform_create(self, serializer):
        """提交JSON文件"""
        submission = serializer.save(submitted_by=self.request.user)
        
        # 记录日志
        SystemLog.objects.create(
            user=self.request.user,
            action_type='submit',
            target_type='json_submission',
            target_id=str(submission.id),
            description=f'提交JSON文件 {submission.file_name}',
            ip_address=self.request.META.get('REMOTE_ADDR'),
            user_agent=self.request.META.get('HTTP_USER_AGENT')
        )
    
    @action(detail=True, methods=['post'], permission_classes=[IsSuperAdmin])
    def review(self, request, pk=None):
        """审核JSON提交"""
        submission = self.get_object()
        status = request.data.get('status')
        comments = request.data.get('review_comments', '')
        
        if status not in ['approved', 'rejected']:
            return Response({
                'detail': '状态必须是 approved 或 rejected'
            }, status=status.HTTP_400_BAD_REQUEST)
        
        # 更新提交状态
        submission.status = status
        submission.reviewed_by = request.user
        submission.review_comments = comments
        submission.save()
        
        # 记录日志
        SystemLog.objects.create(
            user=self.request.user,
            action_type='review',
            target_type='json_submission',
            target_id=str(submission.id),
            description=f'审核JSON文件 {submission.file_name}，状态：{status}',
            ip_address=self.request.META.get('REMOTE_ADDR'),
            user_agent=self.request.META.get('HTTP_USER_AGENT')
        )
        
        return Response(JsonSubmissionSerializer(submission).data)
    
    @action(detail=True, methods=['post'], permission_classes=[IsSuperAdmin])
    def push(self, request, pk=None):
        """推送JSON到云端"""
        submission = self.get_object()
        
        if submission.status != 'approved':
            return Response({
                'detail': '只有已通过审核的提交才能推送'
            }, status=status.HTTP_400_BAD_REQUEST)
        
        # 更新提交状态
        submission.status = 'pushed'
        submission.pushed_by = request.user
        submission.pushed_at = timezone.now()
        submission.save()
        
        # 记录日志
        SystemLog.objects.create(
            user=self.request.user,
            action_type='push',
            target_type='json_submission',
            target_id=str(submission.id),
            description=f'推送JSON文件 {submission.file_name} 到云端',
            ip_address=self.request.META.get('REMOTE_ADDR'),
            user_agent=self.request.META.get('HTTP_USER_AGENT')
        )
        
        return Response(JsonSubmissionSerializer(submission).data)
    
    @action(detail=True, methods=['post'], permission_classes=[IsSuperAdmin])
    def revoke(self, request, pk=None):
        """撤回已推送的JSON"""
        submission = self.get_object()
        
        if submission.status != 'pushed':
            return Response({
                'detail': '只有已推送的提交才能撤回'
            }, status=status.HTTP_400_BAD_REQUEST)
        
        # 检查是否在撤回时间窗口内（例如24小时）
        time_diff = timezone.now() - submission.pushed_at
        if time_diff.total_seconds() > 24 * 3600:
            return Response({
                'detail': '已超过撤回时间窗口（24小时）'
            }, status=status.HTTP_400_BAD_REQUEST)
        
        # 更新提交状态
        submission.status = 'revoked'
        submission.save()
        
        # 记录日志
        SystemLog.objects.create(
            user=self.request.user,
            action_type='revoke',
            target_type='json_submission',
            target_id=str(submission.id),
            description=f'撤回已推送的JSON文件 {submission.file_name}',
            ip_address=self.request.META.get('REMOTE_ADDR'),
            user_agent=self.request.META.get('HTTP_USER_AGENT')
        )
        
        return Response(JsonSubmissionSerializer(submission).data)


class SystemLogViewSet(viewsets.ReadOnlyModelViewSet):
    """系统日志视图集"""
    queryset = SystemLog.objects.all()
    serializer_class = SystemLogSerializer
    permission_classes = [IsSuperAdmin]
    
    def get_queryset(self):
        """根据过滤条件获取日志"""
        queryset = SystemLog.objects.all()
        
        # 支持按操作类型过滤
        action_type = self.request.query_params.get('action_type')
        if action_type:
            queryset = queryset.filter(action_type=action_type)
        
        # 支持按用户过滤
        user_email = self.request.query_params.get('user')
        if user_email:
            queryset = queryset.filter(user__email=user_email)
        
        return queryset.order_by('-created_at')


@api_view(['GET'])
@permission_classes([IsSuperAdmin])
def get_all_submissions(request):
    """获取所有JSON提交（超级管理员）"""
    submissions = JsonSubmission.objects.all()
    serializer = JsonSubmissionSerializer(submissions, many=True)
    return Response(serializer.data)





@api_view(['GET'])
@permission_classes([IsSuperAdmin])
def get_system_log_count(request):
    """获取系统日志数量（超级管理员）"""
    count = SystemLog.objects.count()
    return Response({'count': count})
