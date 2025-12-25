from django.test import TestCase
from django.utils import timezone
from .models import AdPlayableTask, PlayableConfig
from .tasks import process_ad_playable_task


class AdPlayableTaskModelTest(TestCase):
    """广告可玩性任务模型测试"""
    
    def test_create_task(self):
        """测试创建任务"""
        task = AdPlayableTask.objects.create(
            task_id='test-task-001',
            ad_name='测试广告',
            playable_type='html5',
            file_path='/test/ad.html',
            status='pending'
        )
        self.assertEqual(task.status, 'pending')
        self.assertEqual(task.playable_type, 'html5')
        self.assertIsNotNone(task.created_at)


class PlayableConfigModelTest(TestCase):
    """可玩性配置模型测试"""
    
    def test_create_config(self):
        """测试创建配置"""
        config = PlayableConfig.objects.create(
            name='大小限制',
            config_type='size_limit',
            config={'max_size': 5 * 1024 * 1024},
            is_active=True
        )
        self.assertEqual(config.name, '大小限制')
        self.assertTrue(config.is_active)

