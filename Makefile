.PHONY: help build up down restart logs migrate createsuperuser shell test clean

help:
	@echo "可用的命令:"
	@echo "  make build          - 构建Docker镜像"
	@echo "  make up             - 启动所有服务"
	@echo "  make down           - 停止所有服务"
	@echo "  make restart        - 重启所有服务"
	@echo "  make logs           - 查看服务日志"
	@echo "  make migrate        - 运行数据库迁移"
	@echo "  make createsuperuser - 创建Django超级用户"
	@echo "  make shell          - 进入Django容器shell"
	@echo "  make test           - 运行测试"
	@echo "  make clean          - 清理Docker资源"

build:
	docker-compose build

up:
	docker-compose up -d

down:
	docker-compose down

restart:
	docker-compose restart

logs:
	docker-compose logs -f

migrate:
	docker-compose exec web python manage.py migrate

makemigrations:
	docker-compose exec web python manage.py makemigrations

createsuperuser:
	docker-compose exec web python manage.py createsuperuser

shell:
	docker-compose exec web bash

test:
	docker-compose exec web python manage.py test

clean:
	docker-compose down -v
	docker system prune -f

