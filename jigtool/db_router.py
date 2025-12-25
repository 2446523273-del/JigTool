"""
数据库路由配置
用于实现微服务之间的数据库隔离
"""
from django.conf import settings


class DatabaseRouter:
    """
    数据库路由，将不同app的数据路由到不同的数据库
    """
    
    # 定义app到数据库的映射
    app_db_mapping = {
        'image_review': 'image_review',
        'ad_playable': 'ad_playable',
    }
    
    def db_for_read(self, model, **hints):
        """指定读取操作使用的数据库"""
        if model._meta.app_label in self.app_db_mapping:
            return self.app_db_mapping[model._meta.app_label]
        return 'default'
    
    def db_for_write(self, model, **hints):
        """指定写入操作使用的数据库"""
        if model._meta.app_label in self.app_db_mapping:
            return self.app_db_mapping[model._meta.app_label]
        return 'default'
    
    def allow_relation(self, obj1, obj2, **hints):
        """是否允许关联操作"""
        # 允许同一数据库内的关联
        db1 = self.app_db_mapping.get(obj1._meta.app_label, 'default')
        db2 = self.app_db_mapping.get(obj2._meta.app_label, 'default')
        return db1 == db2
    
    def allow_migrate(self, db, app_label, model_name=None, **hints):
        """是否允许迁移"""
        if app_label in self.app_db_mapping:
            return db == self.app_db_mapping[app_label]
        elif db in self.app_db_mapping.values():
            return False
        return db == 'default'


