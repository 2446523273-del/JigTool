// 审批管理中心页面JavaScript逻辑

// API基础URL
const API_BASE_URL = '/api/level';

// 全局变量
let currentSubmission = null;

// 状态映射
const STATUS_MAP = {
    pending: '待审批',
    approved: '审批通过',
    rejected: '已拒绝',
    returned: '退回修改'
};

// 状态颜色映射
const STATUS_COLOR_MAP = {
    pending: 'warning',
    approved: 'success',
    rejected: 'danger',
    returned: 'danger'
};

// 页面加载完成后初始化
document.addEventListener('DOMContentLoaded', function() {
    initializePage();
    bindEvents();
});

// 初始化页面
function initializePage() {
    // 设置当前用户名
    const username = localStorage.getItem('username') || '管理员';
    const usernameElement = document.getElementById('navbar-username');
    if (usernameElement) {
        usernameElement.textContent = username;
    }
    
    // 加载提交列表，默认显示所有状态
    loadSubmissions('');
}

// 绑定事件
function bindEvents() {
    // 筛选器变化
    document.getElementById('status-filter').addEventListener('change', applyFilters);
}

// 获取认证头
function getAuthHeaders() {
    const accessToken = localStorage.getItem('accessToken');
    return {
        ...(accessToken ? { 'Authorization': `Bearer ${accessToken}` } : {})
    };
}

// 显示通知
function showNotification(message, type = 'info') {
    // 创建通知元素
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.innerHTML = `
        <i class="fas fa-${type === 'success' ? 'check-circle' : type === 'warning' ? 'exclamation-triangle' : 'info-circle'}"></i>
        ${message}
    `;
    
    document.body.appendChild(notification);
    
    // 3秒后自动移除
    setTimeout(() => {
        notification.remove();
    }, 3000);
}

// 加载提交列表
async function loadSubmissions(status = '') {
    try {
        // 显示加载状态
        const listContainer = document.getElementById('submission-list');
        listContainer.innerHTML = `
            <div class="text-center py-4">
                <div class="spinner-border text-primary" role="status"></div>
                <p class="mt-2">加载中...</p>
            </div>
        `;
        
        // 构建API请求URL - 使用user-submissions端点获取所有提交记录
        const apiUrl = `${API_BASE_URL}/user-submissions/`;
        
        // 调用API获取真实数据
        const response = await fetch(apiUrl, {
            headers: getAuthHeaders()
        });
        
        if (!response.ok) {
            throw new Error('获取提交列表失败');
        }
        
        const data = await response.json();
        let submissions = data.submissions || [];
        
        // 前端过滤：按review_status筛选记录
        if (status) {
            submissions = submissions.filter(submission => submission.review_status === status);
        }
        
        // 渲染提交列表
        renderSubmissions(submissions);
    } catch (error) {
        console.error('加载提交列表失败:', error);
        const listContainer = document.getElementById('submission-list');
        listContainer.innerHTML = `
            <div class="text-center py-4 text-danger">
                <i class="fas fa-exclamation-circle mb-2"></i>
                <p>加载失败，请稍后重试</p>
            </div>
        `;
    }
}

// 渲染提交列表
function renderSubmissions(submissions) {
    const listContainer = document.getElementById('submission-list');
    
    if (submissions.length === 0) {
        listContainer.innerHTML = `
            <div class="text-center py-4 text-muted">
                <i class="fas fa-inbox mb-2" style="font-size: 48px;"></i>
                <p>暂无提交记录</p>
            </div>
        `;
        return;
    }
    
    listContainer.innerHTML = '';
    
    submissions.forEach(submission => {
        const item = document.createElement('div');
        item.className = 'submission-item';
        item.innerHTML = `
            <div class="submission-header">
                <h3 class="submission-title">${submission.json_name}</h3>
                <span class="status-badge status-${submission.review_status || 'pending'}">
                    ${STATUS_MAP[submission.review_status || 'pending'] || submission.review_status}
                </span>
            </div>
            <div class="submission-meta">
                <span><i class="fas fa-user"></i> ${submission.created_by || '未知用户'}</span>
                <span><i class="fas fa-clock"></i> ${new Date(submission.created_at).toLocaleString('zh-CN')}</span>
            </div>
        `;
        
        item.addEventListener('click', () => {
            // 移除其他项的激活状态
            document.querySelectorAll('.submission-item').forEach(i => i.classList.remove('active'));
            // 添加当前项的激活状态
            item.classList.add('active');
            // 显示详情
            showSubmissionDetail(submission);
        });
        
        listContainer.appendChild(item);
    });
}

// 显示提交详情
async function showSubmissionDetail(submission) {
    try {
        // 获取完整的提交数据
        const fullSubmission = await getSubmissionById(submission.task_id);
        if (!fullSubmission) {
            showNotification('获取提交详情失败', 'error');
            return;
        }
        
        // 保存当前选中的提交数据
        currentSubmission = fullSubmission;
        
        // 隐藏空状态
        document.getElementById('empty-state').style.display = 'none';
        // 显示详情内容
        document.getElementById('detail-content').style.display = 'block';
        
        // 显示基本信息
        document.getElementById('detail-json-name').textContent = fullSubmission.json_name;
        document.getElementById('detail-submitter').textContent = fullSubmission.created_by || '未知用户';
        document.getElementById('detail-submit-time').textContent = new Date(fullSubmission.created_at).toLocaleString('zh-CN');
        document.getElementById('detail-status').innerHTML = `
            <span class="status-badge status-${fullSubmission.review_status || 'pending'}">
                ${STATUS_MAP[fullSubmission.review_status || 'pending']}
            </span>
        `;
        
        // 显示JSON预览
        const jsonPreview = document.getElementById('json-preview');
        jsonPreview.textContent = JSON.stringify(fullSubmission.levels, null, 2);
        
        // 生成操作按钮
        generateActionButtons(fullSubmission.review_status || 'pending');
        
    } catch (error) {
        console.error('显示提交详情失败:', error);
        showNotification('显示提交详情失败', 'error');
    }
}

// 根据ID获取完整的提交数据
async function getSubmissionById(taskId) {
    try {
        const response = await fetch(`${API_BASE_URL}/tasks/${taskId}/`, {
            headers: getAuthHeaders()
        });
        
        if (!response.ok) {
            throw new Error('获取提交详情失败');
        }
        
        return await response.json();
    } catch (error) {
        console.error('获取提交详情失败:', error);
        return null;
    }
}

// 生成操作按钮
function generateActionButtons(status) {
    const actionButtons = document.getElementById('action-buttons');
    actionButtons.innerHTML = '';
    
    // 保存到本地记录按钮 - 所有状态都可使用
    const saveToLocalBtn = document.createElement('button');
    saveToLocalBtn.className = 'btn btn-primary';
    saveToLocalBtn.innerHTML = '<i class="fas fa-save"></i> 保存到本地记录';
    saveToLocalBtn.onclick = () => saveSubmissionToLocalRecord();
    actionButtons.appendChild(saveToLocalBtn);
    
    // 只有待审批状态显示审批操作按钮
    if (status === 'pending') {
        // 批准按钮
        const approveBtn = document.createElement('button');
        approveBtn.className = 'btn btn-success';
        approveBtn.innerHTML = '<i class="fas fa-check"></i> 审批通过';
        approveBtn.onclick = () => showApproveModal();
        
        // 退回修改按钮
        const returnBtn = document.createElement('button');
        returnBtn.className = 'btn btn-warning';
        returnBtn.innerHTML = '<i class="fas fa-arrow-left"></i> 退回修改';
        returnBtn.onclick = () => showReturnModal();
        
        // 拒绝按钮
        const rejectBtn = document.createElement('button');
        rejectBtn.className = 'btn btn-danger';
        rejectBtn.innerHTML = '<i class="fas fa-times"></i> 拒绝';
        rejectBtn.onclick = () => showRejectModal();
        
        // 添加按钮到容器
        actionButtons.appendChild(approveBtn);
        actionButtons.appendChild(returnBtn);
        actionButtons.appendChild(rejectBtn);
    }
}

// 显示批准模态框
function showApproveModal() {
    if (!currentSubmission) {
        showNotification('请先选择一个提交项', 'warning');
        return;
    }
    
    // 创建模态框
    const modal = createModal({
        title: '审批通过',
        content: `
            <div class="form-group">
                <label for="approve-reason">审批意见</label>
                <textarea id="approve-reason" placeholder="请输入审批意见（可选）" style="width: 100%; padding: 12px; border: 1px solid #d9d9d9; border-radius: 6px; font-size: 14px; resize: vertical; min-height: 100px;"></textarea>
            </div>
        `,
        onConfirm: approveSubmission
    });
    
    document.body.appendChild(modal);
}

// 显示退回修改模态框
function showReturnModal() {
    if (!currentSubmission) {
        showNotification('请先选择一个提交项', 'warning');
        return;
    }
    
    // 创建模态框
    const modal = createModal({
        title: '退回修改',
        content: `
            <div class="form-group">
                <label for="return-reason">退回原因</label>
                <textarea id="return-reason" placeholder="请输入退回原因" required style="width: 100%; padding: 12px; border: 1px solid #d9d9d9; border-radius: 6px; font-size: 14px; resize: vertical; min-height: 100px;"></textarea>
            </div>
        `,
        onConfirm: returnForRevision
    });
    
    document.body.appendChild(modal);
}

// 显示拒绝模态框
function showRejectModal() {
    if (!currentSubmission) {
        showNotification('请先选择一个提交项', 'warning');
        return;
    }
    
    // 创建模态框
    const modal = createModal({
        title: '拒绝',
        content: `
            <div class="form-group">
                <label for="reject-reason">拒绝原因</label>
                <textarea id="reject-reason" placeholder="请输入拒绝原因" required style="width: 100%; padding: 12px; border: 1px solid #d9d9d9; border-radius: 6px; font-size: 14px; resize: vertical; min-height: 100px;"></textarea>
            </div>
        `,
        onConfirm: rejectSubmission
    });
    
    document.body.appendChild(modal);
}

// 创建模态框
function createModal(options) {
    const modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.innerHTML = `
        <div class="modal-content">
            <div class="modal-header">
                <h4>${options.title}</h4>
                <button class="modal-close" onclick="this.closest('.modal-overlay').remove();">
                    <i class="fas fa-times"></i>
                </button>
            </div>
            <div class="modal-body">
                ${options.content}
            </div>
            <div class="modal-footer">
                <button class="btn btn-secondary" onclick="this.closest('.modal-overlay').remove();">取消</button>
                <button class="btn btn-primary" onclick="${options.onConfirm.name}(); this.closest('.modal-overlay').remove();">确定</button>
            </div>
        </div>
    `;
    
    return modal;
}

// 审批通过
async function approveSubmission() {
    if (!currentSubmission) return;
    
    try {
        // 获取审批意见
        const reasonInput = document.getElementById('approve-reason');
        const reason = reasonInput.value.trim();
        
        // 调用API批准提交
        const response = await fetch(`${API_BASE_URL}/tasks/${currentSubmission.task_id}/approve/`, {
            method: 'POST',
            headers: {
                ...getAuthHeaders(),
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ reason: reason })
        });
        
        if (!response.ok) {
            throw new Error('审批通过失败');
        }
        
        // 创建通知
        await createNotification({
            type: 'approval',
            title: '审批通过',
            content: `您提交的关卡任务 ${currentSubmission.json_name} 已被审批通过`,
            recipient: currentSubmission.created_by,
            sender: localStorage.getItem('username') || '管理员',
            related_task: currentSubmission.task_id,
            related_json: currentSubmission.json_name
        });
        
        showNotification('审批通过成功', 'success');
        
        // 刷新提交列表
        setTimeout(() => {
            loadSubmissions(document.getElementById('status-filter').value);
            resetDetailView();
        }, 1000);
        
    } catch (error) {
        console.error('审批通过失败:', error);
        showNotification('审批通过失败，请稍后重试', 'error');
    }
}

// 退回修改
async function returnForRevision() {
    if (!currentSubmission) return;
    
    try {
        // 获取退回原因
        const reasonInput = document.getElementById('return-reason');
        const reason = reasonInput.value.trim();
        
        if (!reason) {
            showNotification('请输入退回原因', 'warning');
            return;
        }
        
        // 调用API退回修改
        const response = await fetch(`${API_BASE_URL}/tasks/${currentSubmission.task_id}/return-for-revision/`, {
            method: 'POST',
            headers: {
                ...getAuthHeaders(),
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ reason: reason })
        });
        
        if (!response.ok) {
            throw new Error('退回修改失败');
        }
        
        // 创建通知
        await createNotification({
            type: 'return',
            title: '退回修改',
            content: `您提交的关卡任务 ${currentSubmission.json_name} 已被退回修改，原因：${reason}`,
            recipient: currentSubmission.created_by,
            sender: localStorage.getItem('username') || '管理员',
            related_task: currentSubmission.task_id,
            related_json: currentSubmission.json_name
        });
        
        showNotification('退回修改成功', 'success');
        
        // 刷新提交列表
        setTimeout(() => {
            loadSubmissions(document.getElementById('status-filter').value);
            resetDetailView();
        }, 1000);
        
    } catch (error) {
        console.error('退回修改失败:', error);
        showNotification('退回修改失败，请稍后重试', 'error');
    }
}

// 拒绝
async function rejectSubmission() {
    if (!currentSubmission) return;
    
    try {
        // 获取拒绝原因
        const reasonInput = document.getElementById('reject-reason');
        const reason = reasonInput.value.trim();
        
        if (!reason) {
            showNotification('请输入拒绝原因', 'warning');
            return;
        }
        
        // 调用API拒绝提交
        const response = await fetch(`${API_BASE_URL}/tasks/${currentSubmission.task_id}/reject/`, {
            method: 'POST',
            headers: {
                ...getAuthHeaders(),
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ reason: reason })
        });
        
        if (!response.ok) {
            throw new Error('拒绝失败');
        }
        
        // 创建通知
        await createNotification({
            type: 'rejection',
            title: '已拒绝',
            content: `您提交的关卡任务 ${currentSubmission.json_name} 已被拒绝，原因：${reason}`,
            recipient: currentSubmission.created_by,
            sender: localStorage.getItem('username') || '管理员',
            related_task: currentSubmission.task_id,
            related_json: currentSubmission.json_name
        });
        
        showNotification('拒绝成功', 'success');
        
        // 刷新提交列表
        setTimeout(() => {
            loadSubmissions(document.getElementById('status-filter').value);
            resetDetailView();
        }, 1000);
        
    } catch (error) {
        console.error('拒绝失败:', error);
        showNotification('拒绝失败，请稍后重试', 'error');
    }
}

// 创建通知
async function createNotification(notificationData) {
    try {
        await fetch(`${API_BASE_URL}/notifications/create/`, {
            method: 'POST',
            headers: {
                ...getAuthHeaders(),
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(notificationData)
        });
    } catch (error) {
        console.error('创建通知失败:', error);
    }
}

// 应用筛选条件
function applyFilters() {
    // 获取筛选条件
    const statusFilter = document.getElementById('status-filter').value;
    // 根据状态加载提交列表
    loadSubmissions(statusFilter);
}

// 重置详情视图
function resetDetailView() {
    // 显示空状态
    document.getElementById('empty-state').style.display = 'block';
    // 隐藏详情内容
    document.getElementById('detail-content').style.display = 'none';
    // 移除所有项的激活状态
    document.querySelectorAll('.submission-item').forEach(item => item.classList.remove('active'));
    // 清空当前提交
    currentSubmission = null;
}

// IndexedDB相关常量
const DB_NAME = 'JigToolImageCache';
const DB_VERSION = 2;
const JSON_RECORDS_STORE_NAME = 'jsonRecords';

// 打开IndexedDB连接
function openDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        
        request.onerror = (event) => {
            console.error('打开IndexedDB失败:', event.target.error);
            reject(event.target.error);
        };
        
        request.onsuccess = (event) => {
            resolve(event.target.result);
        };
        
        request.onupgradeneeded = (event) => {
            const db = event.target.result;
            
            // 创建JSON记录存储
            if (!db.objectStoreNames.contains(JSON_RECORDS_STORE_NAME)) {
                const jsonRecordsStore = db.createObjectStore(JSON_RECORDS_STORE_NAME, { keyPath: 'id' });
                jsonRecordsStore.createIndex('filename', 'filename', { unique: false });
                jsonRecordsStore.createIndex('saveTime', 'saveTime', { unique: false });
            }
        };
    });
}

// 保存记录到本地存储
async function saveLocalRecord(filename, content, description = '') {
    try {
        const record = {
            id: Date.now(),
            filename: filename,
            saveTime: new Date().toISOString(),
            content: content,
            size: new Blob([content]).size,
            description: description
        };
        
        // 保存到IndexedDB
        const db = await openDB();
        const transaction = db.transaction(JSON_RECORDS_STORE_NAME, 'readwrite');
        const store = transaction.objectStore(JSON_RECORDS_STORE_NAME);
        
        // 检查记录数量，限制最多保存20条
        const countRequest = store.count();
        const count = await new Promise((resolve, reject) => {
            countRequest.onsuccess = () => resolve(countRequest.result);
            countRequest.onerror = () => reject(countRequest.error);
        });
        
        if (count >= 20) {
            // 获取最旧的记录
            const getAllRequest = store.getAll();
            const allRecords = await new Promise((resolve, reject) => {
                getAllRequest.onsuccess = () => resolve(getAllRequest.result);
                getAllRequest.onerror = () => reject(getAllRequest.error);
            });
            
            // 按保存时间升序排序，删除最旧的
            allRecords.sort((a, b) => new Date(a.saveTime) - new Date(b.saveTime));
            await new Promise((resolve, reject) => {
                const deleteRequest = store.delete(allRecords[0].id);
                deleteRequest.onsuccess = () => resolve();
                deleteRequest.onerror = () => reject(deleteRequest.error);
            });
        }
        
        // 保存新记录
        await new Promise((resolve, reject) => {
            const request = store.put(record);
            request.onsuccess = () => resolve(record);
            request.onerror = () => reject(request.error);
        });
        
        return record;
    } catch (error) {
        console.error('保存记录失败:', error);
        throw error;
    }
}

// 将提交保存到本地记录
async function saveSubmissionToLocalRecord() {
    if (!currentSubmission) {
        showNotification('请先选择一个提交项', 'warning');
        return;
    }
    
    try {
        // 获取JSON内容
        const jsonContent = JSON.stringify(currentSubmission.levels, null, 2);
        
        // 保存到本地记录
        await saveLocalRecord(
            currentSubmission.json_name,
            jsonContent,
            `从审批中心保存: ${currentSubmission.task_id}`
        );
        
        showNotification('已保存到本地记录', 'success');
    } catch (error) {
        console.error('保存到本地记录失败:', error);
        showNotification('保存到本地记录失败', 'error');
    }
}

// 退出登录
function logout() {
    // 清除本地存储
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('username');
    localStorage.removeItem('userRole');
    // 跳转到登录页面
    window.location.href = '/login/';
}