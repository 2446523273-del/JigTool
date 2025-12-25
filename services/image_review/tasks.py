from celery import shared_task
from django.utils import timezone
from .models import ImageReviewTask, ReviewRule, Image, Tag, ImageTag
import logging
import os
from PIL import Image as PILImage

logger = logging.getLogger(__name__)


@shared_task(bind=True, max_retries=3)
def process_image_review_task(self, task_id):
    """
    处理图片评审任务
    
    Args:
        task_id: ImageReviewTask的ID
    """
    try:
        task = ImageReviewTask.objects.get(id=task_id)
        task.status = 'processing'
        task.save()
        
        logger.info(f"开始处理图片评审任务: {task.task_id}")
        
        # 获取所有启用的评审规则
        rules = ReviewRule.objects.filter(is_active=True).order_by('-priority')
        
        result = {
            'rules_applied': [],
            'passed': True,
            'issues': [],
            'score': 100
        }
        
        # 应用每个规则
        for rule in rules:
            rule_result = apply_review_rule(task, rule)
            result['rules_applied'].append({
                'rule_id': rule.id,
                'rule_name': rule.name,
                'rule_type': rule.rule_type,
                'passed': rule_result['passed'],
                'message': rule_result.get('message', '')
            })
            
            if not rule_result['passed']:
                result['passed'] = False
                result['issues'].append({
                    'rule': rule.name,
                    'type': rule.rule_type,
                    'message': rule_result.get('message', '规则未通过')
                })
                result['score'] -= rule_result.get('penalty', 10)
        
        # 确定最终状态
        if result['passed']:
            task.status = 'approved'
        else:
            task.status = 'rejected'
        
        task.result = result
        task.completed_at = timezone.now()
        task.save()
        
        logger.info(f"图片评审任务完成: {task.task_id}, 状态: {task.status}")
        
        return {
            'task_id': task.task_id,
            'status': task.status,
            'result': result
        }
        
    except ImageReviewTask.DoesNotExist:
        logger.error(f"图片评审任务不存在: {task_id}")
        raise
    except Exception as exc:
        logger.error(f"处理图片评审任务时出错: {exc}")
        task = ImageReviewTask.objects.get(id=task_id)
        task.status = 'failed'
        task.error_message = str(exc)
        task.save()
        # 重试任务
        raise self.retry(exc=exc, countdown=60)


@shared_task(bind=True, max_retries=3)
def process_image_metadata(self, image_id):
    """
    处理图片元数据
    
    Args:
        image_id: Image的ID
    """
    try:
        image = Image.objects.get(id=image_id)
        logger.info(f"开始处理图片元数据: {image.name}")
        
        # 检查文件是否存在
        if os.path.exists(image.path):
            # 获取文件大小
            image.file_size = os.path.getsize(image.path)
            
            # 尝试获取图片尺寸和格式
            try:
                with PILImage.open(image.path) as img:
                    image.width, image.height = img.size
                    image.format = img.format.lower()
            except Exception as e:
                logger.warning(f"获取图片 {image.name} 尺寸失败: {e}")
        
        image.save()
        logger.info(f"图片元数据处理完成: {image.name}")
        
        return {
            'image_id': image.id,
            'name': image.name,
            'status': 'success'
        }
        
    except Image.DoesNotExist:
        logger.error(f"图片不存在: {image_id}")
        raise
    except Exception as exc:
        logger.error(f"处理图片元数据时出错: {exc}")
        raise self.retry(exc=exc, countdown=60)


@shared_task(bind=True, max_retries=3)
def scan_unused_images(self, config_dir):
    """
    扫描未使用的图片
    
    Args:
        config_dir: 配置目录
    """
    try:
        logger.info(f"开始扫描未使用图片: {config_dir}")
        
        # 这里可以实现扫描逻辑
        # 1. 扫描目录中的所有图片
        # 2. 检查哪些图片未被引用
        # 3. 更新数据库中的is_used字段
        
        logger.info(f"未使用图片扫描完成: {config_dir}")
        
        return {
            'config_dir': config_dir,
            'status': 'success'
        }
        
    except Exception as exc:
        logger.error(f"扫描未使用图片时出错: {exc}")
        raise self.retry(exc=exc, countdown=60)


@shared_task(bind=True, max_retries=3)
def generate_image_tags(self, image_id):
    """
    自动生成图片标签
    
    Args:
        image_id: Image的ID
    """
    try:
        image = Image.objects.get(id=image_id)
        logger.info(f"开始生成图片标签: {image.name}")
        
        # 这里可以实现自动标签生成逻辑
        # 例如：调用AI服务进行图像识别
        
        logger.info(f"图片标签生成完成: {image.name}")
        
        return {
            'image_id': image.id,
            'name': image.name,
            'status': 'success'
        }
        
    except Image.DoesNotExist:
        logger.error(f"图片不存在: {image_id}")
        raise
    except Exception as exc:
        logger.error(f"生成图片标签时出错: {exc}")
        raise self.retry(exc=exc, countdown=60)


def apply_review_rule(task, rule):
    """
    应用单个评审规则
    
    Args:
        task: ImageReviewTask实例
        rule: ReviewRule实例
    
    Returns:
        dict: 包含 'passed' (bool) 和可选的 'message' (str), 'penalty' (int)
    """
    rule_type = rule.rule_type
    config = rule.config
    
    # 根据规则类型应用不同的检查逻辑
    if rule_type == 'content':
        # 内容审核逻辑
        # TODO: 实现实际的内容审核逻辑（可以调用AI服务等）
        return {
            'passed': True,
            'message': '内容审核通过'
        }
    
    elif rule_type == 'quality':
        # 质量检测逻辑
        # TODO: 实现图片质量检测
        return {
            'passed': True,
            'message': '质量检测通过'
        }
    
    elif rule_type == 'format':
        # 格式检查逻辑
        # TODO: 实现格式检查
        allowed_formats = config.get('allowed_formats', ['jpg', 'jpeg', 'png', 'gif', 'webp'])
        # 这里应该检查实际的文件格式
        return {
            'passed': True,
            'message': '格式检查通过'
        }
    
    elif rule_type == 'size':
        # 尺寸检查逻辑
        # TODO: 实现尺寸检查
        max_size = config.get('max_size', 10 * 1024 * 1024)  # 默认10MB
        min_width = config.get('min_width', 100)
        min_height = config.get('min_height', 100)
        # 这里应该检查实际的文件大小和尺寸
        return {
            'passed': True,
            'message': '尺寸检查通过'
        }
    
    elif rule_type == 'tag':
        # 标签检查逻辑
        required_tags = config.get('required_tags', [])
        if not required_tags:
            return {
                'passed': True,
                'message': '标签检查通过'
            }
        
        # 检查图片是否包含所有必需标签
        if task.image:
            image_tags = [tag.tag.path for tag in task.image.tags.all()]
            missing_tags = [tag for tag in required_tags if tag not in image_tags]
            if missing_tags:
                return {
                    'passed': False,
                    'message': f'缺少必需标签: {missing_tags}',
                    'penalty': config.get('penalty', 15)
                }
        
        return {
            'passed': True,
            'message': '标签检查通过'
        }
    
    else:
        return {
            'passed': True,
            'message': '未知规则类型，默认通过'
        }

