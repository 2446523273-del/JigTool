// 版本对比共享模块
// 用于在审批页面和云端管理页面之间共享版本对比功能

// 生成JSON差异
function generateJsonDiff(obj1, obj2) {
    const diff = {
        added: [],
        removed: [],
        modified: []
    };
    
    // 检查obj1中的所有键
    for (const key in obj1) {
        if (obj1.hasOwnProperty(key)) {
            if (!obj2.hasOwnProperty(key)) {
                // 键在obj1中但不在obj2中
                diff.removed.push(key);
            } else {
                // 键在两个对象中都存在，检查值是否不同
                const val1 = obj1[key];
                const val2 = obj2[key];
                
                if (JSON.stringify(val1) !== JSON.stringify(val2)) {
                    // 值不同，记录差异
                    diff.modified.push({
                        key: key,
                        before: val2, // 被覆盖版本的值
                        after: val1   // 提交版本的值
                    });
                }
            }
        }
    }
    
    // 检查obj2中的键，看是否有在obj1中不存在的
    for (const key in obj2) {
        if (obj2.hasOwnProperty(key) && !obj1.hasOwnProperty(key)) {
            diff.added.push(key);
        }
    }
    
    return diff;
}

// 显示差异结果
function showDiffResult(version1, version2, diff) {
    // 创建差异显示模态框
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
        align-items: flex-start;
        background-color: rgba(0, 0, 0, 0.5);
        z-index: 2000;
        overflow-y: auto;
        padding: 20px;
    `;
    
    // 生成差异HTML
    let diffHtml = '';
    
    // 处理添加的键
    if (diff.added.length > 0) {
        diffHtml += `
            <div class="diff-section added" style="margin-bottom: 24px;">
                <h4 style="margin: 0 0 12px 0; color: #52c41a; font-size: 16px; font-weight: 600;">
                    <i class="fas fa-plus-circle"></i> 新增关卡 (${diff.added.length}个)
                </h4>
                <div style="background: #f6ffed; border: 1px solid #b7eb8f; border-radius: 6px; padding: 12px;">
                    <ul style="margin: 0; padding-left: 20px;">
                        ${diff.added.map(key => `<li>${key}</li>`).join('')}
                    </ul>
                </div>
            </div>
        `;
    }
    
    // 处理移除的键
    if (diff.removed.length > 0) {
        diffHtml += `
            <div class="diff-section removed" style="margin-bottom: 24px;">
                <h4 style="margin: 0 0 12px 0; color: #ff4d4f; font-size: 16px; font-weight: 600;">
                    <i class="fas fa-minus-circle"></i> 移除关卡 (${diff.removed.length}个)
                </h4>
                <div style="background: #fff2f0; border: 1px solid #ffccc7; border-radius: 6px; padding: 12px;">
                    <ul style="margin: 0; padding-left: 20px;">
                        ${diff.removed.map(key => `<li>${key}</li>`).join('')}
                    </ul>
                </div>
            </div>
        `;
    }
    
    // 处理修改的键
    if (diff.modified.length > 0) {
        diffHtml += `
            <div class="diff-section modified" style="margin-bottom: 24px;">
                <h4 style="margin: 0 0 12px 0; color: #faad14; font-size: 16px; font-weight: 600;">
                    <i class="fas fa-edit"></i> 修改关卡 (${diff.modified.length}个)
                </h4>
                <div style="background: #fffbe6; border: 1px solid #ffe58f; border-radius: 6px; padding: 12px;">
                    ${diff.modified.map(item => `
                        <div style="margin-bottom: 16px; border-bottom: 1px dashed #ffe58f; padding-bottom: 12px;">
                            <h5 style="margin: 0 0 8px 0; font-size: 14px; font-weight: 600;">关卡: ${item.key}</h5>
                            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px;">
                                <div>
                                    <div style="font-size: 12px; color: #8c8c8c; margin-bottom: 4px;">被覆盖版本</div>
                                    <pre style="background: white; border: 1px solid #d9d9d9; border-radius: 4px; padding: 8px; font-size: 12px; overflow-x: auto; margin: 0;">
${JSON.stringify(item.before, null, 2)}</pre>
                                </div>
                                <div>
                                    <div style="font-size: 12px; color: #8c8c8c; margin-bottom: 4px;">提交版本</div>
                                    <pre style="background: white; border: 1px solid #d9d9d9; border-radius: 4px; padding: 8px; font-size: 12px; overflow-x: auto; margin: 0;">
${JSON.stringify(item.after, null, 2)}</pre>
                                </div>
                            </div>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    }
    
    // 如果没有差异
    if (diff.added.length === 0 && diff.removed.length === 0 && diff.modified.length === 0) {
        diffHtml += `
            <div class="diff-section" style="margin-bottom: 24px;">
                <h4 style="margin: 0 0 12px 0; color: #1890ff; font-size: 16px; font-weight: 600;">
                    <i class="fas fa-check-circle"></i> 无差异
                </h4>
                <div style="background: #e6f7ff; border: 1px solid #91d5ff; border-radius: 6px; padding: 12px; text-align: center;">
                    两个版本的关卡数据完全相同
                </div>
            </div>
        `;
    }
    
    modal.innerHTML = `
        <div class="modal-content" style="background: white; border-radius: 8px; padding: 24px; max-width: 800px; width: 100%; box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2); margin: 20px auto;">
            <div class="modal-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px;">
                <h3 style="margin: 0; font-size: 20px; font-weight: 600;">
                    <i class="fas fa-exchange-alt me-2"></i>版本对比结果
                </h3>
                <button type="button" class="close" onclick="closeModal(this);" style="background: none; border: none; font-size: 24px; cursor: pointer; color: #999;">
                    <span aria-hidden="true">&times;</span>
                </button>
            </div>
            <div class="modal-body">
                <div class="version-info" style="background: #f5f5f5; border-radius: 6px; padding: 16px; margin-bottom: 24px;">
                    <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
                        <div>
                            <div style="font-weight: 600;">提交版本</div>
                            <div style="font-size: 14px; color: #666;">${version1.json_name} - ${version1.cloud_version || `v${version1.created_at.substring(0, 10)}`}</div>
                            <div style="font-size: 12px; color: #999;">${new Date(version1.created_at).toLocaleString('zh-CN')}</div>
                        </div>
                        <div style="display: flex; align-items: center; font-size: 18px; color: #999;">
                            <i class="fas fa-exchange-alt"></i>
                        </div>
                        <div style="text-align: right;">
                            <div style="font-weight: 600;">被覆盖版本</div>
                            <div style="font-size: 14px; color: #666;">${version2.json_name} - ${version2.cloud_version || `v${version2.created_at.substring(0, 10)}`}</div>
                            <div style="font-size: 12px; color: #999;">${new Date(version2.created_at).toLocaleString('zh-CN')}</div>
                        </div>
                    </div>
                </div>
                ${diffHtml}
            </div>
            <div class="modal-footer" style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 24px;">
                <button type="button" class="btn btn-secondary" onclick="closeModal(this);" style="padding: 8px 16px; background: #f0f0f0; color: #333; border: 1px solid #d9d9d9; border-radius: 4px; cursor: pointer;">关闭</button>
                <button type="button" class="btn btn-primary" onclick="exportDiffResult();" style="padding: 8px 16px; background: linear-gradient(135deg, #4fa8fb 0%, #87c5ff 100%); color: white; border: none; border-radius: 4px; cursor: pointer;">
                    <i class="fas fa-download"></i> 导出差异
                </button>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
}

// 关闭模态框
function closeModal(element) {
    const modal = element.closest('.modal-overlay');
    if (modal) {
        modal.remove();
    }
}

// 显示通知
function showNotification(message, type = 'info') {
    // 确保message存在且为字符串
    if (!message || typeof message !== 'string') {
        console.error('通知消息必须是字符串');
        return;
    }
    
    // 确保type为有效值
    const validTypes = ['info', 'success', 'warning', 'error'];
    if (!validTypes.includes(type)) {
        type = 'info';
    }
    
    // 确保document对象存在
    if (!document) {
        console.error('document对象不存在，无法显示通知');
        return;
    }
    // 创建通知元素
    const notification = document.createElement('div');
    notification.className = `alert alert-${type} alert-dismissible fade show`;
    notification.style.cssText = `
        position: fixed;
        top: 30px;
        left: 40%;
        transform: translateX(-50%);
        z-index: 1050;
        min-width: 300px;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
    `;
    notification.innerHTML = `
        ${message}
        <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
    `;
    
    // 添加到页面
    document.body.appendChild(notification);
    
    // 3秒后自动关闭
    setTimeout(() => {
        notification.classList.remove('show');
        notification.classList.add('fade');
        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 150);
    }, 3000);
}

// 显示错误信息
function showError(message) {
    showNotification(message, 'error');
}

// 导出差异结果
function exportDiffResult() {
    // 模拟导出功能
    showNotification('差异结果导出功能开发中', 'info');
}

// 确保函数在全局作用域可用
window.VersionComparison = {
    generateJsonDiff,
    showDiffResult,
    closeModal,
    showNotification,
    showError,
    exportDiffResult
};
