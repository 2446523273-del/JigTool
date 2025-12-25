// 导航Tab管理模块
// 用于处理页面的Tab导航逻辑和权限控制

// 初始化导航Tab
function initNavigationTabs() {
    // 设置当前用户名
    const username = localStorage.getItem('username') || '管理员';
    const usernameElement = document.getElementById('navbar-username');
    if (usernameElement) {
        usernameElement.textContent = username;
    }
    
    // 检查用户角色
    const isSuperUser = localStorage.getItem('isSuperUser') === 'true';
    
    // 根据用户角色显示/隐藏Tab
    const reviewCenterTab = document.getElementById('review-center-tab');
    const userManagementTab = document.getElementById('user-management-tab');
    
    if (isSuperUser) {
        if (reviewCenterTab) {
            reviewCenterTab.style.display = 'block';
        }
        if (userManagementTab) {
            userManagementTab.style.display = 'block';
        }
    } else {
        if (reviewCenterTab) {
            reviewCenterTab.style.display = 'none';
        }
        if (userManagementTab) {
            userManagementTab.style.display = 'none';
        }
    }
    
    // 设置当前页面的Tab为激活状态
    const currentPath = window.location.pathname;
    const navLinks = document.querySelectorAll('.nav-link');
    
    navLinks.forEach(link => {
        const linkPath = new URL(link.href).pathname;
        // 处理根路径情况
        if ((currentPath === '/' && linkPath === '/dashboard/') || currentPath === linkPath) {
            link.classList.add('active');
        }
    });
}

// 退出登录
function logout() {
    // 清除本地存储的用户信息
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('username');
    localStorage.removeItem('userRole');
    localStorage.removeItem('isSuperUser');
    
    // 跳转到登录页面
    window.location.href = '/login/';
}

// 禁止右键菜单
function disableContextMenu() {
    document.addEventListener('contextmenu', function(e) {
        e.preventDefault();
    });
}

// 页面加载时初始化导航和禁止右键菜单
function initApp() {
    initNavigationTabs();
    disableContextMenu();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
} else {
    initApp();
}