#!/bin/bash
# scripts/fix_django_proxy.sh

echo "🔧 修复Django反向代理配置..."
cd ~/JigTool-Production

# 1. 备份原配置
echo "1. 备份原配置..."
cp .env .env.backup.$(date +%Y%m%d_%H%M%S)
cp docker-compose.yml docker-compose.yml.backup.$(date +%Y%m%d_%H%M%S)

# 2. 更新.env文件
echo "2. 更新.env文件..."
# 确保ALLOWED_HOSTS设置
if ! grep -q "ALLOWED_HOSTS=" .env; then
    echo "ALLOWED_HOSTS=*" >> .env
else
    sed -i '' 's/ALLOWED_HOSTS=.*/ALLOWED_HOSTS=*/' .env
fi

# 添加CSRF信任配置
if ! grep -q "CSRF_TRUSTED_ORIGINS=" .env; then
    echo 'CSRF_TRUSTED_ORIGINS=["http://localhost","http://127.0.0.1","http://10.10.3.76:8000","http://192.168.15.60:8000"]' >> .env
fi

# 添加代理配置
if ! grep -q "USE_X_FORWARDED_HOST=" .env; then
    echo "USE_X_FORWARDED_HOST=True" >> .env
fi

# 3. 创建代理配置文件
echo "3. 创建代理配置文件..."
cat > proxy_settings.py << 'EOF'
"""
JigTool Nginx反向代理专用配置
"""
import os
from pathlib import Path

# Build paths inside the project like this: BASE_DIR / 'subdir'.
BASE_DIR = Path(__file__).resolve().parent.parent

# SECURITY WARNING: keep the secret key used in production secret!
SECRET_KEY = os.getenv('SECRET_KEY', 'django-insecure-fallback-key')

# SECURITY WARNING: don't run with debug turned on in production!
DEBUG = os.getenv('DEBUG', 'False') == 'True'

# 允许所有主机 - 生产环境请限制为具体域名/IP
ALLOWED_HOSTS = ['*']

# CSRF信任设置
CSRF_TRUSTED_ORIGINS = [
    'http://localhost',
    'http://127.0.0.1',
    'http://0.0.0.0',
    'http://10.10.3.76',
    'http://192.168.15.60',
]

# 添加常见局域网IP
import socket
try:
    hostname = socket.gethostname()
    local_ip = socket.gethostbyname(hostname)
    CSRF_TRUSTED_ORIGINS.append(f'http://{local_ip}')
    CSRF_TRUSTED_ORIGINS.append(f'http://{local_ip}:80')
    print(f"✅ 添加本地IP到CSRF信任: {local_ip}")
except Exception as e:
    print(f"⚠️ 无法获取本地IP: {e}")

# 反向代理支持
USE_X_FORWARDED_HOST = True
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')

# Application definition
INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    # 你的应用
    'apps.core',
]

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'jigtool.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [BASE_DIR / 'templates'],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'jigtool.wsgi.application'

# Database
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.postgresql',
        'NAME': os.getenv('DB_NAME', 'jigtool'),
        'USER': os.getenv('DB_USER', 'jiguser'),
        'PASSWORD': os.getenv('DB_PASSWORD', 'jigpassword'),
        'HOST': os.getenv('DB_HOST', 'db'),
        'PORT': os.getenv('DB_PORT', '5432'),
    }
}

# Password validation
AUTH_PASSWORD_VALIDATORS = [
    {
        'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator',
    },
]

# Internationalization
LANGUAGE_CODE = 'en-us'
TIME_ZONE = 'UTC'
USE_I18N = True
USE_TZ = True

# Static files (CSS, JavaScript, Images)
STATIC_URL = '/static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'

MEDIA_URL = '/media/'
MEDIA_ROOT = BASE_DIR / 'media'

# Default primary key field type
DEFAULT_AUTO_FIELD = 'django.db.backends.BigAutoField'

print(f"✅ 使用代理配置，DEBUG={DEBUG}, ALLOWED_HOSTS={ALLOWED_HOSTS}")
EOF

# 4. 修改docker-compose.yml使用新配置
echo "4. 修改docker-compose.yml..."
# 备份原wsgi.py
if [ -f "jigtool/wsgi.py" ]; then
    cp jigtool/wsgi.py jigtool/wsgi.py.backup
fi

# 修改wsgi.py使用新配置
cat > jigtool/wsgi.py << 'EOF'
"""
WSGI config for jigtool project.

It exposes the WSGI callable as a module-level variable named ``application``.
"""
import os
from django.core.wsgi import get_wsgi_application

# 使用代理配置
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'jigtool.proxy_settings')

application = get_wsgi_application()
EOF

# 5. 重启服务
echo "5. 重启服务..."
docker-compose down
docker-compose up -d --build

# 6. 测试
echo "6. 测试配置..."
sleep 10
echo "测试本地访问:"
curl -s -o /dev/null -w "HTTP状态码: %{http_code}\n" http://localhost:8000

IP=$(ipconfig getifaddr en0 2>/dev/null || echo "127.0.0.1")
echo ""
echo "测试局域网访问 ($IP):"
curl -s -o /dev/null -w "HTTP状态码: %{http_code}\n" http://$IP:8000

echo ""
echo "✅ 配置完成！"
echo "🌐 访问地址: http://$IP:8000"
echo "📋 如果仍有问题，请检查Nginx配置是否指向正确的端口"
