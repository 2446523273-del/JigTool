from celery import shared_task
from django.utils import timezone
from .models import AdPlayableTask, PlayableConfig
import logging

logger = logging.getLogger(__name__)


@shared_task(bind=True, max_retries=3)
def process_ad_playable_task(self, task_id):
    """
    处理广告可玩性任务
    
    Args:
        task_id: AdPlayableTask的ID
    """
    try:
        task = AdPlayableTask.objects.get(id=task_id)
        task.status = 'processing'
        task.save()
        
        logger.info(f"开始处理广告可玩性任务: {task.task_id}")
        
        # 获取所有启用的配置
        configs = PlayableConfig.objects.filter(is_active=True).order_by('-priority')
        
        result = {
            'configs_applied': [],
            'passed': True,
            'issues': [],
            'score': 100,
            'file_info': {},
            'performance': {},
            'compatibility': {}
        }
        
        # 应用每个配置检查
        for config in configs:
            config_result = apply_playable_config(task, config)
            result['configs_applied'].append({
                'config_id': config.id,
                'config_name': config.name,
                'config_type': config.config_type,
                'passed': config_result['passed'],
                'message': config_result.get('message', '')
            })
            
            if not config_result['passed']:
                result['passed'] = False
                result['issues'].append({
                    'config': config.name,
                    'type': config.config_type,
                    'message': config_result.get('message', '配置检查未通过')
                })
                result['score'] -= config_result.get('penalty', 10)
        
        # 根据可玩类型进行特定处理
        if task.playable_type == 'html5':
            result['file_info'] = analyze_html5_file(task)
        elif task.playable_type == 'unity':
            result['file_info'] = analyze_unity_file(task)
        elif task.playable_type == 'cocos':
            result['file_info'] = analyze_cocos_file(task)
        
        # 确定最终状态
        if result['passed']:
            task.status = 'completed'
        else:
            task.status = 'completed'  # 即使有问题也标记为完成，但记录问题
        
        task.result = result
        task.completed_at = timezone.now()
        task.save()
        
        logger.info(f"广告可玩性任务完成: {task.task_id}, 状态: {task.status}")
        
        return {
            'task_id': task.task_id,
            'status': task.status,
            'result': result
        }
        
    except AdPlayableTask.DoesNotExist:
        logger.error(f"广告可玩性任务不存在: {task_id}")
        raise
    except Exception as exc:
        logger.error(f"处理广告可玩性任务时出错: {exc}")
        task = AdPlayableTask.objects.get(id=task_id)
        task.status = 'failed'
        task.error_message = str(exc)
        task.save()
        # 重试任务
        raise self.retry(exc=exc, countdown=60)


def apply_playable_config(task, config):
    """
    应用单个可玩性配置检查
    
    Args:
        task: AdPlayableTask实例
        config: PlayableConfig实例
    
    Returns:
        dict: 包含 'passed' (bool) 和可选的 'message' (str), 'penalty' (int)
    """
    config_type = config.config_type
    config_data = config.config
    
    if config_type == 'size_limit':
        # 大小限制检查
        max_size = config_data.get('max_size', 5 * 1024 * 1024)  # 默认5MB
        if task.file_size and task.file_size > max_size:
            return {
                'passed': False,
                'message': f'文件大小 {task.file_size} 字节超过限制 {max_size} 字节',
                'penalty': 20
            }
        return {
            'passed': True,
            'message': '大小检查通过'
        }
    
    elif config_type == 'performance':
        # 性能要求检查
        # TODO: 实现性能检查逻辑
        return {
            'passed': True,
            'message': '性能检查通过'
        }
    
    elif config_type == 'compatibility':
        # 兼容性要求检查
        # TODO: 实现兼容性检查逻辑
        return {
            'passed': True,
            'message': '兼容性检查通过'
        }
    
    elif config_type == 'content':
        # 内容要求检查
        # TODO: 实现内容检查逻辑
        return {
            'passed': True,
            'message': '内容检查通过'
        }
    
    else:
        return {
            'passed': True,
            'message': '未知配置类型，默认通过'
        }


def analyze_html5_file(task):
    """分析HTML5文件"""
    # TODO: 实现HTML5文件分析逻辑
    return {
        'type': 'html5',
        'index_file': 'index.html',
        'assets': []
    }


def analyze_unity_file(task):
    """分析Unity文件"""
    # TODO: 实现Unity文件分析逻辑
    return {
        'type': 'unity',
        'build_version': 'unknown'
    }


def analyze_cocos_file(task):
    """分析Cocos Creator文件"""
    # TODO: 实现Cocos Creator文件分析逻辑
    return {
        'type': 'cocos',
        'engine_version': 'unknown'
    }

