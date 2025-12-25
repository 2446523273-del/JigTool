#!/bin/bash
# scripts/setup_nginx_proxy.sh

echo "🚀 设置Nginx反向代理..."
echo "================================"

# 1. 安装Nginx
echo "1. 安装Nginx..."
brew install nginx

# 2. 创建配置目录
echo "2. 创建配置目录..."
sudo mkdir -p /usr/local/etc/nginx/servers

# 3. 备份原始配置
echo "3. 备份原始配置..."
sudo cp /usr/local/etc/nginx/nginx.conf /usr/local/etc/nginx/nginx.conf.backup

# 4. 创建JigTool专用配置
echo "4. 创建JigTool配置..."
sudo tee /usr/local/etc/nginx/servers/jigtool.conf << 'EOF'
server {
    listen 80;
    server_name _;

    # 静态文件
    location /static/ {
        alias /Users/$(whoami)/JigTool-Production/staticfiles/;
        expires 30d;
    }

    location /media/ {
        alias /Users/$(whoami)/JigTool-Production/media/;
        expires 7d;
    }

    # 动态请求
    location / {
        proxy_pass http://10.10.3.76:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
EOF

# 5. 修改主配置文件，包含servers目录
echo "5. 配置主nginx.conf..."
sudo tee /usr/local/etc/nginx/nginx.conf << 'EOF'
worker_processes  1;

events {
    worker_connections  1024;
}

http {
    include       mime.types;
    default_type  application/octet-stream;

    # 包含所有server配置
    include servers/*.conf;

    sendfile        on;
    keepalive_timeout  65;
}
EOF

# 6. 启动Nginx
echo "6. 启动Nginx服务..."
sudo brew services restart nginx

# 7. 检查状态
echo "7. 检查Nginx状态..."
sudo brew services list | grep nginx

# 8. 测试配置
echo "8. 测试Nginx配置..."
sudo nginx -t

# 9. 获取IP地址
IP=$(ipconfig getifaddr en0)
echo ""
echo "✅ 反向代理设置完成！"
echo ""
echo "🌐 访问地址："
echo "   http://$IP"
echo "   http://$IP/admin"
echo ""
echo "📋 配置说明："
echo "   1. Nginx监听80端口"
echo "   2. 静态文件由Nginx直接提供"
echo "   3. 动态请求转发给Django (127.0.0.1:8000)"
echo "   4. 无需修改Docker/Django配置"