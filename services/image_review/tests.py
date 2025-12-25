from django.test import TestCase
from django.utils import timezone
from .models import ImageReviewTask, ReviewRule
from .tasks import process_image_review_task


class ImageReviewTaskModelTest(TestCase):
    """图片评审任务模型测试"""
    
    def test_create_task(self):
        """测试创建任务"""
        task = ImageReviewTask.objects.create(
            task_id='test-task-001',
            image_path='/test/image.jpg',
            status='pending'
        )
        self.assertEqual(task.status, 'pending')
        self.assertIsNotNone(task.created_at)


class ReviewRuleModelTest(TestCase):
    """评审规则模型测试"""
    
    def test_create_rule(self):
        """测试创建规则"""
        rule = ReviewRule.objects.create(
            name='测试规则',
            rule_type='content',
            config={'threshold': 0.8},
            is_active=True
        )
        self.assertEqual(rule.name, '测试规则')
        self.assertTrue(rule.is_active)

