// 用户权限管理页面JavaScript逻辑

// 存储当前删除操作的上下文
let currentDeleteContext = {
    type: null, // 'user' 或 'group'
    id: null,   // 要删除的ID
    name: null  // 要删除的名称（可选）
};

// 统一的API调用函数，支持令牌刷新
async function apiCall(url, options = {}) {
    // 设置默认选项
    const defaultOptions = {
        headers: {
            'Authorization': `Bearer ${localStorage.getItem('accessToken')}`
        }
    };
    
    const mergedOptions = { ...defaultOptions, ...options };
    mergedOptions.headers = { ...defaultOptions.headers, ...(options.headers || {}) };
    
    try {
        // 第一次尝试调用API
        let response = await fetch(url, mergedOptions);
        
        // 如果返回401，尝试刷新令牌
        if (response.status === 401) {
            console.log('令牌过期，尝试刷新...');
            const refreshToken = localStorage.getItem('refreshToken');
            
            if (!refreshToken) {
                // 没有刷新令牌，跳转到登录页面
                console.error('没有刷新令牌，需要重新登录');
                window.location.href = '/login/';
                return null;
            }
            
            // 调用刷新令牌API
            const refreshResponse = await fetch('/api/auth/token/refresh/', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ refresh: refreshToken })
            });
            
            if (refreshResponse.ok) {
                const refreshData = await refreshResponse.json();
                // 保存新的访问令牌
                localStorage.setItem('accessToken', refreshData.access);
                
                // 更新请求头中的令牌
                mergedOptions.headers.Authorization = `Bearer ${refreshData.access}`;
                
                // 重新调用原API
                response = await fetch(url, mergedOptions);
            } else {
                // 刷新令牌失败，跳转到登录页面
                console.error('刷新令牌失败，需要重新登录');
                window.location.href = '/login/';
                return null;
            }
        }
        
        return response;
    } catch (error) {
        console.error('API调用失败:', error);
        alert('API调用失败，请稍后重试');
        return null;
    }
}

document.addEventListener('DOMContentLoaded', function() {
    // 初始化页面
    initializePage();
    
    // 绑定事件
    bindEvents();
    
    // 绑定标签页切换事件
    bindTabEvents();
    
    // 绑定确认删除按钮事件
    bindConfirmDeleteEvent();
});

// 绑定确认删除事件
function bindConfirmDeleteEvent() {
    const confirmDeleteBtn = document.getElementById('confirm-delete-btn');
    if (confirmDeleteBtn) {
        confirmDeleteBtn.addEventListener('click', function() {
            // 根据当前上下文执行删除操作
            if (currentDeleteContext.type === 'user') {
                performDeleteUser(currentDeleteContext.id);
            } else if (currentDeleteContext.type === 'group') {
                performDeleteGroup(currentDeleteContext.id);
            }
            
            // 重置上下文
            currentDeleteContext = { type: null, id: null, name: null };
            
            // 关闭模态框
            const modal = bootstrap.Modal.getInstance(document.getElementById('confirmDeleteModal'));
            if (modal) {
                modal.hide();
            }
        });
    }
}

// 显示确认删除模态框
function showConfirmDeleteModal(type, id, name = '') {
    // 设置上下文
    currentDeleteContext = { type, id, name };
    
    // 设置模态框消息
    const messageElement = document.getElementById('delete-confirm-message');
    if (messageElement) {
        if (name) {
            messageElement.textContent = `您确定要删除${type === 'user' ? '用户' : '组'} "${name}"吗？此操作不可恢复。`;
        } else {
            messageElement.textContent = `您确定要删除${type === 'user' ? '该用户' : '该组'}吗？此操作不可恢复。`;
        }
    }
    
    // 显示模态框
    const modal = new bootstrap.Modal(document.getElementById('confirmDeleteModal'));
    modal.show();
}

// 绑定标签页事件
function bindTabEvents() {
    const tabs = document.getElementById('permission-tabs');
    if (tabs) {
        tabs.addEventListener('shown.bs.tab', function(event) {
            const targetTab = event.target.getAttribute('id');
            
            // 切换操作栏
            const usersActionBar = document.getElementById('users-action-bar');
            const groupsActionBar = document.getElementById('groups-action-bar');
            
            if (targetTab === 'users-tab') {
                usersActionBar.style.display = 'flex';
                groupsActionBar.style.display = 'none';
                // 确保用户列表已加载
                loadUserList();
            } else if (targetTab === 'groups-tab') {
                usersActionBar.style.display = 'none';
                groupsActionBar.style.display = 'flex';
                // 加载组列表
                loadGroupList();
            }
        });
    }
}

function initializePage() {
    // 加载用户列表
    loadUserList();
    
    // 设置当前用户名
    const username = localStorage.getItem('username') || '管理员';
    const usernameElement = document.getElementById('username');
    if (usernameElement) {
        usernameElement.textContent = username;
    }
    

}









function bindEvents() {
    // 全选/取消全选 - 用户
    const selectAllCheckbox = document.getElementById('select-all');
    if (selectAllCheckbox) {
        selectAllCheckbox.addEventListener('change', function() {
            const checkboxes = document.querySelectorAll('.user-checkbox');
            checkboxes.forEach(checkbox => {
                checkbox.checked = this.checked;
            });
        });
    }
    
    // 全选/取消全选 - 组
    const selectAllGroupsCheckbox = document.getElementById('select-all-groups');
    if (selectAllGroupsCheckbox) {
        selectAllGroupsCheckbox.addEventListener('change', function() {
            const checkboxes = document.querySelectorAll('.group-checkbox');
            checkboxes.forEach(checkbox => {
                checkbox.checked = this.checked;
            });
        });
    }
    
    // 搜索用户
    const searchInput = document.getElementById('search-input');
    if (searchInput) {
        searchInput.addEventListener('keypress', function(e) {
            if (e.key === 'Enter') {
                searchUsers();
            }
        });
    }
    
    // 搜索组
    const groupSearchInput = document.getElementById('group-search-input');
    if (groupSearchInput) {
        groupSearchInput.addEventListener('keypress', function(e) {
            if (e.key === 'Enter') {
                searchGroups();
            }
        });
    }
    
    // 筛选器变化
    const roleFilter = document.getElementById('role-filter');
    const statusFilter = document.getElementById('status-filter');
    if (roleFilter) {
        roleFilter.addEventListener('change', searchUsers);
    }
    if (statusFilter) {
        statusFilter.addEventListener('change', searchUsers);
    }
    
    // 用户表单提交
    const addUserForm = document.getElementById('addUserForm');
    if (addUserForm) {
        addUserForm.addEventListener('submit', function(e) {
            e.preventDefault();
            saveUser();
        });
    }
    
    // 编辑用户表单提交
    const editUserForm = document.getElementById('editUserForm');
    if (editUserForm) {
        editUserForm.addEventListener('submit', function(e) {
            e.preventDefault();
            saveUser();
        });
    }
    
    // 新增组表单提交
    const addGroupForm = document.getElementById('addGroupForm');
    if (addGroupForm) {
        addGroupForm.addEventListener('submit', function(e) {
            e.preventDefault();
            saveGroup();
        });
    }
    
    // 编辑组表单提交
    const editGroupForm = document.getElementById('editGroupForm');
    if (editGroupForm) {
        editGroupForm.addEventListener('submit', function(e) {
            e.preventDefault();
            saveGroup();
        });
    }
}

async function loadUserList() {
    try {
        // 使用统一的API调用函数获取用户列表
        const response = await apiCall('/api/users/');
        
        if (!response) {
            // apiCall已经处理了错误，这里直接返回
            return;
        }
        
        if (response.ok) {
            const responseData = await response.json();
            console.log('API返回数据:', responseData);
            
            // 确保users是数组格式
            const users = Array.isArray(responseData) ? responseData : responseData.results || [];
            
            if (users.length === 0) {
                console.log('没有找到用户数据');
                renderUserList([]);
                return;
            }
            
            // 转换数据格式，适配前端展示
            const formattedUsers = await Promise.all(users.map(async user => {
                // 使用统一的API调用函数获取用户的工具权限
                const permissionsResponse = await apiCall(`/api/tool-permissions/?user=${user.id}`);
                
                let tools = [];
                if (permissionsResponse && permissionsResponse.ok) {
                    const permissionsResponseData = await permissionsResponse.json();
                    const permissions = Array.isArray(permissionsResponseData) ? permissionsResponseData : permissionsResponseData.results || [];
                    tools = permissions.map(p => p.tool_name);
                }
                
                return {
                    id: user.id,
                    username: user.username,
                    role: user.is_superuser ? 'super_admin' : 'tool_admin',
                    tools: tools,
                    last_login: user.last_login ? new Date(user.last_login).toLocaleString('zh-CN') : '从未登录',
                    status: user.is_active ? 'active' : 'inactive'
                };
            }));
            
            // 渲染用户列表
            renderUserList(formattedUsers);
        } else {
            console.error('加载用户列表失败:', response.status);
            try {
                const errorData = await response.json();
                console.error('错误详情:', errorData);
                
                // 特殊处理401错误
                if (response.status === 401) {
                    alert('登录已过期，请重新登录');
                    window.location.href = '/login/';
                    return;
                }
                
                // 处理其他错误
                if (errorData.detail) {
                    alert(`加载用户列表失败: ${errorData.detail}`);
                } else {
                    alert('加载用户列表失败，请检查权限或网络连接');
                }
            } catch (e) {
                console.error('解析错误响应失败:', e);
                alert('加载用户列表失败，请检查权限或网络连接');
            }
        }
    } catch (error) {
        console.error('加载用户列表时出错:', error);
        alert('加载用户列表时出错，请稍后重试');
    }
}

function renderUserList(users) {
    const tbody = document.getElementById('user-table-body');
    tbody.innerHTML = '';
    
    users.forEach(user => {
        const tr = document.createElement('tr');
        // 根据用户角色决定是否显示删除按钮
        let deleteButton = '';
        if (user.username.toLowerCase() !== 'admin' && user.role !== 'super_admin') {
            deleteButton = `
                <button class="btn btn-danger" onclick="deleteUser(${user.id})">
                    <i class="fas fa-trash"></i>
                </button>
            `;
        }
        
        tr.innerHTML = `
            <td>
                <input type="checkbox" class="user-checkbox" value="${user.id}">
            </td>
            <td>${user.username}</td>
            <td>
                <span class="role-tag">${user.role === 'super_admin' ? '超级管理员' : '工具管理员'}</span>
            </td>
            <td>
                <div class="tool-tags">
                    ${user.tools.map(tool => `<span class="tool-tag">${tool === 'level' ? '关卡编辑器' : tool}</span>`).join('')}
                </div>
            </td>
            <td>${user.last_login}</td>
            <td>
                <span class="status-badge ${user.status === 'active' ? 'status-active' : 'status-inactive'}">
                    ${user.status === 'active' ? '启用' : '禁用'}
                </span>
            </td>
            <td>
                <div class="btn-group btn-group-sm">
                    <button class="btn btn-primary" onclick="editUser(${user.id})">
                        <i class="fas fa-edit"></i>
                    </button>
                    ${deleteButton}
                    <button class="btn btn-secondary" onclick="viewLogs(${user.id})">
                        <i class="fas fa-history"></i>
                    </button>
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

// 搜索用户
async function searchUsers() {
    try {
        // 获取搜索条件
        const searchInput = document.getElementById('search-input');
        const roleFilter = document.getElementById('role-filter');
        const statusFilter = document.getElementById('status-filter');
        
        const searchValue = searchInput ? searchInput.value.trim() : '';
        const roleValue = roleFilter ? roleFilter.value : '';
        const statusValue = statusFilter ? statusFilter.value : '';
        
        // 构建搜索URL
        let url = '/api/users/';
        const params = new URLSearchParams();
        
        if (searchValue) {
            params.append('search', searchValue);
        }
        if (roleValue) {
            params.append('is_superuser', roleValue === 'super_admin' ? 'true' : 'false');
        }
        if (statusValue) {
            params.append('is_active', statusValue === 'active' ? 'true' : 'false');
        }
        
        if (params.toString()) {
            url += '?' + params.toString();
        }
        
        // 发送搜索请求 - 使用统一的apiCall函数
        const response = await apiCall(url);
        
        if (response && response.ok) {
            const responseData = await response.json();
            const users = Array.isArray(responseData) ? responseData : responseData.results || [];
            
            // 转换数据格式，适配前端展示
            const formattedUsers = await Promise.all(users.map(async user => {
                // 获取用户的工具权限 - 使用统一的apiCall函数
                const permissionsResponse = await apiCall(`/api/tool-permissions/?user=${user.id}`);
                
                let tools = [];
                if (permissionsResponse && permissionsResponse.ok) {
                    const permissionsResponseData = await permissionsResponse.json();
                    const permissions = Array.isArray(permissionsResponseData) ? permissionsResponseData : permissionsResponseData.results || [];
                    tools = permissions.map(p => p.tool_name);
                }
                
                return {
                    id: user.id,
                    username: user.username,
                    role: user.is_superuser ? 'super_admin' : 'tool_admin',
                    tools: tools,
                    last_login: user.last_login ? new Date(user.last_login).toLocaleString('zh-CN') : '从未登录',
                    status: user.is_active ? 'active' : 'inactive'
                };
            }));
            
            renderUserList(formattedUsers);
        } else {
            console.error('搜索用户失败:', response ? response.status : '未知错误');
            alert('搜索用户失败，请稍后重试');
        }
    } catch (error) {
        console.error('搜索用户时出错:', error);
        alert('搜索用户时出错，请稍后重试');
    }
}

// 重置过滤器
function resetFilters() {
    const searchInput = document.getElementById('search-input');
    const roleFilter = document.getElementById('role-filter');
    const statusFilter = document.getElementById('status-filter');
    
    if (searchInput) {
        searchInput.value = '';
    }
    if (roleFilter) {
        roleFilter.value = '';
    }
    if (statusFilter) {
        statusFilter.value = '';
    }
    
    // 重新加载用户列表
    loadUserList();
}

// 打开新增用户模态框
function openAddUserModal() {
    const modal = new bootstrap.Modal(document.getElementById('addUserModal'));
    modal.show();
}

// 保存用户（新增或编辑）
async function saveUser() {
    try {
        // 检查是编辑还是新增
        const editUserId = document.getElementById('edit-user-id');
        const isEdit = editUserId && editUserId.value;
        
        let username, email, password, role, status, isLevelToolChecked;
        
        if (isEdit) {
            // 编辑用户
            username = document.getElementById('edit-username').value;
            email = document.getElementById('edit-email').value;
            password = document.getElementById('edit-password').value;
            role = document.getElementById('edit-role').value;
            status = document.getElementById('edit-status').value;
            isLevelToolChecked = document.getElementById('edit-tool-level').checked;
        } else {
            // 新增用户
            username = document.getElementById('new-username').value;
            email = document.getElementById('new-email').value;
            password = document.getElementById('new-password').value;
            role = document.getElementById('new-role').value;
            status = 'active'; // 新增用户默认启用
            isLevelToolChecked = document.getElementById('tool-level').checked;
        }
        
        // 创建用户数据
        const userData = {
            username: username,
            email: email,
            is_staff: role === 'super_admin' ? true : false,
            is_superuser: role === 'super_admin' ? true : false,
            is_active: status === 'active' ? true : false
        };
        
        // 如果密码不为空，包含密码
        if (password) {
            userData.password = password;
        }
        
        // 确定请求方法和URL
        let method = 'POST';
        let url = '/api/users/';
        
        if (isEdit) {
            method = 'PUT';
            url = `/api/users/${editUserId.value}/`;
        }
        
        // 发送请求 - 使用统一的apiCall函数
        const userResponse = await apiCall(url, {
            method: method,
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(userData)
        });
        
        if (userResponse && userResponse.ok) {
            const user = await userResponse.json();
            const userId = user.id;
            
            // 处理工具权限
            try {
                // 1. 获取当前用户的工具权限 - 使用统一的apiCall函数
                const permissionsResponse = await apiCall(`/api/tool-permissions/?user=${userId}`);
                
                let existingPermission = null;
                if (permissionsResponse && permissionsResponse.ok) {
                    const permissionsResponseData = await permissionsResponse.json();
                    const permissions = Array.isArray(permissionsResponseData) ? permissionsResponseData : permissionsResponseData.results || [];
                    existingPermission = permissions.find(p => p.tool_name === 'level');
                }
                
                // 2. 根据需要添加或移除权限
                if (isLevelToolChecked && !existingPermission) {
                    // 添加权限 - 使用统一的apiCall函数
                    const permissionData = {
                        user: userId,
                        tool_name: 'level',
                        can_access: true,
                        can_edit: true,
                        can_submit: true
                    };
                    
                    const addPermissionResponse = await apiCall('/api/tool-permissions/', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify(permissionData)
                    });
                    
                    if (!addPermissionResponse || !addPermissionResponse.ok) {
                        console.error('添加工具权限失败，状态:', addPermissionResponse ? addPermissionResponse.status : '无响应');
                        if (addPermissionResponse) {
                            try {
                                const errorData = await addPermissionResponse.json();
                                console.error('错误详情:', errorData);
                            } catch (e) {
                                console.error('无法解析错误信息:', e);
                                // 尝试获取原始响应文本
                                try {
                                    const errorText = await addPermissionResponse.text();
                                    console.error('错误文本:', errorText);
                                } catch (e2) {
                                    console.error('无法获取错误文本:', e2);
                                }
                            }
                        }
                    }
                } else if (!isLevelToolChecked && existingPermission) {
                    // 移除权限 - 使用统一的apiCall函数
                    const removePermissionResponse = await apiCall(`/api/tool-permissions/${existingPermission.id}/`, {
                        method: 'DELETE'
                    });
                    
                    if (!removePermissionResponse || !removePermissionResponse.ok) {
                        console.error('移除工具权限失败');
                    }
                }
            } catch (error) {
                console.error('处理工具权限时出错:', error);
            }
            
            // 关闭模态框并刷新用户列表
            let modal;
            if (isEdit) {
                modal = bootstrap.Modal.getInstance(document.getElementById('editUserModal'));
            } else {
                modal = bootstrap.Modal.getInstance(document.getElementById('addUserModal'));
            }
            
            if (modal) {
                modal.hide();
            }
            
            loadUserList();
            
            // 重置表单
            if (!isEdit) {
                const addUserForm = document.getElementById('addUserForm');
                if (addUserForm) {
                    addUserForm.reset();
                }
            }
        } else {
            let errorMessage = '保存用户失败';
            if (userResponse) {
                try {
                    const errorData = await userResponse.json();
                    console.error('保存用户失败:', errorData);
                    
                    // 处理API返回的错误信息，只显示用户友好的错误信息
                    if (errorData.username) {
                        errorMessage = `保存用户失败: ${errorData.username[0]}`;
                    } else if (errorData.email) {
                        errorMessage = `保存用户失败: ${errorData.email[0]}`;
                    } else if (errorData.password) {
                        errorMessage = `保存用户失败: ${errorData.password[0]}`;
                    } else if (errorData.detail) {
                        errorMessage = `保存用户失败: ${errorData.detail}`;
                    } else {
                        errorMessage = '保存用户失败: 服务器错误，请稍后重试';
                    }
                } catch (e) {
                    console.error('保存用户失败，无法解析错误信息:', e);
                }
            }
            alert(errorMessage);
        }
    } catch (error) {
        console.error('保存用户时出错:', error);
        alert('保存用户时出错，请稍后重试');
    }
}



// 删除用户 - 显示确认模态框
function deleteUser(userId) {
    // 获取用户名称（如果可能）
    const userName = getUserNameById(userId);
    
    // 防止删除超级管理员admin
    if (userName.toLowerCase() === 'admin') {
        alert('超级管理员admin无法被删除');
        return;
    }
    
    // 显示确认删除模态框
    showConfirmDeleteModal('user', userId, userName);
}

// 执行删除用户操作
async function performDeleteUser(userId) {
    try {
        const response = await apiCall(`/api/users/${userId}/`, {
            method: 'DELETE'
        });
        
        if (response && response.ok) {
            // 删除成功，刷新用户列表
            loadUserList();
        } else {
            console.error('删除用户失败:', response ? response.status : '未知错误');
            alert('删除用户失败，请稍后重试');
        }
    } catch (error) {
        console.error('删除用户时出错:', error);
        alert('删除用户时出错，请稍后重试');
    }
}

// 根据用户ID获取用户名
function getUserNameById(userId) {
    // 从表格中查找用户名称
    const userRows = document.querySelectorAll('#user-table-body tr');
    for (const row of userRows) {
        const checkbox = row.querySelector('.user-checkbox');
        if (checkbox && checkbox.value == userId) {
            const usernameCell = row.querySelector('td:nth-child(2)');
            return usernameCell ? usernameCell.textContent.trim() : '';
        }
    }
    return '';
}



// 批量删除用户
async function batchDeleteUsers() {
    // 获取选中的用户ID
    const checkboxes = document.querySelectorAll('.user-checkbox:checked');
    if (checkboxes.length === 0) {
        alert('请选择要删除的用户');
        return;
    }
    
    const userIds = Array.from(checkboxes).map(cb => cb.value);
    
    if (confirm(`确定要删除选中的 ${userIds.length} 个用户吗？`)) {
        try {
            // 逐个删除用户（实际项目中应该使用批量删除API）
            let successCount = 0;
            let errorCount = 0;
            
            for (const userId of userIds) {
                try {
                    const response = await fetch(`/api/users/${userId}/`, {
                        method: 'DELETE',
                        headers: {
                            'Authorization': `Bearer ${localStorage.getItem('accessToken')}`
                        }
                    });
                    
                    if (response.ok) {
                        successCount++;
                    } else {
                        errorCount++;
                    }
                } catch (error) {
                    errorCount++;
                }
            }
            
            // 刷新用户列表
            loadUserList();
            
            // 显示结果
            alert(`批量删除完成：成功删除 ${successCount} 个用户，失败 ${errorCount} 个用户`);
        } catch (error) {
            console.error('批量删除用户时出错:', error);
            alert('批量删除用户时出错，请稍后重试');
        }
    }
}

// 组管理功能

// 加载组列表
async function loadGroupList() {
    try {
        // 暂时禁用组管理功能，直到API实现完成
        renderGroupList([]);
        console.log('组管理功能暂时禁用，等待API实现');
        
        // 以下代码保留，等待API实现后启用
        /*
        const response = await fetch('/api/groups/', {
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('accessToken')}`
            }
        });
        
        if (response.ok) {
            const groups = await response.json();
            renderGroupList(groups);
        } else {
            console.error('加载组列表失败:', response.status);
            // 不显示错误提示，避免影响用户体验
        }
        */
    } catch (error) {
        console.error('加载组列表时出错:', error);
        // 不显示错误提示，避免影响用户体验
    }
}

// 渲染组列表
function renderGroupList(groups) {
    const tbody = document.getElementById('group-table-body');
    tbody.innerHTML = '';
    
    groups.forEach(group => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>
                <input type="checkbox" class="group-checkbox" value="${group.id}">
            </td>
            <td>${group.name}</td>
            <td>${group.user_count || 0}</td>
            <td>${group.permission_count || 0}</td>
            <td>${group.created_at ? new Date(group.created_at).toLocaleString('zh-CN') : '未知'}</td>
            <td>
                <div class="btn-group btn-group-sm">
                    <button class="btn btn-primary" onclick="editGroup(${group.id})">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="btn btn-danger" onclick="deleteGroup(${group.id})">
                        <i class="fas fa-trash"></i>
                    </button>
                    <button class="btn btn-secondary" onclick="viewGroupDetail(${group.id})">
                        <i class="fas fa-eye"></i>
                    </button>
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

// 搜索组
async function searchGroups() {
    try {
        const searchInput = document.getElementById('group-search-input');
        const searchValue = searchInput ? searchInput.value.trim() : '';
        
        let url = '/api/groups/';
        if (searchValue) {
            url += `?name=${encodeURIComponent(searchValue)}`;
        }
        
        const response = await fetch(url, {
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('accessToken')}`
            }
        });
        
        if (response.ok) {
            const groups = await response.json();
            renderGroupList(groups);
        } else {
            console.error('搜索组失败:', response.status);
            alert('搜索组失败，请稍后重试');
        }
    } catch (error) {
        console.error('搜索组时出错:', error);
        alert('搜索组时出错，请稍后重试');
    }
}

// 重置组过滤器
function resetGroupFilters() {
    const searchInput = document.getElementById('group-search-input');
    if (searchInput) {
        searchInput.value = '';
    }
    
    // 重新加载组列表
    loadGroupList();
}

// 打开新增组模态框
function openAddGroupModal() {
    const modal = new bootstrap.Modal(document.getElementById('addGroupModal'));
    modal.show();
}

// 保存组（新增或编辑）
async function saveGroup() {
    try {
        // 获取表单数据
        const groupId = document.getElementById('edit-group-id')?.value;
        const groupName = document.getElementById('new-group-name')?.value || document.getElementById('edit-group-name')?.value;
        
        // 构建组数据
        const groupData = {
            name: groupName
        };
        
        // 确定请求方法和URL
        let method = 'POST';
        let url = '/api/groups/';
        
        if (groupId) {
            method = 'PUT';
            url = `/api/groups/${groupId}/`;
        }
        
        // 发送请求
        const response = await fetch(url, {
            method: method,
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('accessToken')}`
            },
            body: JSON.stringify(groupData)
        });
        
        if (response.ok) {
            // 关闭模态框
            const addModal = bootstrap.Modal.getInstance(document.getElementById('addGroupModal'));
            if (addModal) {
                addModal.hide();
            }
            
            const editModal = bootstrap.Modal.getInstance(document.getElementById('editGroupModal'));
            if (editModal) {
                editModal.hide();
            }
            
            // 刷新组列表
            loadGroupList();
            
            // 重置表单
            document.getElementById('addUserForm')?.reset();
            document.getElementById('editUserForm')?.reset();
            document.getElementById('edit-group-id')?.setAttribute('value', '');
        } else {
            const errorData = await response.json();
            console.error('保存组失败:', errorData);
            alert('保存组失败: ' + JSON.stringify(errorData));
        }
    } catch (error) {
        console.error('保存组时出错:', error);
        alert('保存组时出错，请稍后重试');
    }
}

// 编辑组
async function editGroup(groupId) {
    try {
        // 获取组详情
        const response = await fetch(`/api/groups/${groupId}/`, {
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('accessToken')}`
            }
        });
        
        if (response.ok) {
            const group = await response.json();
            
            // 填充编辑表单
            document.getElementById('edit-group-id').value = group.id;
            document.getElementById('edit-group-name').value = group.name;
            
            // 打开编辑模态框
            const modal = new bootstrap.Modal(document.getElementById('editGroupModal'));
            modal.show();
        } else {
            console.error('获取组详情失败:', response.status);
            alert('获取组详情失败，请稍后重试');
        }
    } catch (error) {
        console.error('编辑组时出错:', error);
        alert('编辑组时出错，请稍后重试');
    }
}

// 删除组 - 显示确认模态框
function deleteGroup(groupId) {
    // 获取组名称（如果可能）
    const groupName = getGroupNameById(groupId);
    // 显示确认删除模态框
    showConfirmDeleteModal('group', groupId, groupName);
}

// 执行删除组操作
async function performDeleteGroup(groupId) {
    try {
        const response = await apiCall(`/api/groups/${groupId}/`, {
            method: 'DELETE'
        });
        
        if (response && response.ok) {
            // 刷新组列表
            loadGroupList();
        } else {
            console.error('删除组失败:', response ? response.status : '未知错误');
            alert('删除组失败，请稍后重试');
        }
    } catch (error) {
        console.error('删除组时出错:', error);
        alert('删除组时出错，请稍后重试');
    }
}

// 根据组ID获取组名称
function getGroupNameById(groupId) {
    // 从表格中查找组名称
    const groupRows = document.querySelectorAll('#group-table-body tr');
    for (const row of groupRows) {
        const checkbox = row.querySelector('.group-checkbox');
        if (checkbox && checkbox.value == groupId) {
            const groupNameCell = row.querySelector('td:nth-child(2)');
            return groupNameCell ? groupNameCell.textContent.trim() : '';
        }
    }
    return '';
}

// 查看组详情
async function viewGroupDetail(groupId) {
    alert(`查看组详情功能正在开发中，组ID: ${groupId}`);
    // 实际项目中应该打开组详情模态框
}

// 批量删除组
async function batchDeleteGroups() {
    // 获取选中的组ID
    const checkboxes = document.querySelectorAll('.group-checkbox:checked');
    if (checkboxes.length === 0) {
        alert('请选择要删除的组');
        return;
    }
    
    const groupIds = Array.from(checkboxes).map(cb => cb.value);
    
    if (confirm(`确定要删除选中的 ${groupIds.length} 个组吗？`)) {
        try {
            // 逐个删除组（实际项目中应该使用批量删除API）
            let successCount = 0;
            let errorCount = 0;
            
            for (const groupId of groupIds) {
                try {
                    const response = await fetch(`/api/groups/${groupId}/`, {
                        method: 'DELETE',
                        headers: {
                            'Authorization': `Bearer ${localStorage.getItem('accessToken')}`
                        }
                    });
                    
                    if (response.ok) {
                        successCount++;
                    } else {
                        errorCount++;
                    }
                } catch (error) {
                    errorCount++;
                }
            }
            
            // 刷新组列表
            loadGroupList();
            
            // 显示结果
            alert(`批量删除完成：成功删除 ${successCount} 个组，失败 ${errorCount} 个组`);
        } catch (error) {
            console.error('批量删除组时出错:', error);
            alert('批量删除组时出错，请稍后重试');
        }
    }
}

// 增强用户管理功能

// 打开编辑用户模态框
async function openEditUserModal(userId) {
    try {
        // 获取用户详情 - 使用统一的apiCall函数
        const response = await apiCall(`/api/users/${userId}/`);
        
        if (response && response.ok) {
            const user = await response.json();
            
            // 获取用户的工具权限 - 使用统一的apiCall函数
            const permissionsResponse = await apiCall(`/api/tool-permissions/?user=${userId}`);
            
            let hasLevelPermission = false;
            if (permissionsResponse && permissionsResponse.ok) {
                const permissionsResponseData = await permissionsResponse.json();
                const permissions = Array.isArray(permissionsResponseData) ? permissionsResponseData : permissionsResponseData.results || [];
                hasLevelPermission = permissions.some(p => p.tool_name === 'level');
            }
            
            // 填充编辑表单
            document.getElementById('edit-user-id').value = user.id;
            document.getElementById('edit-username').value = user.username;
            document.getElementById('edit-email').value = user.email;
            document.getElementById('edit-role').value = user.is_superuser ? 'super_admin' : 'tool_admin';
            document.getElementById('edit-status').value = user.is_active ? 'active' : 'inactive';
            document.getElementById('edit-tool-level').checked = hasLevelPermission;
            
            // 打开编辑模态框
            const modal = new bootstrap.Modal(document.getElementById('editUserModal'));
            modal.show();
        } else {
            console.error('获取用户详情失败:', response ? response.status : '未知错误');
            alert('获取用户详情失败，请稍后重试');
        }
    } catch (error) {
        console.error('打开编辑用户模态框时出错:', error);
        alert('打开编辑用户模态框时出错，请稍后重试');
    }
}

// 打开用户详情模态框
async function openUserDetailModal(userId) {
    try {
        // 获取用户详情 - 使用统一的apiCall函数
        const response = await apiCall(`/api/users/${userId}/`);
        
        if (response && response.ok) {
            const user = await response.json();
            
            // 获取用户的工具权限 - 使用统一的apiCall函数
            const permissionsResponse = await apiCall(`/api/tool-permissions/?user=${userId}`);
            
            let tools = [];
            if (permissionsResponse && permissionsResponse.ok) {
                const permissionsResponseData = await permissionsResponse.json();
                const permissions = Array.isArray(permissionsResponseData) ? permissionsResponseData : permissionsResponseData.results || [];
                tools = permissions.map(p => p.tool_name);
            }
            
            // 填充详情信息
            document.getElementById('detail-username').textContent = user.username;
            document.getElementById('detail-email').textContent = user.email;
            document.getElementById('detail-role').textContent = user.is_superuser ? '超级管理员' : '工具管理员';
            document.getElementById('detail-status').textContent = user.is_active ? '启用' : '禁用';
            document.getElementById('detail-created').textContent = user.date_joined ? new Date(user.date_joined).toLocaleString('zh-CN') : '未知';
            document.getElementById('detail-last-login').textContent = user.last_login ? new Date(user.last_login).toLocaleString('zh-CN') : '从未登录';
            
            // 填充工具权限
            const detailTools = document.getElementById('detail-tools');
            detailTools.innerHTML = tools.map(tool => `<span class="tool-tag">${tool === 'level' ? '关卡编辑器' : tool}</span>`).join('');
            
            // 打开详情模态框
            const modal = new bootstrap.Modal(document.getElementById('userDetailModal'));
            modal.show();
            
            // 绑定详情页编辑按钮事件
            document.getElementById('detail-edit-btn').onclick = function() {
                modal.hide();
                setTimeout(() => openEditUserModal(userId), 300);
            };
        } else {
            console.error('获取用户详情失败:', response ? response.status : '未知错误');
            alert('获取用户详情失败，请稍后重试');
        }
    } catch (error) {
        console.error('打开用户详情模态框时出错:', error);
        alert('打开用户详情模态框时出错，请稍后重试');
    }
}

// 编辑用户
async function editUser(userId) {
    openEditUserModal(userId);
}

// 查看用户日志
async function viewLogs(userId) {
    // 设置用户ID
    const viewLogsUserId = document.getElementById('view-logs-user-id');
    const viewLogsUseridValue = document.getElementById('view-logs-userid-value');
    if (viewLogsUserId) {
        viewLogsUserId.value = userId;
    }
    if (viewLogsUseridValue) {
        viewLogsUseridValue.textContent = userId;
    }
    
    // 打开日志模态框
    const modal = new bootstrap.Modal(document.getElementById('viewLogsModal'));
    modal.show();
    
    // 获取用户日志
    await fetchUserLogs(userId);
}

// 获取用户日志
async function fetchUserLogs(userId) {
    const userLogsTableBody = document.getElementById('user-logs-table-body');
    if (!userLogsTableBody) return;
    
    try {
        // 显示加载状态
        userLogsTableBody.innerHTML = `
            <tr>
                <td colspan="4" style="text-align: center; color: #8c8c8c; padding: 20px;">
                    <i class="fas fa-spinner fa-spin" style="font-size: 24px; margin-bottom: 10px; display: block;"></i>
                    <p>加载中...</p>
                </td>
            </tr>
        `;
        
        // 构建请求URL
        let url = `/api/system-logs/?user=${userId}`;
        
        // 添加搜索条件
        const searchInput = document.getElementById('log-modal-search-input');
        const actionFilter = document.getElementById('log-modal-action-filter');
        
        const searchValue = searchInput ? searchInput.value.trim() : '';
        const actionValue = actionFilter ? actionFilter.value : '';
        
        if (searchValue) {
            url += `&search=${encodeURIComponent(searchValue)}`;
        }
        if (actionValue) {
            url += `&action_type=${actionValue}`;
        }
        
        // 调用API获取用户日志
        const response = await apiCall(url);
        
        if (response && response.ok) {
            const responseData = await response.json();
            
            // 处理数据
            const logs = Array.isArray(responseData) ? responseData : responseData.results || [];
            
            // 渲染日志列表
            renderUserLogs(logs);
        } else {
            // API返回错误
            userLogsTableBody.innerHTML = `
                <tr>
                    <td colspan="4" style="text-align: center; color: #8c8c8c; padding: 20px;">
                        <i class="fas fa-exclamation-circle" style="font-size: 24px; margin-bottom: 10px; display: block;"></i>
                        <p>加载失败，请稍后重试</p>
                    </td>
                </tr>
            `;
        }
    } catch (error) {
        console.error('获取用户日志时出错:', error);
        // 网络错误
        const userLogsTableBody = document.getElementById('user-logs-table-body');
        if (userLogsTableBody) {
            userLogsTableBody.innerHTML = `
                <tr>
                    <td colspan="4" style="text-align: center; color: #8c8c8c; padding: 20px;">
                        <i class="fas fa-exclamation-circle" style="font-size: 24px; margin-bottom: 10px; display: block;"></i>
                        <p>网络错误，请检查连接</p>
                    </td>
                </tr>
            `;
        }
    }
}

// 渲染用户日志列表
function renderUserLogs(logs) {
    const userLogsTableBody = document.getElementById('user-logs-table-body');
    if (!userLogsTableBody) return;
    
    if (!logs || logs.length === 0) {
        userLogsTableBody.innerHTML = `
            <tr>
                <td colspan="4" style="text-align: center; color: #8c8c8c; padding: 20px;">
                    <i class="fas fa-history" style="font-size: 24px; margin-bottom: 10px; display: block;"></i>
                    <p>暂无日志记录</p>
                </td>
            </tr>
        `;
        return;
    }
    
    // 渲染日志列表
    userLogsTableBody.innerHTML = logs.map(log => `
        <tr>
            <td>${formatDate(log.created_at)}</td>
            <td>
                <span class="badge ${getActionTypeBadgeClass(log.action_type)}" style="padding: 4px 8px; border-radius: 12px; font-size: 12px; font-weight: bold;">
                    ${getActionTypeLabel(log.action_type)}
                </span>
            </td>
            <td>${log.description}</td>
            <td>${log.ip_address || '未知'}</td>
        </tr>
    `).join('');
}

// 获取操作类型标签
function getActionTypeLabel(actionType) {
    const actionLabels = {
        'login': '登录',
        'logout': '登出',
        'create': '创建',
        'update': '更新',
        'delete': '删除',
        'submit': '提交',
        'review': '审核',
        'push': '推送',
        'revoke': '撤回'
    };
    return actionLabels[actionType] || actionType;
}

// 获取操作类型徽章样式
function getActionTypeBadgeClass(actionType) {
    const badgeClasses = {
        'login': 'bg-success',
        'logout': 'bg-info',
        'create': 'bg-primary',
        'update': 'bg-warning',
        'delete': 'bg-danger',
        'submit': 'bg-secondary',
        'review': 'bg-purple',
        'push': 'bg-teal',
        'revoke': 'bg-orange'
    };
    return badgeClasses[actionType] || 'bg-secondary';
}

// 格式化日期
function formatDate(dateString) {
    const date = new Date(dateString);
    return date.toLocaleString('zh-CN', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    });
}

// 搜索用户日志
function searchUserLogs() {
    const viewLogsUserId = document.getElementById('view-logs-user-id');
    const userId = viewLogsUserId ? viewLogsUserId.value : '';
    if (userId) {
        fetchUserLogs(userId);
    }
}

// 重置用户日志过滤器
function resetUserLogFilters() {
    const searchInput = document.getElementById('log-modal-search-input');
    const actionFilter = document.getElementById('log-modal-action-filter');
    
    if (searchInput) searchInput.value = '';
    if (actionFilter) actionFilter.value = '';
    
    const viewLogsUserId = document.getElementById('view-logs-user-id');
    const userId = viewLogsUserId ? viewLogsUserId.value : '';
    if (userId) {
        fetchUserLogs(userId);
    }
}

function logout() {
    // 退出登录
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('username');
    localStorage.removeItem('userRole');
    window.location.href = '/login/';
}