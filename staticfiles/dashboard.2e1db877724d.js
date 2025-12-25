// 仪表盘JavaScript逻辑

document.addEventListener('DOMContentLoaded', function() {
    // 加载用户信息
    loadUserInfo();
    
    // 更新当前时间
    updateCurrentTime();
    setInterval(updateCurrentTime, 1000);
    
    // 加载工具列表
    loadTools();
    
    // 初始化提醒功能
    initNotification();
});

// 加载用户信息
function loadUserInfo() {
    // 从localStorage获取用户信息
    const username = localStorage.getItem('username');
    const userRole = localStorage.getItem('userRole');
    const isSuperUser = localStorage.getItem('isSuperUser') === 'true';
    
    if (username) {
        const usernameElement = document.getElementById('username');
        if (usernameElement) {
            usernameElement.textContent = username;
        }
        const welcomeUsernameElement = document.getElementById('welcome-username');
        if (welcomeUsernameElement) {
            welcomeUsernameElement.textContent = username;
        }
    }
    
    // 控制通知图标的显示 - 所有管理员都能看到通知图标
    const notificationContainer = document.getElementById('notification-container');
    if (notificationContainer) {
        notificationContainer.style.display = 'block';
    }
    
    // 如果是超级管理员，添加权限管理选项到下拉菜单
    if (isSuperUser) {
        const userMenu = document.querySelector('.dropdown-menu');
    }
}

// 更新当前时间
function updateCurrentTime() {
    const now = new Date();
    const options = {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        weekday: 'long'
    };
    const timeString = now.toLocaleDateString('zh-CN', options);
    document.getElementById('current-time').textContent = timeString;
}

// 加载工具列表
async function loadTools() {
    // 定义所有可用工具
    const allTools = {
        'level': {
            id: 'level',
            name: '关卡编辑器',
            description: '创建、编辑和管理游戏关卡',
            icon: 'fas fa-puzzle-piece',
            url: '/level-editor/',
            cardClass: 'level'
        }
        // 可以在这里添加更多工具
    };
    
    try {
        // 获取当前用户信息
        const username = localStorage.getItem('username');
        const isSuperUser = localStorage.getItem('isSuperUser') === 'true';
        
        let userTools = [];
        
        if (isSuperUser) {
            // 超级管理员可以使用所有工具
            userTools = Object.values(allTools);
        } else {
            // 普通管理员根据权限使用工具
            // 获取当前用户的工具权限
            // 首先获取当前用户信息，以获取用户ID
            const userInfoResponse = await fetch('/api/auth/me/', {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('accessToken')}`
                }
            });
            
            if (userInfoResponse.ok) {
                const userInfo = await userInfoResponse.json();
                const userId = userInfo.id;
                
                // 使用用户ID获取工具权限
                const permissionsResponse = await fetch(`/api/tool-permissions/?user=${userId}`, {
                    headers: {
                        'Authorization': `Bearer ${localStorage.getItem('accessToken')}`
                    }
                });
                
                if (permissionsResponse.ok) {
                    const permissionsData = await permissionsResponse.json();
                    const permissions = Array.isArray(permissionsData) ? permissionsData : permissionsData.results || [];
                    
                    // 根据权限生成用户可用工具列表
                    userTools = permissions
                        .filter(permission => permission.can_access)
                        .map(permission => allTools[permission.tool_name])
                        .filter(tool => tool); // 过滤掉不存在的工具
                } else {
                    console.error('获取工具权限失败:', permissionsResponse.status);
                    userTools = [];
                }
            } else {
                console.error('获取用户信息失败:', userInfoResponse.status);
                userTools = [];
            }
        }
        
        // 渲染工具卡片
        renderTools(userTools);
    } catch (error) {
        console.error('加载工具列表时出错:', error);
        // 出错时显示空列表
        renderTools([]);
    }
}

// 渲染工具卡片
function renderTools(tools) {
    // 检查tools-grid元素是否存在
    const toolsGrid = document.getElementById('tools-grid');
    
    if (!toolsGrid) {
        console.error('未找到tools-grid元素');
        return;
    }
    
    toolsGrid.innerHTML = '';
    
    tools.forEach(tool => {
        const toolCard = document.createElement('div');
        toolCard.className = `tool-card ${tool.cardClass}`;
        
        toolCard.innerHTML = `
            <div class="tool-icon text-primary">
                <i class="${tool.icon}"></i>
            </div>
            <h3>${tool.name}</h3>
            <p>${tool.description}</p>
            <a href="${tool.url}" class="btn btn-primary btn-block">
                <i class="fas fa-play-circle"></i>
                进入工具
            </a>
        `;
        
        toolsGrid.appendChild(toolCard);
    });
}

// 退出登录
function logout() {
    if (confirm('确定要退出登录吗？')) {
        // 清除localStorage
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        localStorage.removeItem('username');
        localStorage.removeItem('userRole');
        
        // 重定向到登录页面
        window.location.href = '/login/';
    }
}

// 初始化提醒功能
function initNotification() {
    // 检查是否为超级管理员
    const isSuperUser = localStorage.getItem('isSuperUser') === 'true';
    
    // 获取元素
    const notificationBtn = document.getElementById('notification-btn');
    const notificationModal = document.getElementById('notification-modal');
    const closeNotificationModalBtn = document.getElementById('close-notification-modal');
    const notificationBadge = document.getElementById('notification-badge');
    const clearNotificationsBtn = document.getElementById('clear-notifications');
    
    // 打开提醒弹窗 - 添加null检查
    if (notificationBtn) {
        notificationBtn.addEventListener('click', function() {
            if (notificationModal) {
                notificationModal.style.display = 'block';
                // 打开弹窗时获取最新提交记录
                fetchSubmissions();
                // 打开弹窗时更新通知徽章
                updateNotificationBadge();
            }
        });
    }
    
    // 关闭提醒弹窗 - 添加null检查
    if (closeNotificationModalBtn) {
        closeNotificationModalBtn.addEventListener('click', function() {
            if (notificationModal) {
                notificationModal.style.display = 'none';
            }
        });
    }
    
    // 点击弹窗外部关闭
    window.addEventListener('click', function(event) {
        if (event.target === notificationModal) {
            notificationModal.style.display = 'none';
        }
    });
    
    // 刷新提交记录 - 添加null检查
    if (clearNotificationsBtn) {
        clearNotificationsBtn.addEventListener('click', function() {
            refreshSubmissions();
        });
    }
    
    // 页面加载时获取通知数量，用于更新红点
    fetchNotificationCount();
}

// 获取提交记录数量（用于更新红点）
async function fetchNotificationCount() {
    const notificationBadge = document.getElementById('notification-badge');
    
    try {
        // 使用现有的user-submissions API获取提交记录列表
        const response = await fetch('/api/level/user-submissions/', {
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('accessToken')}`,
                'X-Username': localStorage.getItem('username') || 'anonymous',
                'X-User-Role': localStorage.getItem('isSuperUser') === 'true' ? 'superadmin' : 'admin'
            }
        });
        
        if (response.ok) {
            const data = await response.json();
            const submissions = data.submissions || [];
            const submissionCount = submissions.length;
            
            // 更新红点通知
            if (notificationBadge) {
                if (submissionCount > 0) {
                    notificationBadge.style.display = 'flex';
                    notificationBadge.textContent = submissionCount;
                } else {
                    notificationBadge.style.display = 'none';
                }
            }
        }
    } catch (error) {
        console.error('获取提交记录数量失败:', error);
        // API失败时不显示红点
        if (notificationBadge) {
            notificationBadge.style.display = 'none';
        }
    }
}

// 获取提交记录列表
async function fetchSubmissions() {
    const notificationList = document.getElementById('notification-list');
    
    if (!notificationList) return;
    
    try {
        // 调用API获取提交记录列表
        const response = await fetch('/api/level/user-submissions/', {
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('accessToken')}`,
                'X-Username': localStorage.getItem('username') || 'anonymous',
                'X-User-Role': localStorage.getItem('isSuperUser') === 'true' ? 'superadmin' : 'admin'
            }
        });
        
        if (response.ok) {
            const data = await response.json();
            const submissions = data.submissions || [];
            renderSubmissions(submissions);
        } else {
            // API返回错误
            console.error('API返回错误');
            notificationList.innerHTML = `
                <div style="text-align: center; color: #8c8c8c; padding: 20px;">
                    <i class="fas fa-exclamation-circle" style="font-size: 24px; margin-bottom: 10px; display: block;"></i>
                    <p>加载失败，请稍后重试</p>
                </div>
            `;
        }
    } catch (error) {
        console.error('获取提交记录失败:', error);
        // 网络错误
        notificationList.innerHTML = `
            <div style="text-align: center; color: #8c8c8c; padding: 20px;">
                <i class="fas fa-exclamation-circle" style="font-size: 24px; margin-bottom: 10px; display: block;"></i>
                <p>网络错误，请检查连接</p>
            </div>
        `;
    }
}

// 渲染提交记录列表
function renderSubmissions(submissions) {
    const notificationList = document.getElementById('notification-list');
    
    if (!notificationList) return;
    
    if (!submissions || submissions.length === 0) {
        notificationList.innerHTML = `
            <div style="text-align: center; color: #8c8c8c; padding: 20px;">
                <i class="fas fa-file-alt" style="font-size: 24px; margin-bottom: 10px; display: block;"></i>
                <p>暂无提交记录</p>
            </div>
        `;
        return;
    }
    
    // 获取当前用户信息
    const isSuperUser = localStorage.getItem('isSuperUser') === 'true';
    
    // 渲染提交记录列表
    notificationList.innerHTML = submissions.map(submission => {
        // 根据审核状态显示不同的标签样式
        let statusClass = '';
        let statusText = '';
        
        switch (submission.review_status) {
            case 'pending':
                statusClass = 'badge-warning';
                statusText = '待审核';
                break;
            case 'approved':
                statusClass = 'badge-success';
                statusText = '已批准';
                break;
            case 'rejected':
                statusClass = 'badge-danger';
                statusText = '已拒绝';
                break;
            case 'returned':
                statusClass = 'badge-info';
                statusText = '已退回';
                break;
            default:
                statusClass = 'badge-secondary';
                statusText = submission.review_status;
        }
        
        return `
            <div class="notification-item" style="padding: 16px; border-bottom: 1px solid #f0f0f0; margin-bottom: 12px; background-color: #fff;">
                <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px;">
                    <div style="flex: 1;">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                            <h4 style="margin: 0; font-size: 16px; color: #333;">${submission.json_name}</h4>
                            <span class="badge ${statusClass}" style="margin-left: 12px;">${statusText}</span>
                        </div>
                        <p style="margin: 4px 0 0 0; color: #666; font-size: 14px;">提交人：${submission.created_by || '匿名用户'}</p>
                        ${submission.rejection_reason ? `<p style="margin: 4px 0 0 0; color: #ff6b6b; font-size: 14px;">审核意见：${submission.rejection_reason}</p>` : ''}
                        <p style="margin: 8px 0 0 0; color: #999; font-size: 12px;">提交时间：${formatDate(submission.created_at)}</p>
                    </div>
                    ${isSuperUser ? `<button class="btn btn-primary" style="padding: 6px 12px; font-size: 14px; margin-left: 16px;" onclick="goToReviewPage('${submission.task_id}')">查看详情</button>` : ''}
                </div>
            </div>
        `;
    }).join('');
}

// 格式化日期
function formatDate(dateString) {
    const date = new Date(dateString);
    return date.toLocaleString('zh-CN', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
    });
}

// 更新通知徽章
async function updateNotificationBadge() {
    // 徽章状态由fetchNotificationCount函数管理，这里不需要额外操作
}

// 刷新提交记录列表
async function refreshSubmissions() {
    // 刷新提交记录列表
    fetchSubmissions();
}

// 跳转到审核页面
function goToReviewPage(taskId) {
    // 关闭提醒弹窗
    const notificationModal = document.getElementById('notification-modal');
    notificationModal.style.display = 'none';
    
    // 跳转到审核页面，带上任务ID
    window.location.href = `/admin/review/?task_id=${taskId}`;
}



