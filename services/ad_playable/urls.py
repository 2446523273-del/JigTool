from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import AdPlayableTaskViewSet, PlayableConfigViewSet

router = DefaultRouter()
router.register(r'tasks', AdPlayableTaskViewSet, basename='ad-playable-task')
router.register(r'configs', PlayableConfigViewSet, basename='playable-config')

urlpatterns = [
    path('', include(router.urls)),
]

