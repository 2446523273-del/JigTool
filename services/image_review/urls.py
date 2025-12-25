from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import ImageReviewTaskViewSet, ReviewRuleViewSet, ImageViewSet, TagViewSet

router = DefaultRouter()
router.register(r'tasks', ImageReviewTaskViewSet, basename='image-review-task')
router.register(r'rules', ReviewRuleViewSet, basename='review-rule')
router.register(r'images', ImageViewSet, basename='image')
router.register(r'tags', TagViewSet, basename='tag')

urlpatterns = [
    path('', include(router.urls)),
]

