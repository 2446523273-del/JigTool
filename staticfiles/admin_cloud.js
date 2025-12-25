// 云端版本管理页面JavaScript逻辑

document.addEventListener('DOMContentLoaded', function() {
    // 初始化页面
    initializePage();
    
    // 绑定事件
    bindEvents();
});

function initializePage() {
    // 设置当前用户名
    const username = localStorage.getItem('username') || '管理员';
    const isSuperUser = localStorage.getItem('isSuperUser') === 'true';
    const usernameElement = document.getElementById('navbar-username');
    if (usernameElement) {
        usernameElement.textContent = username;
    }
    
    // 控制用户管理和审核中心菜单的显示
    const userManagementItem = document.getElementById('user-management-tab');
    const reviewCenterItem = document.getElementById('review-center-tab');
    
    if (userManagementItem) {
        userManagementItem.style.display = isSuperUser ? 'block' : 'none';
    }
    
    if (reviewCenterItem) {
        reviewCenterItem.style.display = isSuperUser ? 'block' : 'none';
    }
    
    // 加载版本列表
    loadVersions();
    
    // 加载推送历史时间线
    loadTimeline();
}

function bindEvents() {
    // 搜索输入
    document.getElementById('search-input').addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            searchVersions();
        }
    });
    
    // 状态筛选
    document.getElementById('status-filter').addEventListener('change', searchVersions);
}

async function loadVersions() {
    try {
        // 获取所有版本数据（包括已推送、已覆盖和已撤回）
        const response = await fetch('/api/level/tasks/', {
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('accessToken')}`
            }
        });
        
        if (response.ok) {
            const responseData = await response.json();
            
            // 处理API返回的数据，可能是数组或包含results属性的对象
            let allTasks = [];
            if (Array.isArray(responseData)) {
                // 直接返回数组
                allTasks = responseData;
            } else if (responseData.results && Array.isArray(responseData.results)) {
                // 返回对象，包含results属性
                allTasks = responseData.results;
            } else if (responseData.data && Array.isArray(responseData.data)) {
                // 返回对象，包含data属性
                allTasks = responseData.data;
            }
            
            // 只保留与JSON文件相关的任务（排除草稿等其他状态）
        const relevantTasks = allTasks.filter(task => 
            task.json_name && 
            ['pushed', 'overridden', 'revoked'].includes(task.status)
        );
            
            // 存储原始数据到版本缓存
            versionCache = relevantTasks;
            
            // 转换为版本列表格式
            const versions = relevantTasks.map(task => ({
                id: task.id,
                version: task.cloud_version || `v${task.created_at.substring(0, 10)}`,
                filename: task.json_name,
                user: task.pushed_by || task.created_by,
                push_time: task.push_time ? new Date(task.push_time).toLocaleString('zh-CN') : new Date(task.created_at).toLocaleString('zh-CN'),
                status: task.push_status === 'revoked' ? 'revoked' : (task.status === 'pushed' ? 'active' : 'overridden'),
                description: task.description || '',
                // 添加原始时间戳用于排序
                pushTimestamp: task.push_time ? new Date(task.push_time).getTime() : new Date(task.created_at).getTime()
            }));
            
            // 按时间倒序排序，最新的版本在最上面
            versions.sort((a, b) => b.pushTimestamp - a.pushTimestamp);
            
            renderVersions(versions);
        } else {
            console.error('获取版本列表失败:', response.status);
            // 显示错误信息
            showError('获取版本列表失败，请稍后重试');
        }
    } catch (error) {
        console.error('获取版本列表时发生错误:', error);
        // 显示错误信息
        showError('获取版本列表时发生错误，请稍后重试');
    }
}

function renderVersions(versions) {
    // 获取当前用户是否为超级管理员
    const isSuperUser = localStorage.getItem('isSuperUser') === 'true';
    
    // 按文件名分组版本
    const groupedVersions = {};
    versions.forEach(version => {
        if (!groupedVersions[version.filename]) {
            groupedVersions[version.filename] = [];
        }
        groupedVersions[version.filename].push(version);
    });
    
    const container = document.getElementById('version-table-body');
    container.innerHTML = '';
    
    // 为每个文件创建版本记录框
    Object.keys(groupedVersions).forEach(filename => {
        let fileVersions = groupedVersions[filename];
        
        // 按时间倒序排序，最新的版本在最上面
        fileVersions.sort((a, b) => b.pushTimestamp - a.pushTimestamp);
        
        // 创建文件版本记录框容器
        const fileBox = document.createElement('div');
        fileBox.className = 'json-version-box';
        
        // 创建文件标题
        const fileTitle = document.createElement('h3');
        fileTitle.className = 'json-file-title';
        fileTitle.textContent = filename;
        fileTitle.style.cssText = `
            margin: 0 0 16px 0;
            font-size: 18px;
            font-weight: 600;
            color: #262626;
        `;
        
        // 统计已发布和已撤回的版本数量
        const activeCount = fileVersions.filter(v => v.status === 'active').length;
        const revokedCount = fileVersions.filter(v => v.status === 'revoked').length;
        
        // 创建统计信息
        const statsInfo = document.createElement('div');
        statsInfo.className = 'version-stats';
        statsInfo.style.cssText = `
            margin: 0 0 16px 0;
            font-size: 14px;
            color: #8c8c8c;
        `;
        statsInfo.innerHTML = `
            共 ${fileVersions.length} 个版本 • 
            <span style="color: #52c41a;">${activeCount} 个已发布</span> • 
            <span style="color: #ff4d4f;">${revokedCount} 个已撤回</span>
        `;
        
        // 创建版本表格
        const versionTable = document.createElement('table');
        versionTable.className = 'version-table';
        versionTable.innerHTML = `
            <thead>
                <tr>
                    <th>版本号</th>
                    <th>推送用户</th>
                    <th>推送时间</th>
                    <th>备注</th>
                    <th>状态</th>
                    <th>操作</th>
                </tr>
            </thead>
            <tbody>
                ${fileVersions.map(version => `
                    <tr>
                        <td><span class="version-badge">${version.version}</span></td>
                        <td>${version.user}</td>
                        <td>${version.push_time}</td>
                        <td>${version.description || '-'}</td>
                        <td>
                            <span class="status-badge 
                                ${version.status === 'active' ? 'status-active' : 
                                  (version.status === 'revoked' ? 'status-revoked' : 'status-overridden')
                                }">
                                ${version.status === 'active' ? '已发布' : 
                                  (version.status === 'revoked' ? '已撤回' : '已覆盖')
                                }
                            </span>
                        </td>
                        <td>
                            <div class="btn-group btn-group-sm">
                                <button class="btn btn-primary" onclick="viewVersion(${version.id})" title="查看版本"><i class="fas fa-eye"></i></button>
                                ${version.status === 'active' && isSuperUser ? `<button class="btn btn-danger" onclick="revokeVersion(${version.id})" title="撤回版本"><i class="fas fa-undo"></i></button>` : ''}
                                <button class="btn btn-secondary" onclick="compareVersion(${version.id})" title="版本对比"><i class="fas fa-exchange-alt"></i></button>
                            </div>
                        </td>
                    </tr>
                `).join('')}
            </tbody>
        `;
        
        // 组装文件记录框
        fileBox.appendChild(fileTitle);
        fileBox.appendChild(statsInfo);
        fileBox.appendChild(versionTable);
        
        // 添加到页面
        container.appendChild(fileBox);
    });
}

async function loadTimeline() {
    try {
        // 获取已推送和已撤回的任务
        const [pushedResponse, revokedResponse] = await Promise.all([
            fetch('/api/level/tasks/pushed/', {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('accessToken')}`
                }
            }),
            fetch('/api/level/tasks/revoked/', {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('accessToken')}`
                }
            })
        ]);
        
        let allTasks = [];
        
        if (pushedResponse.ok) {
            const pushedData = await pushedResponse.json();
            // 处理API返回的数据，可能是数组或包含results/data属性的对象
            let pushedTasks = [];
            if (Array.isArray(pushedData)) {
                pushedTasks = pushedData;
            } else if (pushedData.results && Array.isArray(pushedData.results)) {
                pushedTasks = pushedData.results;
            } else if (pushedData.data && Array.isArray(pushedData.data)) {
                pushedTasks = pushedData.data;
            }
            allTasks = allTasks.concat(pushedTasks);
        }
        
        if (revokedResponse.ok) {
            const revokedData = await revokedResponse.json();
            // 处理API返回的数据，可能是数组或包含results/data属性的对象
            let revokedTasks = [];
            if (Array.isArray(revokedData)) {
                revokedTasks = revokedData;
            } else if (revokedData.results && Array.isArray(revokedData.results)) {
                revokedTasks = revokedData.results;
            } else if (revokedData.data && Array.isArray(revokedData.data)) {
                revokedTasks = revokedData.data;
            }
            allTasks = allTasks.concat(revokedTasks);
        }
        
        // 生成时间线项目
        const timelineItems = allTasks.map(task => {
            // 确定事件类型
            let eventType = task.status === 'revoked' ? '撤回' : '发布';
            let description = '';
            
            if (task.status === 'revoked') {
                description = `撤回了关卡版本，原版本：${task.cloud_version || ''}`;
            } else {
                description = `推送了关卡版本 ${task.cloud_version || ''}`;
            }
            
            // 确定时间字段
            let eventTime = task.push_time || task.created_at;
            
            return {
                id: task.id,
                title: `${task.json_name} ${eventType}`,
                description: description,
                user: task.pushed_by || task.created_by,
                time: new Date(eventTime).toLocaleString('zh-CN')
            };
        });
        
        // 按时间倒序排序
        timelineItems.sort((a, b) => new Date(b.time) - new Date(a.time));
        
        renderTimeline(timelineItems);
    } catch (error) {
        console.error('获取时间线数据失败:', error);
        showError('获取时间线数据失败，请稍后重试');
    }
}

function renderTimeline(items) {
    const container = document.getElementById('timeline-container');
    container.innerHTML = '';
    
    items.forEach(item => {
        const timelineItem = document.createElement('div');
        timelineItem.className = 'timeline-item';
        timelineItem.innerHTML = `
            <div class="timeline-dot"></div>
            <div class="timeline-content">
                <h3 class="timeline-title">${item.title}</h3>
                <p>${item.description}</p>
                <div class="timeline-meta">
                    <i class="fas fa-user me-1"></i>${item.user} | 
                    <i class="fas fa-clock me-1"></i>${item.time}
                </div>
            </div>
        `;
        container.appendChild(timelineItem);
    });
}

function searchVersions() {
    // 获取搜索关键词和状态筛选
    const searchKeyword = document.getElementById('search-input').value.toLowerCase().trim();
    const statusFilter = document.getElementById('status-filter').value;
    
    // 如果缓存为空，先加载数据
    if (versionCache.length === 0) {
        loadVersions();
        return;
    }
    
    // 转换为版本列表格式
    const allVersions = versionCache.map(task => ({
        id: task.id,
        version: task.cloud_version || `v${task.created_at.substring(0, 10)}`,
        filename: task.json_name,
        user: task.pushed_by || task.created_by,
        push_time: task.push_time ? new Date(task.push_time).toLocaleString('zh-CN') : new Date(task.created_at).toLocaleString('zh-CN'),
        status: task.push_status === 'revoked' ? 'revoked' : (task.status === 'pushed' ? 'active' : 'overridden'),
        description: task.description || '',
        // 添加原始时间戳用于排序
        pushTimestamp: task.push_time ? new Date(task.push_time).getTime() : new Date(task.created_at).getTime()
    }));
    
    // 按时间倒序排序，最新的版本在最上面
    allVersions.sort((a, b) => b.pushTimestamp - a.pushTimestamp);
    
    // 应用筛选条件
    let filteredVersions = [...allVersions];
    
    // 搜索关键词筛选
    if (searchKeyword) {
        filteredVersions = filteredVersions.filter(version => 
            version.version.toLowerCase().includes(searchKeyword) ||
            version.filename.toLowerCase().includes(searchKeyword)
        );
    }
    
    // 状态筛选
    if (statusFilter) {
        filteredVersions = filteredVersions.filter(version => version.status === statusFilter);
    }
    
    // 渲染筛选后的版本列表
    renderVersions(filteredVersions);
}

function resetFilters() {
    document.getElementById('search-input').value = '';
    document.getElementById('status-filter').value = '';
    loadVersions();
}

// 版本数据缓存
let versionCache = [];

// 获取所有版本数据
async function getAllVersions() {
    try {
        const [pushedResponse, revokedResponse] = await Promise.all([
            fetch('/api/level/tasks/pushed/', {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('accessToken')}`
                }
            }),
            fetch('/api/level/tasks/revoked/', {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('accessToken')}`
                }
            })
        ]);
        
        let allVersions = [];
        
        if (pushedResponse.ok) {
            const pushedData = await pushedResponse.json();
            // 处理API返回的数据，可能是数组或包含results/data属性的对象
            let pushedTasks = [];
            if (Array.isArray(pushedData)) {
                pushedTasks = pushedData;
            } else if (pushedData.results && Array.isArray(pushedData.results)) {
                pushedTasks = pushedData.results;
            } else if (pushedData.data && Array.isArray(pushedData.data)) {
                pushedTasks = pushedData.data;
            }
            allVersions = allVersions.concat(pushedTasks);
        }
        
        if (revokedResponse.ok) {
            const revokedData = await revokedResponse.json();
            // 处理API返回的数据，可能是数组或包含results/data属性的对象
            let revokedTasks = [];
            if (Array.isArray(revokedData)) {
                revokedTasks = revokedData;
            } else if (revokedData.results && Array.isArray(revokedData.results)) {
                revokedTasks = revokedData.results;
            } else if (revokedData.data && Array.isArray(revokedData.data)) {
                revokedTasks = revokedData.data;
            }
            allVersions = allVersions.concat(revokedTasks);
        }
        
        // 按时间倒序排序
        allVersions.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
        
        return allVersions;
    } catch (error) {
        console.error('获取版本列表失败:', error);
        return [];
    }
}

// 版本对比功能
function compareVersions() {
    // 显示版本选择模态框
    showVersionSelectionModal();
}

// 显示版本选择模态框
async function showVersionSelectionModal() {
    // 获取所有版本
    const allVersions = await getAllVersions();
    versionCache = allVersions;
    
    // 创建模态框
    const modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        display: flex;
        justify-content: center;
        align-items: center;
        background-color: rgba(0, 0, 0, 0.5);
        z-index: 2000;
    `;
    
    // 生成版本列表HTML
    const versionsHtml = allVersions.map(version => `
        <option value="${version.id}">${version.json_name} - ${version.cloud_version || `v${version.created_at.substring(0, 10)}`} (${version.status === 'pushed' ? '已推送' : '已撤回'})</option>
    `).join('');
    
    modal.innerHTML = `
        <div class="modal-content" style="background: white; border-radius: 8px; padding: 24px; max-width: 600px; width: 100%; box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2);">
            <div class="modal-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px;">
                <h3 style="margin: 0; font-size: 20px; font-weight: 600;">
                    <i class="fas fa-exchange-alt me-2"></i>版本对比
                </h3>
                <button type="button" class="close" onclick="closeModal(this);" style="background: none; border: none; font-size: 24px; cursor: pointer; color: #999;">
                    <span aria-hidden="true">&times;</span>
                </button>
            </div>
            <div class="modal-body">
                <div class="row mb-4">
                    <div class="col-md-6">
                        <label for="version1" class="form-label" style="font-weight: 500; margin-bottom: 8px; display: block;">提交版本</label>
                        <select id="version1" class="form-select" style="width: 100%; padding: 8px 12px; border: 1px solid #d9d9d9; border-radius: 6px;">
                            ${versionsHtml}
                        </select>
                    </div>
                    <div class="col-md-6">
                        <label for="version2" class="form-label" style="font-weight: 500; margin-bottom: 8px; display: block;">被覆盖版本</label>
                        <select id="version2" class="form-select" style="width: 100%; padding: 8px 12px; border: 1px solid #d9d9d9; border-radius: 6px;">
                            ${versionsHtml}
                        </select>
                    </div>
                </div>
                <div style="margin-top: 24px;">
                    <button type="button" class="btn btn-primary" onclick="performVersionComparison(); closeModal(this);" style="padding: 8px 24px; background: linear-gradient(135deg, #4fa8fb 0%, #87c5ff 100%); color: white; border: none; border-radius: 6px; cursor: pointer;">
                        <i class="fas fa-search"></i> 开始对比
                    </button>
                </div>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
}

// 执行版本对比
async function performVersionComparison() {
    const version1Id = parseInt(document.getElementById('version1').value);
    const version2Id = parseInt(document.getElementById('version2').value);
    
    if (version1Id === version2Id) {
        VersionComparison.showError('请选择不同的版本进行对比');
        return;
    }
    
    // 查找两个版本
    const version1 = versionCache.find(v => v.id === version1Id);
    const version2 = versionCache.find(v => v.id === version2Id);
    
    if (!version1 || !version2) {
        VersionComparison.showError('版本数据获取失败，请刷新页面重试');
        return;
    }
    
    try {
        VersionComparison.showNotification('正在对比版本...', 'info');
        
        // 生成差异
        const diff = VersionComparison.generateJsonDiff(version1.levels, version2.levels);
        
        // 显示差异结果
        VersionComparison.showDiffResult(version1, version2, diff);
        
        VersionComparison.showNotification('版本对比完成', 'success');
    } catch (error) {
        console.error('版本对比失败:', error);
        VersionComparison.showError('版本对比失败，请稍后重试');
    }
}

// 查看版本详情
function viewVersion(versionId) {
    // 查找版本信息
    const version = versionCache.find(v => v.id === versionId);
    
    if (version) {
        // 跳转到关卡工具页面，加载对应的JSON
        // 使用URL参数传递版本ID和JSON名称，让关卡工具页面能够加载对应的版本
        window.location.href = `/level-editor/?json=${encodeURIComponent(version.json_name)}&version=${encodeURIComponent(versionId)}`;
    } else {
        showError('版本信息获取失败，请刷新页面重试');
    }
}

// 撤回版本
async function revokeVersion(versionId) {
    // 查找版本信息
    const version = versionCache.find(v => v.id === versionId);
    
    if (!version) {
        showError('版本信息获取失败，请刷新页面重试');
        return;
    }
    
    // 显示确认对话框和撤回原因输入模态框
    showRevokeModal(version);
}

// 显示撤回模态框
function showRevokeModal(version) {
    // 创建模态框
    const modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        display: flex;
        justify-content: center;
        align-items: center;
        background-color: rgba(0, 0, 0, 0.5);
        z-index: 2000;
    `;
    
    modal.innerHTML = `
        <div class="modal-content" style="background: white; border-radius: 8px; padding: 24px; max-width: 500px; width: 100%; box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2);">
            <div class="modal-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px;">
                <h3 style="margin: 0; font-size: 20px; font-weight: 600;">
                    <i class="fas fa-undo me-2" style="color: #ff4d4f;"></i>撤回版本
                </h3>
                <button type="button" class="close" onclick="closeModal(this);" style="background: none; border: none; font-size: 24px; cursor: pointer; color: #999;">
                    <span aria-hidden="true">&times;</span>
                </button>
            </div>
            <div class="modal-body">
                <p style="margin-bottom: 20px;">
                    确定要撤回版本 <strong>${version.cloud_version || `v${version.created_at.substring(0, 10)}`}</strong> 吗？
                    撤回后将回到被覆盖前的版本。
                </p>
                <div class="form-group">
                    <label for="revoke-reason" style="display: block; margin-bottom: 8px; font-weight: 500;">撤回原因 <span style="color: #ff4d4f;">*</span></label>
                    <textarea id="revoke-reason" rows="4" style="width: 100%; padding: 10px; border: 1px solid #d9d9d9; border-radius: 6px; resize: vertical;"></textarea>
                    <small class="form-text text-muted" style="display: block; margin-top: 8px; color: #8c8c8c; font-size: 12px;">请填写撤回版本的原因，以便后续追溯</small>
                </div>
            </div>
            <div class="modal-footer" style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 24px;">
                <button type="button" class="btn btn-secondary" onclick="closeModal(this);" style="padding: 8px 16px; background: #f0f0f0; color: #333; border: 1px solid #d9d9d9; border-radius: 4px; cursor: pointer;">取消</button>
                <button type="button" class="btn btn-danger" onclick="confirmRevoke('${version.id}'); closeModal(this);" style="padding: 8px 16px; background: #ff4d4f; color: white; border: none; border-radius: 4px; cursor: pointer;">
                    <i class="fas fa-undo"></i> 确认撤回
                </button>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
}

// 确认撤回版本
async function confirmRevoke(versionId) {
    const versionIdNum = parseInt(versionId);
    const reason = document.getElementById('revoke-reason')?.value.trim();
    
    if (!reason) {
        showError('撤回原因不能为空');
        return;
    }
    
    // 查找版本信息
    const version = versionCache.find(v => v.id === versionIdNum);
    
    if (!version) {
        showError('版本信息获取失败，请刷新页面重试');
        return;
    }
    
    try {
        showNotification('正在撤回版本...', 'info');
        
        // 调用API撤回版本
        // 根据视图定义，revoke方法使用task_id作为URL参数
        const taskIdForAPI = version.task_id || version.id;
        const response = await fetch(`/api/level/tasks/${taskIdForAPI}/revoke/`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('accessToken')}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                reason: reason
            })
        });
        
        if (response.ok) {
            const result = await response.json();
            // 撤回成功
            showNotification(result.message || '版本撤回成功', 'success');
            // 刷新版本列表和时间线
            loadVersions();
            loadTimeline();
            // 刷新页面，确保所有数据都被更新
            setTimeout(() => {
                window.location.reload();
            }, 1500);
        } else {
            const errorData = await response.json();
            showError(`版本撤回失败: ${errorData.message || '服务器错误'}`);
        }
    } catch (error) {
        console.error('版本撤回失败:', error);
        showError('版本撤回失败，请稍后重试');
    }
}

// 单版本对比（从表格中点击对比按钮）
function compareVersion(versionId) {
    // 显示版本选择模态框，并默认选中当前版本
    showVersionSelectionModalWithDefault(versionId);
}

// 显示带有默认选中版本的版本选择模态框
async function showVersionSelectionModalWithDefault(defaultVersionId) {
    // 获取所有版本
    const allVersions = await getAllVersions();
    versionCache = allVersions;
    
    // 创建模态框
    const modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        display: flex;
        justify-content: center;
        align-items: center;
        background-color: rgba(0, 0, 0, 0.5);
        z-index: 2000;
    `;
    
    // 生成版本列表HTML
    const versionsHtml = allVersions.map(version => `
        <option value="${version.id}" ${version.id === defaultVersionId ? 'selected' : ''}>${version.json_name} - ${version.cloud_version || `v${version.created_at.substring(0, 10)}`} (${version.status === 'pushed' ? '已推送' : '已撤回'})</option>
    `).join('');
    
    modal.innerHTML = `
        <div class="modal-content" style="background: white; border-radius: 8px; padding: 24px; max-width: 600px; width: 100%; box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2);">
            <div class="modal-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px;">
                <h3 style="margin: 0; font-size: 20px; font-weight: 600;">
                    <i class="fas fa-exchange-alt me-2"></i>版本对比
                </h3>
                <button type="button" class="close" onclick="closeModal(this);" style="background: none; border: none; font-size: 24px; cursor: pointer; color: #999;">
                    <span aria-hidden="true">&times;</span>
                </button>
            </div>
            <div class="modal-body">
                <div class="row mb-4">
                    <div class="col-md-6">
                        <label for="version1" class="form-label" style="font-weight: 500; margin-bottom: 8px; display: block;">提交版本</label>
                        <select id="version1" class="form-select" style="width: 100%; padding: 8px 12px; border: 1px solid #d9d9d9; border-radius: 6px;">
                            ${versionsHtml}
                        </select>
                    </div>
                    <div class="col-md-6">
                        <label for="version2" class="form-label" style="font-weight: 500; margin-bottom: 8px; display: block;">被覆盖版本</label>
                        <select id="version2" class="form-select" style="width: 100%; padding: 8px 12px; border: 1px solid #d9d9d9; border-radius: 6px;">
                            ${versionsHtml}
                        </select>
                    </div>
                </div>
                <div style="margin-top: 24px;">
                    <button type="button" class="btn btn-primary" onclick="performVersionComparison(); closeModal(this);" style="padding: 8px 24px; background: linear-gradient(135deg, #4fa8fb 0%, #87c5ff 100%); color: white; border: none; border-radius: 6px; cursor: pointer;">
                        <i class="fas fa-search"></i> 开始对比
                    </button>
                </div>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
}

// 显示通知 - 使用共享模块
function showNotification(message, type = 'info') {
    VersionComparison.showNotification(message, type);
}

// 关闭模态框函数 - 使用共享模块
function closeModal(element) {
    VersionComparison.closeModal(element);
}

function logout() {
    // 退出登录
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('username');
    localStorage.removeItem('userRole');
    window.location.href = '/login/';
}

// 显示错误信息 - 使用共享模块
function showError(message) {
    VersionComparison.showError(message);
}