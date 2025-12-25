// 全局状态
let currentState = {
    selectedJson: null,
    allImages: [],
    filteredImages: [],
    levelImages: [],
    selectedTags: [],
    tagImages: [],
    currentCategory: null,
    selectedCategoryTags: {} // 记录每个分类选择的标签
};

// API 基础 URL
const API_BASE_URL = '/api/image-review';

// 初始化
document.addEventListener('DOMContentLoaded', function() {
    loadUserInfo();
    initializeSampleData();
    
    // 初始化下拉菜单
    const dropdownElementList = [].slice.call(document.querySelectorAll('.dropdown-toggle'));
    const dropdownList = dropdownElementList.map(function (dropdownToggleEl) {
        return new bootstrap.Dropdown(dropdownToggleEl);
    });
});

// 加载用户信息
function loadUserInfo() {
    const username = localStorage.getItem('username') || '张三';
    const userRole = localStorage.getItem('userRole') || '图片评审员';
    
    const usernameElement = document.getElementById('username');
    if (usernameElement) {
        usernameElement.textContent = username;
    }
    const userRoleElement = document.getElementById('userRole');
    if (userRoleElement) {
        userRoleElement.textContent = userRole;
    }
    const userAvatarElement = document.getElementById('userAvatar');
    if (userAvatarElement) {
        userAvatarElement.textContent = username.charAt(0);
    }
}

// 初始化示例数据
function initializeSampleData() {
    // 生成50个示例图片
    currentState.allImages = [];
    for (let i = 1; i <= 50; i++) {
        const tags = [];
        if (i % 3 !== 0) tags.push(`风格${i % 3}`);
        if (i % 5 !== 0) tags.push(`主题${i % 5}`);
        if (i % 7 !== 0) tags.push(`颜色${i % 7}`);
        
        currentState.allImages.push({
            id: i,
            name: `image_${String(i).padStart(3, '0')}.png`,
            url: `https://picsum.photos/100/80?random=${i}`,
            tags: tags,
            used: i % 4 !== 0, // 75%的图片被使用过
            size: `${Math.floor(Math.random() * 500) + 100}KB`
        });
    }
    
    currentState.filteredImages = [...currentState.allImages];
    updateImageStats();
}

// 更新图片统计
function updateImageStats() {
    const totalCount = currentState.allImages.length;
    const filteredCount = currentState.filteredImages.length;
    const selectedCount = currentState.levelImages.length;
    const tagImageCount = currentState.tagImages.length;
    
    const imageCountElement = document.getElementById('imageCount');
    if (imageCountElement) {
        imageCountElement.textContent = `${filteredCount}张图片`;
    }
    const selectedCountElement = document.getElementById('selectedCount');
    if (selectedCountElement) {
        selectedCountElement.textContent = `已选${selectedCount}张`;
    }
    const previewCountElement = document.getElementById('previewCount');
    if (previewCountElement) {
        previewCountElement.textContent = `${selectedCount}张图片`;
    }
    const tagImageCountElement = document.getElementById('tagImageCount');
    if (tagImageCountElement) {
        tagImageCountElement.textContent = `${tagImageCount}张图片`;
    }
}

// 打开JSON选择弹窗
function openJsonModal() {
    document.getElementById('jsonModal').style.display = 'flex';
    loadJsonFiles();
}

// 加载JSON文件列表
async function loadJsonFiles() {
    try {
        // 模拟API调用
        await new Promise(resolve => setTimeout(resolve, 300));
        
        // 模拟数据
        const jsonFiles = [
            { id: 1, name: 'level_basic_001.json', modified: '2024-01-15 14:30', size: '2.3MB', type: '普通关卡' },
            { id: 2, name: 'level_daily_001.json', modified: '2024-01-16 09:15', size: '1.8MB', type: '每日关卡' },
            { id: 3, name: 'level_special_001.json', modified: '2024-01-17 11:45', size: '3.2MB', type: '特殊关卡' },
            { id: 4, name: 'level_basic_002.json', modified: '2024-01-14 16:20', size: '2.1MB', type: '普通关卡' },
            { id: 5, name: 'level_tutorial.json', modified: '2024-01-13 10:10', size: '1.5MB', type: '教程关卡' }
        ];
        
        renderJsonList(jsonFiles);
    } catch (error) {
        console.error('加载JSON文件失败:', error);
        showNotification('加载JSON文件失败', 'error');
    }
}

// 渲染JSON列表
function renderJsonList(jsonFiles) {
    const listContainer = document.getElementById('jsonList');
    listContainer.innerHTML = '';
    
    if (jsonFiles.length === 0) {
        listContainer.innerHTML = `
            <div class="empty-state" style="padding: 40px 20px;">
                <i class="fas fa-folder-open"></i>
                <p>暂无JSON文件</p>
            </div>
        `;
        return;
    }
    
    jsonFiles.forEach(json => {
        const isSelected = currentState.selectedJson && currentState.selectedJson.id === json.id;
        const div = document.createElement('div');
        div.className = `json-item ${isSelected ? 'selected' : ''}`;
        div.innerHTML = `
            <div class="json-name">${json.name}</div>
            <div class="json-meta">
                <span>${json.type}</span> • 
                <span>${json.size}</span> • 
                <span>修改: ${json.modified}</span>
            </div>
        `;
        div.onclick = () => selectJsonFile(json);
        listContainer.appendChild(div);
    });
}

// 选择JSON文件
function selectJsonFile(json) {
    currentState.selectedJson = json;
    const currentJsonNameElement = document.getElementById('currentJsonName');
    if (currentJsonNameElement) {
        currentJsonNameElement.textContent = json.name;
    }
    const currentJsonInfoElement = document.getElementById('currentJsonInfo');
    if (currentJsonInfoElement) {
        currentJsonInfoElement.style.display = 'block';
    }
    
    // 更新预览标题
    const previewTitleElement = document.getElementById('previewTitle');
    if (previewTitleElement) {
        previewTitleElement.textContent = `关卡预览 - ${json.name}`;
    }
    
    // 真实加载关卡数据
    loadLevelData(json.name);
    closeJsonModal();
    
    // 重置标签列表
    currentState.selectedCategoryTags = {};
    
    // 重置筛选条件
    currentState.filteredImages = [...currentState.allImages];
    
    // 重置下拉按钮文本
    const filterBtn = document.getElementById('filterDropdownBtn');
    if (filterBtn) {
        filterBtn.innerHTML = `未使用/未分类 <i class="fas fa-chevron-down"></i>`;
    }
    
    // 清空搜索框
    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
        searchInput.value = '';
    }
    
    // 刷新页面显示
    document.getElementById('noImagesMessage').style.display = 'none';
    renderImageGrid();
    loadLevelPreview();
    
    showNotification(`已加载JSON文件: ${json.name}`, 'success');
}

// 加载关卡数据
async function loadLevelData(jsonName) {
    try {
        // 调用API获取JSON文件内容
        const response = await fetch(`/api/level/get-json-file-content/?filename=${jsonName}`);
        if (!response.ok) {
            throw new Error(`HTTP错误!状态: ${response.status}`);
        }
        
        const jsonContent = await response.json();
        
        // 从JSON内容中提取所有图片名称
        const levelImages = [];
        
        // 假设JSON内容中有levels数组，每个level有pngName字段
        if (jsonContent.levels && Array.isArray(jsonContent.levels)) {
            jsonContent.levels.forEach(level => {
                if (level.pngName) {
                    // 提取实际文件名（去掉jigs/前缀）
                    const actualFilename = level.pngName.replace('jigs/', '');
                    // 查找对应的图片对象
                    const image = currentState.allImages.find(img => img.name === actualFilename);
                    if (image) {
                        levelImages.push(image);
                    }
                }
            });
        }
        
        // 更新levelImages
        currentState.levelImages = levelImages;
        
        // 更新图片的使用状态
        currentState.allImages.forEach(img => {
            img.used = levelImages.some(levelImg => levelImg.id === img.id);
        });
        
    } catch (error) {
        console.error('加载关卡数据失败:', error);
        showNotification('加载关卡数据失败', 'error');
        
        // 加载失败时清空levelImages
        currentState.levelImages = [];
    }
}

// 渲染图片网格
function renderImageGrid() {
    const grid = document.getElementById('imageGrid');
    
    if (currentState.filteredImages.length === 0) {
        grid.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-search"></i>
                <p>未找到符合条件的图片</p>
                <button class="btn btn-outline-primary mt-3" onclick="resetFilter()">
                    显示全部图片
                </button>
            </div>
        `;
        return;
    }
    
    grid.innerHTML = '';
    
    currentState.filteredImages.forEach(image => {
        const isInLevel = currentState.levelImages.some(img => img.id === image.id);
        const isUnused = !image.used;
        const div = document.createElement('div');
        div.className = `image-item ${isInLevel ? 'selected' : ''} ${isUnused ? 'unused' : ''}`;
        div.innerHTML = `
            <img src="${image.url}" alt="${image.name}" 
                 onclick="addToLevelPreview(${image.id})"></img>
            <div class="image-name">${image.name}</div>
            <div style="font-size: 10px; color: #8c8c8c; margin-top: 4px;">
                ${image.tags.length > 0 ? image.tags.slice(0, 2).join(', ') : '无标签'}
            </div>
        `;
        grid.appendChild(div);
    });
    
    updateImageStats();
}

// 打开标签选择弹窗
function openTagModal() {
    document.getElementById('tagModal').style.display = 'flex';
    loadTagCategories();
}

// 加载标签分类
async function loadTagCategories() {
    try {
        // 模拟API调用
        await new Promise(resolve => setTimeout(resolve, 300));
        
        // 模拟数据
        const categories = [
            { id: 1, name: '风格', icon: 'fas fa-palette', tags: ['卡通', '写实', '像素', '手绘', '矢量', '3D渲染'] },
            { id: 2, name: '主题', icon: 'fas fa-mountain', tags: ['科幻', '奇幻', '现代', '古代', '自然', '城市'] },
            { id: 3, name: '颜色', icon: 'fas fa-fill-drip', tags: ['红色系', '蓝色系', '绿色系', '暖色系', '冷色系', '黑白'] },
            { id: 4, name: '难度', icon: 'fas fa-signal', tags: ['简单', '中等', '困难', '专家'] },
            { id: 5, name: '类型', icon: 'fas fa-shapes', tags: ['背景', '角色', '道具', '特效', 'UI元素'] }
        ];
        
        renderTagCategories(categories);
    } catch (error) {
        console.error('加载标签分类失败:', error);
        showNotification('加载标签分类失败', 'error');
    }
}

// 渲染标签分类
function renderTagCategories(categories) {
    const container = document.getElementById('tagCategories');
    container.innerHTML = '';
    
    categories.forEach(category => {
        const div = document.createElement('div');
        const isActive = currentState.currentCategory && currentState.currentCategory.id === category.id;
        div.className = `tag-category-item ${isActive ? 'active' : ''}`;
        div.innerHTML = `
            <i class="${category.icon}"></i>
            <span style="margin-left: 8px;">${category.name}</span>
        `;
        div.onclick = (event) => showTagContent(category, event);
        container.appendChild(div);
    });
    
    // 默认显示第一个分类
    if (categories.length > 0 && !currentState.currentCategory) {
        showTagContent(categories[0]);
    }
}

// 显示标签内容
function showTagContent(category, event) {
    currentState.currentCategory = category;
    
    // 更新分类激活状态
    document.querySelectorAll('.tag-category-item').forEach(item => {
        item.classList.remove('active');
    });
    
    // 为当前选中的分类添加激活状态
    if (event && event.currentTarget) {
        event.currentTarget.classList.add('active');
    }
    
    const contentDiv = document.getElementById('tagContent');
    contentDiv.innerHTML = `
        <h6 style="margin-bottom: 16px;">${category.name}</h6>
        <div>
            ${category.tags.map(tag => {
                const isSelected = currentState.selectedCategoryTags[category.name] === tag;
                return `
                    <div class="tag-option ${isSelected ? 'selected' : ''}" 
                         onclick="selectTagInCategory('${category.name}', '${tag}', event)">
                        <input type="radio" 
                               name="category_${category.id}" 
                               value="${tag}"
                               ${isSelected ? 'checked' : ''}>
                        <span>${tag}</span>
                    </div>
                `;
            }).join('')}
        </div>
    `;
}

// 在分类中选择标签
function selectTagInCategory(category, tag, event) {
    // 一个分类只能选择一个标签
    currentState.selectedCategoryTags[category] = tag;
    
    // 更新UI - 移除所有选中状态
    document.querySelectorAll('.tag-option').forEach(option => {
        option.classList.remove('selected');
    });
    
    // 为当前选中的标签添加选中状态
    if (event && event.currentTarget) {
        event.currentTarget.classList.add('selected');
    }
    
    updateSelectedTagsPreview();
}

// 更新已选标签预览
function updateSelectedTagsPreview() {
    const previewDiv = document.getElementById('selectedTagsPreview');
    const tags = Object.entries(currentState.selectedCategoryTags);
    
    previewDiv.innerHTML = tags.map(([category, tag]) => `
        <div class="tag-chip">
            <span>${category}: ${tag}</span>
            <span class="remove-btn" onclick="removeTag('${category}')">×</span>
        </div>
    `).join('');
    
    // 同时更新主界面的已选标签显示
    updateMainSelectedTags();
}

// 更新主界面已选标签
function updateMainSelectedTags() {
    const container = document.getElementById('selectedTagsContainer');
    const tags = Object.entries(currentState.selectedCategoryTags);
    
    if (tags.length === 0) {
        container.innerHTML = `
            <div class="empty-state" id="noTagsMessage" style="display: block; padding: 0;">
                <i class="fas fa-tags"></i>
                <p>未选择标签</p>
            </div>
        `;
        return;
    }
    
    document.getElementById('noTagsMessage').style.display = 'none';
    
    container.innerHTML = tags.map(([category, tag]) => `
        <div class="tag-chip">
            <span>${category}: ${tag}</span>
            <span class="remove-btn" onclick="removeTag('${category}')">×</span>
        </div>
    `).join('');
}

// 移除标签
function removeTag(category) {
    delete currentState.selectedCategoryTags[category];
    updateSelectedTagsPreview();
    updateMainSelectedTags();
    
    // 重新筛选图片
    filterImagesByTags();
}

// 确认标签选择
function confirmTags() {
    closeTagModal();
    filterImagesByTags();
}

// 根据标签筛选图片
function filterImagesByTags() {
    const tags = Object.values(currentState.selectedCategoryTags);
    
    if (tags.length === 0) {
        // 隐藏标签图片区域
        document.getElementById('tagImageSection').style.display = 'none';
        document.getElementById('tagImagesGrid').innerHTML = '';
        return;
    }
    
    // 筛选包含任意一个选中标签的图片
    currentState.tagImages = currentState.allImages.filter(image => {
        return tags.some(tag => image.tags.includes(tag));
    });
    
    // 显示标签相关图片区域
    document.getElementById('tagImageSection').style.display = 'block';
    renderTagImages();
}

// 渲染标签相关图片
function renderTagImages() {
    const grid = document.getElementById('tagImagesGrid');
    
    if (currentState.tagImages.length === 0) {
        grid.innerHTML = `
            <div class="empty-state" style="grid-column: 1/-1; padding: 20px;">
                <i class="fas fa-tag"></i>
                <p>没有找到相关图片</p>
            </div>
        `;
        return;
    }
    
    grid.innerHTML = '';
    
    currentState.tagImages.forEach(image => {
        const div = document.createElement('div');
        div.className = 'image-item';
        div.innerHTML = `
            <img src="${image.url}" alt="${image.name}" 
                 onclick="addToLevelPreview(${image.id})">
            <div class="image-name">${image.name}</div>
        `;
        grid.appendChild(div);
    });
    
    updateImageStats();
}

// 清除标签筛选
function clearTagFilter() {
    currentState.selectedCategoryTags = {};
    updateMainSelectedTags();
    document.getElementById('tagImageSection').style.display = 'none';
    showNotification('已清除标签筛选', 'info');
}

// 搜索图片
function filterImages() {
    const searchTerm = document.getElementById('searchInput').value.toLowerCase();
    
    if (!searchTerm) {
        currentState.filteredImages = [...currentState.allImages];
    } else {
        currentState.filteredImages = currentState.allImages.filter(image => 
            image.name.toLowerCase().includes(searchTerm)
        );
    }
    
    renderImageGrid();
}

// 筛选未使用图片
function filterUnusedImages() {
    const tags = Object.values(currentState.selectedCategoryTags);
    let filteredImages = [];
    
    if (tags.length > 0) {
        // 如果有已选标签，只显示这些标签下的未使用图片
        filteredImages = currentState.filteredImages.filter(image => !image.used);
    } else {
        // 如果没有已选标签，显示所有未使用图片
        filteredImages = currentState.allImages.filter(image => !image.used);
    }
    
    currentState.filteredImages = filteredImages;
    renderImageGrid();
    showNotification('已筛选出未使用图片', 'info');
    
    // 更新下拉按钮文本
    const filterBtn = document.getElementById('filterDropdownBtn');
    if (filterBtn) {
        filterBtn.innerHTML = `未使用 <i class="fas fa-chevron-down"></i>`;
    }
}

// 筛选未分类图片
function filterUncategorizedImages() {
    const tags = Object.values(currentState.selectedCategoryTags);
    let filteredImages = [];
    
    if (tags.length > 0) {
        // 如果有已选标签，只显示这些标签下的未分类图片
        filteredImages = currentState.filteredImages.filter(image => 
            image.tags.length === 0
        );
    } else {
        // 如果没有已选标签，显示所有未分类图片
        filteredImages = currentState.allImages.filter(image => 
            image.tags.length === 0
        );
    }
    
    currentState.filteredImages = filteredImages;
    renderImageGrid();
    showNotification('已筛选出未分类图片', 'info');
    
    // 更新下拉按钮文本
    const filterBtn = document.getElementById('filterDropdownBtn');
    if (filterBtn) {
        filterBtn.innerHTML = `未分类 <i class="fas fa-chevron-down"></i>`;
    }
}

// 重置筛选
function resetFilter() {
    currentState.filteredImages = [...currentState.allImages];
    document.getElementById('searchInput').value = '';
    renderImageGrid();
    showNotification('已重置筛选条件', 'info');
    
    // 更新下拉按钮文本为默认值
    const filterBtn = document.getElementById('filterDropdownBtn');
    if (filterBtn) {
        filterBtn.innerHTML = `未使用/未分类 <i class="fas fa-chevron-down"></i>`;
    }
}

// 添加图片到关卡预览
function addToLevelPreview(imageId) {
    const image = currentState.allImages.find(img => img.id === imageId);
    if (image && !currentState.levelImages.some(img => img.id === imageId)) {
        currentState.levelImages.push(image);
        loadLevelPreview();
        
        // 标记为已使用
        image.used = true;
        
        // 更新中间列表中的选中状态
        renderImageGrid();
        
        showNotification(`已添加图片: ${image.name}`, 'success');
    }
}

// 加载关卡预览
function loadLevelPreview() {
    const grid = document.getElementById('levelPreviewGrid');
    
    if (currentState.levelImages.length === 0) {
        document.getElementById('noPreviewMessage').style.display = 'flex';
        grid.innerHTML = '';
        updateImageStats();
        return;
    }
    
    document.getElementById('noPreviewMessage').style.display = 'none';
    grid.innerHTML = '';
    
    currentState.levelImages.forEach(image => {
        const div = document.createElement('div');
        div.className = 'image-item';
        div.innerHTML = `
            <img src="${image.url}" alt="${image.name}">
            <div class="image-name">${image.name}</div>
            <button class="btn btn-sm btn-danger w-100 mt-1" 
                    onclick="removeFromPreview(${image.id})"><i class="fas fa-trash"></i> 移除</button>
        `;
        grid.appendChild(div);
    });
    
    updateImageStats();
}

// 从预览中移除图片
function removeFromPreview(imageId) {
    const imageIndex = currentState.levelImages.findIndex(img => img.id === imageId);
    if (imageIndex > -1) {
        const removedImage = currentState.levelImages[imageIndex];
        currentState.levelImages.splice(imageIndex, 1);
        loadLevelPreview();
        renderImageGrid();
        showNotification(`已移除图片: ${removedImage.name}`, 'warning');
    }
}

// 清空预览
function clearPreview() {
    if (currentState.levelImages.length === 0) return;
    
    if (confirm(`确定要清空所有${currentState.levelImages.length}张图片吗？`)) {
        currentState.levelImages = [];
        loadLevelPreview();
        renderImageGrid();
        showNotification('已清空所有预览图片', 'info');
    }
}

// 保存关卡
async function saveLevel() {
    if (!currentState.selectedJson) {
        showNotification('请先选择JSON文件', 'warning');
        return;
    }
    
    if (currentState.levelImages.length === 0) {
        showNotification('请至少添加一张图片到关卡', 'warning');
        return;
    }
    
    const saveData = {
        jsonId: currentState.selectedJson.id,
        images: currentState.levelImages.map(img => img.id),
        tags: currentState.selectedCategoryTags
    };
    
    try {
        // 模拟API调用
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        showNotification('保存成功！', 'success');
    } catch (error) {
        console.error('保存失败:', error);
        showNotification('保存失败', 'error');
    }
}

// 上传到云端
async function uploadToCloud() {
    if (!currentState.selectedJson) {
        showNotification('请先选择JSON文件', 'warning');
        return;
    }
    
    const confirmUpload = confirm(`确定要将关卡上传到云端吗？\n文件: ${currentState.selectedJson.name}\n图片数量: ${currentState.levelImages.length}`);
    if (!confirmUpload) return;
    
    try {
        // 模拟上传过程
        showNotification('正在上传到云端...', 'info');
        
        await new Promise(resolve => setTimeout(resolve, 2000));
        
        showNotification('上传成功！', 'success');
    } catch (error) {
        console.error('上传失败:', error);
        showNotification('上传失败', 'error');
    }
}

// 打开导出弹窗
function openExportModal() {
    if (!currentState.selectedJson) {
        showNotification('请先选择JSON文件', 'warning');
        return;
    }
    
    document.getElementById('exportModal').style.display = 'flex';
}

// 选择导出选项
function selectExportOption(option) {
    document.querySelectorAll('.export-option').forEach(el => {
        el.classList.remove('selected');
    });
    event.currentTarget.classList.add('selected');
    
    document.querySelector(`input[value="${option}"]`).checked = true;
}

// 导出关卡
async function exportLevels() {
    const exportOption = document.querySelector('input[name="exportOption"]:checked').value;
    const fileName = currentState.selectedJson.name.replace('.json', '');
    
    try {
        showNotification('正在生成导出文件...', 'info');
        
        // 模拟导出过程
        await new Promise(resolve => setTimeout(resolve, 1500));
        
        // 模拟下载文件
        const blob = new Blob([`模拟导出文件内容 - ${exportOption === 'split' ? '拆分导出' : '整体导出'}`], { type: 'application/zip' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = exportOption === 'split' ? `${fileName}_split.zip` : `${fileName}_all.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        
        showNotification('导出成功！', 'success');
    } catch (error) {
        console.error('导出失败:', error);
        showNotification('导出失败', 'error');
    }
    
    closeExportModal();
}

// 关闭弹窗
function closeJsonModal() {
    document.getElementById('jsonModal').style.display = 'none';
}

function closeTagModal() {
    document.getElementById('tagModal').style.display = 'none';
}

function closeExportModal() {
    document.getElementById('exportModal').style.display = 'none';
}

// JSON文件搜索
function filterJsonFiles(searchTerm) {
    const items = document.querySelectorAll('.json-item');
    items.forEach(item => {
        const text = item.textContent.toLowerCase();
        item.style.display = text.includes(searchTerm.toLowerCase()) ? '' : 'none';
    });
}

// 显示通知
function showNotification(message, type = 'info') {
    // 移除现有的通知
    const existingNotification = document.querySelector('.notification');
    if (existingNotification) {
        existingNotification.remove();
    }
    
    // 创建新通知
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.innerHTML = `
        <div style="
            position: fixed;
            bottom: 20px;
            right: 30px;
            background: ${type === 'success' ? '#52c41a' : type === 'error' ? '#ff4d4f' : type === 'warning' ? '#faad14' : '#1890ff'};
            color: white;
            padding: 12px 20px;
            border-radius: 6px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.15);
            z-index: 10000;
            display: flex;
            align-items: center;
            gap: 10px;
            animation: slideIn 0.3s ease-out;
        ">
            <i class="fas ${type === 'success' ? 'fa-check-circle' : type === 'error' ? 'fa-exclamation-circle' : type === 'warning' ? 'fa-exclamation-triangle' : 'fa-info-circle'}"></i>
            <span>${message}</span>
        </div>
    `;
    
    document.body.appendChild(notification);
    
    // 3秒后自动移除
    setTimeout(() => {
        notification.style.animation = 'slideOut 0.3s ease-in forwards';
        setTimeout(() => notification.remove(), 300);
    }, 3000);
    
    // 添加CSS动画
    if (!document.querySelector('#notification-styles')) {
        const style = document.createElement('style');
        style.id = 'notification-styles';
        style.textContent = `
            @keyframes slideIn {
                from { transform: translateX(100%); opacity: 0; }
                to { transform: translateX(0); opacity: 1; }
            }
            @keyframes slideOut {
                from { transform: translateX(0); opacity: 1; }
                to { transform: translateX(100%); opacity: 0; }
            }
        `;
        document.head.appendChild(style);
    }
}

// 添加键盘快捷键
document.addEventListener('keydown', function(event) {
    // Ctrl+S 保存
    if (event.ctrlKey && event.key === 's') {
        event.preventDefault();
        saveLevel();
    }
    
    // Ctrl+O 打开JSON选择
    if (event.ctrlKey && event.key === 'o') {
        event.preventDefault();
        openJsonModal();
    }
    
    // Ctrl+E 导出
    if (event.ctrlKey && event.key === 'e') {
        event.preventDefault();
        openExportModal();
    }
    
    // Escape 关闭所有弹窗
    if (event.key === 'Escape') {
        closeJsonModal();
        closeTagModal();
        closeExportModal();
    }
});