// 全局状态
let currentState = {
    selectedJson: null,
    allImages: [],
    filteredImages: [],
    levelImages: [],
    selectedTags: [],
    tagImages: [],
    currentCategory: null,
    selectedCategoryTags: {}, // 记录每个分类选择的标签
    // 分页相关变量
    pageSize: 50, // 每页显示50张图片，减少初始加载数量
    currentPage: 1,
    isLoading: false,
    hasMore: true,
    // JSON关卡数据
    jsonLevels: {},
    // 当前展示的关卡数据
    currentDisplayLevels: [],
    // 未保存修改标志
    hasUnsavedChanges: false,
    // 缓存相关变量
    imageCacheVersion: "v1",
    imageCacheExpiry: 24 * 60 * 60 * 1000, // 缓存1天
    imageTagsLoaded: false
};

// IndexedDB相关常量
const DB_NAME = 'JigToolImageCache';
const DB_VERSION = 2;
const STORE_NAME = 'images';
const JSON_RECORDS_STORE_NAME = 'jsonRecords';
const CACHE_INFO_KEY = 'cache_info';

// IndexedDB连接缓存，避免频繁打开和关闭数据库
let dbConnection = null;

// 打开IndexedDB连接
async function openDB() {
    // 如果已经有打开的连接，直接返回
    if (dbConnection) {
        return dbConnection;
    }
    
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        
        request.onerror = (event) => {
            console.error('打开IndexedDB失败:', event.target.error);
            reject(event.target.error);
        };
        
        request.onsuccess = (event) => {
            dbConnection = event.target.result;
            resolve(dbConnection);
            
            // 监听数据库连接关闭事件
            dbConnection.onclose = () => {
                dbConnection = null;
                console.log('IndexedDB连接已关闭');
            };
        };
        
        request.onupgradeneeded = (event) => {
            const db = event.target.result;
            
            // 创建图片存储
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                const imageStore = db.createObjectStore(STORE_NAME, { keyPath: 'name' });
                imageStore.createIndex('id', 'id', { unique: true });
                imageStore.createIndex('used', 'used', { unique: false });
            }
            
            // 创建缓存信息存储
            if (!db.objectStoreNames.contains('cacheInfo')) {
                const cacheInfoStore = db.createObjectStore('cacheInfo', { keyPath: 'key' });
            }
            
            // 创建JSON记录存储
            if (!db.objectStoreNames.contains(JSON_RECORDS_STORE_NAME)) {
                const jsonRecordsStore = db.createObjectStore(JSON_RECORDS_STORE_NAME, { keyPath: 'id' });
                jsonRecordsStore.createIndex('filename', 'filename', { unique: false });
                jsonRecordsStore.createIndex('saveTime', 'saveTime', { unique: false });
            }
        };
    });
}

// 获取缓存的图片数据
async function getCachedImageData() {
    try {
        const db = await openDB();
        const transaction = db.transaction([STORE_NAME, 'cacheInfo'], 'readonly');
        const imageStore = transaction.objectStore(STORE_NAME);
        const cacheInfoStore = transaction.objectStore('cacheInfo');
        
        const imagesRequest = imageStore.getAll();
        const cacheInfoRequest = cacheInfoStore.get('cache_info');
        
        return new Promise((resolve) => {
            transaction.oncomplete = () => {
                // 不再关闭数据库连接，使用连接缓存
                const cachedImages = imagesRequest.result || [];
                const cacheInfo = cacheInfoRequest.result;
                
                if (cachedImages.length === 0 || !cacheInfo) {
                    resolve(null);
                    return;
                }
                
                // 检查版本和过期时间
                if (cacheInfo.version !== currentState.imageCacheVersion) {
                    console.log('图片缓存版本不匹配，需要刷新');
                    resolve(null);
                    return;
                }
                
                const now = Date.now();
                if (now - cacheInfo.timestamp > cacheInfo.expiry) {
                    console.log('图片缓存已过期，需要刷新');
                    resolve(null);
                    return;
                }
                
                resolve({ data: { images: cachedImages, tags: cacheInfo.tags || {} }, ...cacheInfo });
            };
        });
    } catch (error) {
        console.error('获取图片缓存失败:', error);
        return null;
    }
}

// 设置图片数据缓存
async function setCachedImageData(data) {
    try {
        const db = await openDB();
        
        // 精简图片数据，只保留必要字段
        const simplifiedImages = data.images.map(img => ({
            id: img.id,
            name: img.name,
            url: img.url,
            thumbnail_url: img.thumbnail_url,
            used: img.used
        }));
        
        // 保存缓存信息
        const cacheInfo = {
            key: 'cache_info',
            version: currentState.imageCacheVersion,
            timestamp: Date.now(),
            expiry: currentState.imageCacheExpiry,
            tags: data.tags
        };
        
        return new Promise((resolve, reject) => {
            // 创建事务
            const transaction = db.transaction([STORE_NAME, 'cacheInfo'], 'readwrite');
            const imageStore = transaction.objectStore(STORE_NAME);
            const cacheInfoStore = transaction.objectStore('cacheInfo');
            
            // 监听事务完成事件
            transaction.oncomplete = () => {
                console.log('图片缓存已更新，共缓存', simplifiedImages.length, '张图片');
                resolve(true);
            };
            
            transaction.onerror = () => {
                console.error('设置图片缓存失败:', transaction.error);
                reject(transaction.error);
            };
            
            // 先清除现有缓存
            const clearRequest = imageStore.clear();
            
            clearRequest.onsuccess = () => {
                // 清除成功后，批量保存图片数据
                simplifiedImages.forEach(image => {
                    imageStore.put(image);
                });
                
                // 保存缓存信息
                cacheInfoStore.put(cacheInfo);
            };
            
            clearRequest.onerror = () => {
                console.error('清除现有缓存失败:', clearRequest.error);
            };
        });
    } catch (error) {
        console.error('设置图片缓存失败:', error);
        return false;
    }
}

// 检查缓存是否有效
async function isCacheValid() {
    const cachedData = await getCachedImageData();
    return !!cachedData;
}

// 清除图片缓存
async function clearImageCache() {
    try {
        const db = await openDB();
        
        return new Promise((resolve, reject) => {
            const transaction = db.transaction([STORE_NAME, 'cacheInfo'], 'readwrite');
            const imageStore = transaction.objectStore(STORE_NAME);
            const cacheInfoStore = transaction.objectStore('cacheInfo');
            
            // 监听事务完成事件
            transaction.oncomplete = () => {
                console.log('图片缓存已清除');
                resolve(true);
            };
            
            transaction.onerror = () => {
                console.error('清除图片缓存失败:', transaction.error);
                reject(transaction.error);
            };
            
            // 执行清除操作
            imageStore.clear();
            cacheInfoStore.delete('cache_info');
        });
    } catch (error) {
        console.error('清除图片缓存失败:', error);
        return false;
    }
}

// 检查IndexedDB是否可用
function isIndexedDBAvailable() {
    return 'indexedDB' in window;
}

// 更新缓存状态显示
async function updateCacheStatus() {
    const cacheStatusEl = document.getElementById('cache-status');
    const cacheIconEl = document.getElementById('cache-icon');
    const cacheTextEl = document.getElementById('cache-text');
    
    if (!cacheStatusEl || !cacheIconEl || !cacheTextEl) return;
    
    let isValid = false;
    let cachedData = null;
    
    // 检查IndexedDB是否可用
    if (isIndexedDBAvailable()) {
        try {
            isValid = await isCacheValid();
            if (isValid) {
                cachedData = await getCachedImageData();
            }
        } catch (error) {
            console.error('检查缓存状态失败:', error);
        }
    }
    
    if (isValid && cachedData) {
        const cachedTime = new Date(cachedData.timestamp);
        const formattedTime = cachedTime.toLocaleString('zh-CN');
        
        cacheIconEl.className = 'fas fa-sync-alt text-success';
        cacheTextEl.textContent = `已缓存 (${formattedTime})`;
        cacheStatusEl.style.color = '#52c41a';
    } else {
        cacheIconEl.className = 'fas fa-sync-alt text-warning';
        cacheTextEl.textContent = '未缓存';
        cacheStatusEl.style.color = '#faad14';
    }
}

// 刷新图片缓存
async function refreshImageCache() {
    console.log('手动刷新图片缓存');
    
    // 更新缓存状态显示
    const cacheTextEl = document.getElementById('cache-text');
    if (cacheTextEl) {
        cacheTextEl.textContent = '刷新中...';
    }
    
    // 清除现有缓存
    await clearImageCache();
    
    // 重新加载图片数据
    await loadImagesFromApi(true);
    
    // 更新缓存状态显示
    setTimeout(async () => {
        await updateCacheStatus();
    }, 1000);
}

// 最近替换图片存储
let recentlyReplacedImages = [];
// 当前选中的关卡数据API 基础 URL
const API_BASE_URL = '/api/level';

// 获取认证头
function getAuthHeaders() {
    const accessToken = localStorage.getItem('accessToken');
    return {
        ...(accessToken ? { 'Authorization': `Bearer ${accessToken}` } : {})
    };
}

// 统一的API调用函数，支持令牌刷新
async function apiCall(url, options = {}) {
    // 设置默认选项
    const defaultOptions = {
        headers: {
            ...getAuthHeaders()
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
        return null;
    }
}

// 图片和标签路径配置
// 注意：前端不直接使用这些路径，而是通过API获取数据
const CONFIG = {
    imagePath: '/Users/red/Documents/JigSol.Image/关卡图片库',
    tagPath: '/Users/red/Documents/JigSol.Image/关卡图片库/tags',
    jsonPath: '/Users/red/Documents/json'
};

// 初始化

document.addEventListener('DOMContentLoaded', function() {
    loadUserInfo();
    
    // 初始化下拉菜单
    const dropdownElementList = [].slice.call(document.querySelectorAll('.dropdown-toggle'));
    const dropdownList = dropdownElementList.map(function (dropdownToggleEl) {
        return new bootstrap.Dropdown(dropdownToggleEl);
    });
    
    // 添加事件委托，处理关卡卡片的拖拽事件
    const levelCardsContainer = document.getElementById('levelCardsContainer');
    if (levelCardsContainer) {
        // 拖拽经过事件
        levelCardsContainer.addEventListener('dragover', function(e) {
            const levelCard = e.target.closest('.level-card');
            if (levelCard) {
                handleLevelCardDragOver.call(levelCard, e);
            }
        });
        
        // 放置事件
        levelCardsContainer.addEventListener('drop', function(e) {
            const levelCard = e.target.closest('.level-card');
            if (levelCard) {
                handleLevelCardDrop.call(levelCard, e);
            }
        });
    }
    
    // 检查URL参数
    const urlParams = new URLSearchParams(window.location.search);
    const editRecordId = urlParams.get('editRecord');
    const jsonParam = urlParams.get('json');
    const versionParam = urlParams.get('version');
    
    // 先初始化数据（加载图片和JSON文件列表），再处理URL参数
    initializeData(editRecordId || jsonParam ? false : true)
        .then(() => {
            if (editRecordId) {
                // 初始化完成后，加载本地记录
                return loadJsonFromLocalRecord(parseInt(editRecordId));
            } else if (jsonParam) {
                // 初始化完成后，从云端加载指定的JSON文件
                return loadJsonFromCloud(jsonParam);
            }
        });
});

// 从云端加载JSON文件
async function loadJsonFromCloud(jsonFileName, versionId = null) {
    try {
        let levelsData;
        let versionInfo = null;
        
        if (versionId) {
            // 根据版本ID加载特定版本的JSON文件

            
            // 调用get_json_file_content接口，传递version_id参数获取指定版本的JSON内容
            const response = await apiCall(`${API_BASE_URL}/get-json-file-content/?filename=${encodeURIComponent(jsonFileName)}&version_id=${encodeURIComponent(versionId)}`);
            if (!response) return;
            
            const data = await response.json();
            
            // 检查是否是错误响应
            if (data.error) {
                console.error(`加载失败: ${data.error}`);
                return;
            }
            
            // 确保返回的数据是对象
            if (typeof data === 'object' && data !== null) {
                levelsData = data;
                // 尝试从响应中获取版本信息，如果有的话
                versionInfo = { cloud_version: `v${versionId}` };
            } else {
                console.error(`加载的JSON文件格式不正确: ${jsonFileName}`);
                return;
            }
        } else {
            // 原始逻辑：根据文件名加载最新版本的JSON文件

            
            // 直接读取JSON文件内容
            const response = await apiCall(`${API_BASE_URL}/get-json-file-content/?filename=${encodeURIComponent(jsonFileName)}`);
            if (!response) return;
            
            const data = await response.json();
            
            // 确保jsonContent是正确的格式
            levelsData = data;
            // 检查是否是从服务器返回的格式（包含levels属性）
            if (data.levels) {
                levelsData = data.levels;
            }
        }
        
        // 确保levelsData是对象
        if (typeof levelsData === 'object' && levelsData !== null) {
            // 深拷贝云端数据，确保修改的是本地副本，不会直接影响云端数据
            currentState.jsonLevels = JSON.parse(JSON.stringify(levelsData));
            
            // 重置未保存修改标志，因为加载了新的JSON文件
            currentState.hasUnsavedChanges = false;
            
            // 设置选中的JSON信息
            currentState.selectedJson = {
                id: -1, // 云端JSON文件没有本地ID
                name: jsonFileName,
                modified: versionInfo ? new Date(versionInfo.created_at || versionInfo.push_time || Date.now()).toLocaleString('zh-CN') : new Date().toLocaleString('zh-CN'),
                size: '未知',
                type: '云端文件',
                version: versionInfo ? versionInfo.cloud_version || `v${versionId}` : undefined
            };
            
            // 将选中的JSON文件存储到localStorage中，用于页面刷新后恢复
            localStorage.setItem('selectedJson', JSON.stringify(currentState.selectedJson));
            
            // 更新预览标题
            const previewTitleEl = document.getElementById('previewTitle');
            if (previewTitleEl) {
                if (versionInfo) {
                    previewTitleEl.textContent = `关卡预览 - ${jsonFileName} (${versionInfo.cloud_version || `v${versionId}`})`;
                } else {
                    previewTitleEl.textContent = `关卡预览 - ${jsonFileName}`;
                }
            }
            
            // 更新当前JSON名称显示
            const currentJsonNameEl = document.getElementById('currentJsonName');
            if (currentJsonNameEl) {
                currentJsonNameEl.textContent = jsonFileName;
            }
            
            const currentJsonInfoEl = document.getElementById('currentJsonInfo');
            if (currentJsonInfoEl) {
                currentJsonInfoEl.style.display = 'block';
            }
            
            // 计算实际的关卡数量（忽略非数字键）
            const actualLevelCount = Object.keys(levelsData).filter(key => !isNaN(Number(key))).length;

            
            // 设置默认关卡展示区间为1到50并自动加载，减少初始加载数量
            const levelStartInputEl = document.getElementById('levelStartInput');
            const levelEndInputEl = document.getElementById('levelEndInput');
            if (levelStartInputEl) {
                levelStartInputEl.value = '1';
            }
            if (levelEndInputEl) {
                levelEndInputEl.value = '50';
            }
            
            // 清除图片URL缓存，确保生成最新的图片URL
            ImageUtils.clearUrlCache();
            loadLevelRange();
            
            // 从JSON中提取所有使用的图片名称
            const usedImageNames = new Set();
            Object.values(levelsData).forEach(level => {
                if (level.pngName) {
                    // 提取实际文件名（去掉jigs/前缀）
                    const actualFilename = level.pngName.replace('jigs/', '');
                    usedImageNames.add(actualFilename);
                }
            });
            
            // 更新所有图片的使用状态
            currentState.allImages.forEach(img => {
                img.used = usedImageNames.has(img.name);
            });
            
            // 更新图片的绿框状态，不重新加载图片列表
            updateImageGreenFrames();
            

        } else {
            console.error('JSON文件格式不正确，无法解析关卡数据');
        }
    } catch (error) {
        console.error('从云端加载JSON文件失败:', error);
    }
}

// 从本地记录加载JSON
async function loadJsonFromLocalRecord(recordId) {
    try {
        // 获取本地保存记录
        const records = await getLocalSaveRecords();
        const record = records.find(r => r.id === recordId);
        
        if (record) {
            // 解析JSON内容
            let jsonContent = JSON.parse(record.content);
            
            // 确保jsonContent是正确的格式
            let levelsData = jsonContent;
            // 检查是否是从服务器返回的格式（包含levels属性）
            if (jsonContent.levels) {
                levelsData = jsonContent.levels;
            }
            
            // 设置当前JSON数据 - 深拷贝确保修改的是本地副本
            currentState.jsonLevels = JSON.parse(JSON.stringify(levelsData));
            
            // 重置未保存修改标志，因为加载了新的JSON文件
            currentState.hasUnsavedChanges = false;
            
            // 设置选中的JSON信息
            currentState.selectedJson = {
                id: recordId,
                name: record.filename,
                modified: record.saveTime,
                size: `${formatFileSize(record.size)}`,
                type: '本地记录'
            };
            
            // 更新UI显示
            const currentJsonNameEl = document.getElementById('currentJsonName');
            if (currentJsonNameEl) {
                currentJsonNameEl.textContent = record.filename;
            }
            
            const currentJsonInfoEl = document.getElementById('currentJsonInfo');
            if (currentJsonInfoEl) {
                currentJsonInfoEl.style.display = 'block';
            }
            
            // 从JSON中提取所有使用的图片名称
            const usedImageNames = new Set();
            Object.values(levelsData).forEach(level => {
                if (level.pngName) {
                    // 提取实际文件名（去掉jigs/前缀）
                    const actualFilename = level.pngName.replace('jigs/', '');
                    usedImageNames.add(actualFilename);
                }
            });
            
            // 更新所有图片的使用状态
            currentState.allImages.forEach(image => {
                image.used = usedImageNames.has(image.name);
            });
            
            // 重新渲染图片网格，以便显示正确的绿色边框
            renderImageGrid();
            
            // 设置默认关卡展示区间为1到50，减少初始加载数量
            const levelStartInputEl = document.getElementById('levelStartInput');
            const levelEndInputEl = document.getElementById('levelEndInput');
            if (levelStartInputEl) {
                levelStartInputEl.value = '1';
            }
            if (levelEndInputEl) {
                levelEndInputEl.value = '50';
            }
            
            // 清除图片URL缓存，确保生成最新的图片URL
            ImageUtils.clearUrlCache();
            
            // 加载关卡展示区间
            loadLevelRange();
        } else {
            console.error('未找到指定的本地记录');
        }
    } catch (error) {
        console.error('从本地记录加载JSON失败:', error);
    }
}

// 格式化文件大小
function formatFileSize(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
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
        top: 20px;
        left: 30%;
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

// 加载用户信息
function loadUserInfo() {
    const username = localStorage.getItem('username') || '张三';
    const userRole = localStorage.getItem('userRole') || '图片评审员';
    const isSuperUser = localStorage.getItem('isSuperUser') === 'true';
    
    // 存储用户角色信息到全局变量
    window.isSuperUser = isSuperUser;
    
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
    
    // 控制审核中心菜单项的显示
    const reviewCenterItem = document.getElementById('review-center-item');
    if (reviewCenterItem) {
        reviewCenterItem.style.display = isSuperUser ? 'block' : 'none';
    }
}



// 获取用户提交记录
async function getUserSubmissions() {
    try {
        const response = await apiCall(`${API_BASE_URL}/user-submissions/`);
        
        if (response && response.ok) {
            const data = await response.json();
            return data.submissions || [];
        } else {
            console.error('获取提交记录失败:', response ? response.status : '未知错误');
            return [];
        }
    } catch (error) {
        console.error('获取提交记录时发生错误:', error);
        return [];
    }
}

// 显示提交记录
async function showSubmissionRecords(container) {
    // 显示加载状态
    container.innerHTML = `
        <div style="display: flex; justify-content: center; align-items: center; padding: 40px;">
            <div class="spinner-border" role="status">
                <span class="sr-only">加载中...</span>
            </div>
        </div>
    `;
    
    // 获取提交记录
    const submissions = await getUserSubmissions();
    
    if (submissions.length === 0) {
        container.innerHTML = `
            <div style="text-align: center; padding: 40px; color: #999;">
                <i class="fas fa-file-alt" style="font-size: 48px; margin-bottom: 16px;"></i>
                <p>暂无提交记录</p>
            </div>
        `;
        return;
    }
    
    // 渲染提交记录列表
    const recordsHtml = submissions.map(submission => {
        // 状态样式映射
        const statusConfig = {
            pending: { text: '待审核', class: 'badge-warning', icon: 'fas fa-clock' },
            rejected: { text: '已拒绝', class: 'badge-danger', icon: 'fas fa-times-circle' },
            approved: { text: '已通过', class: 'badge-success', icon: 'fas fa-check-circle' },
            pushed: { text: '已推送', class: 'badge-info', icon: 'fas fa-cloud-upload-alt' }
        };
        
        const config = statusConfig[submission.status] || statusConfig.pending;
        
        // 渲染推送相关信息
        const pushInfoHtml = submission.status === 'pushed' ? `
            <div style="background: #e6f7ff; border: 1px solid #91d5ff; border-radius: 6px; padding: 12px; margin-top: 12px;">
                <div style="font-weight: 600; color: #1890ff; margin-bottom: 8px; font-size: 13px;">
                    <i class="fas fa-cloud"></i> 推送信息
                </div>
                <div style="font-size: 13px; color: #1890ff; line-height: 1.6;">
                    <div><i class="fas fa-user"></i> 推送者: ${submission.pushed_by || '未知'}</div>
                    <div><i class="fas fa-clock"></i> 推送时间: ${new Date(submission.push_time).toLocaleString('zh-CN')}</div>
                    <div><i class="fas fa-code-branch"></i> 云端版本: ${submission.cloud_version || '未知'}</div>
                    <div><i class="fas fa-sort-numeric-up"></i> 版本序号: ${submission.version_number || '1'}</div>
                </div>
            </div>
        ` : '';
        
        return `
            <div style="border: 1px solid #e0e0e0; border-radius: 8px; padding: 16px; margin-bottom: 12px;">
                <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px;">
                    <div>
                        <h5 style="margin: 0 0 8px 0; font-size: 16px; font-weight: 600;">${submission.json_name}</h5>
                        <div style="font-size: 13px; color: #666;">提交时间: ${new Date(submission.created_at).toLocaleString('zh-CN')}</div>
                        <div style="font-size: 13px; color: #666;">提交者: ${submission.created_by || '未知'}</div>
                    </div>
                    <div class="badge ${config.class}" style="background: ${config.class === 'badge-warning' ? '#faad14' : config.class === 'badge-danger' ? '#ff4d4f' : config.class === 'badge-success' ? '#52c41a' : '#1890ff'}; color: white; padding: 4px 8px; border-radius: 12px; font-size: 12px; display: flex; align-items: center; gap: 4px;">
                        <i class="${config.icon}"></i> ${config.text}
                    </div>
                </div>
                ${submission.status === 'rejected' && submission.rejection_reason ? `
                    <div style="background: #fff1f0; border: 1px solid #ffccc7; border-radius: 6px; padding: 12px; margin-top: 12px;">
                        <div style="font-weight: 600; color: #cf1322; margin-bottom: 8px; font-size: 13px;">
                            <i class="fas fa-exclamation-circle"></i> 拒绝原因
                        </div>
                        <div style="font-size: 13px; color: #cf1322;">${submission.rejection_reason}</div>
                    </div>
                ` : ''}
                ${pushInfoHtml}
                <div style="font-size: 12px; color: #999; margin-top: 8px;">任务ID: ${submission.task_id}</div>
            </div>
        `;
    }).join('');
    
    container.innerHTML = recordsHtml;
}



// 跳转到云端管理页面
function goToCloudManagement() {
    // 跳转到云端管理页面
    window.location.href = '/admin/cloud/';
    // 提示用户（如果页面不存在）
    setTimeout(() => {
        const currentUrl = window.location.pathname;
        if (!currentUrl.startsWith('/admin/cloud')) {

        }
    }, 500);
}

// 关闭模态框通用函数
function closeModal(element) {
    // 找到最外层的模态框容器
    const modalOverlay = element.closest('.modal-overlay') || element;
    if (modalOverlay) {
        modalOverlay.remove();
    }
}

// 最近替换区域显示状态
let isRecentlyReplacedSectionVisible = false;

// 切换最近替换区域显示状态
function toggleRecentlyReplacedSection() {
    isRecentlyReplacedSectionVisible = !isRecentlyReplacedSectionVisible;
    const section = document.getElementById('recentlyReplacedSection');
    const btn = document.getElementById('recentlyReplacedBtn');
    
    if (isRecentlyReplacedSectionVisible) {
        section.style.display = 'block';
        btn.classList.remove('btn-info');
        btn.classList.add('btn-primary');
    } else {
        section.style.display = 'none';
        btn.classList.remove('btn-primary');
        btn.classList.add('btn-info');
    }
}

// 初始渲染最近替换图片
renderRecentlyReplacedImages();

// 添加最近替换图片
function addRecentlyReplacedImage(image, levelNumber) {
    // 检查图片是否已经在最近替换列表中
    const existingIndex = recentlyReplacedImages.findIndex(item => item.image.name === image.name);
    if (existingIndex >= 0) {
        // 如果已存在，更新时间戳和关卡信息
        recentlyReplacedImages[existingIndex].timestamp = Date.now();
        recentlyReplacedImages[existingIndex].levelNumber = levelNumber;
    } else {
        // 如果不存在，添加到列表开头
        recentlyReplacedImages.unshift({
            image: image,
            timestamp: Date.now(),
            levelNumber: levelNumber
        });
    }
    
    // 清理超过10分钟的记录
    cleanupRecentlyReplacedImages();
    
    // 如果区域可见，重新渲染
    if (isRecentlyReplacedSectionVisible) {
        renderRecentlyReplacedImages();
    }
}

// 清理超过10分钟的最近替换图片
function cleanupRecentlyReplacedImages() {
    const tenMinutesAgo = Date.now() - 5 * 60 * 1000;
    recentlyReplacedImages = recentlyReplacedImages.filter(item => item.timestamp > tenMinutesAgo);
}

// 渲染最近替换图片
function renderRecentlyReplacedImages() {
    const container = document.getElementById('recentlyReplacedGrid');
    
    if (recentlyReplacedImages.length === 0) {
        container.innerHTML = `
            <div class="empty-state" style="text-align: center; padding: 20px 0;">
                <i class="fas fa-clock" style="font-size: 32px; color: #ccc; margin-bottom: 8px;"></i>
                <p style="margin: 0; color: #999; font-size: 14px;">暂无最近替换的图片</p>
            </div>
        `;
        return;
    }
    
    // 渲染最近替换的图片
    const imagesHtml = recentlyReplacedImages.map(item => {
        // 计算替换时间
        const timeDiff = Date.now() - item.timestamp;
        const minutes = Math.floor(timeDiff / (1000 * 60));
        const seconds = Math.floor((timeDiff % (1000 * 60)) / 1000);
        const timeStr = minutes > 0 ? `${minutes}分钟${seconds}秒前` : `${seconds}秒前`;
        
        // 截断图片名称，长度大于10时显示省略号
        const shortName = item.image.name.length > 10 ? item.image.name.substring(0, 10) + '...' : item.image.name;
        const isUnused = !item.image.used;
        
        // SVG占位符
        const placeholderSvg = `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 300'%3E%3Crect width='200' height='300' fill='%23f5f5f5'/%3E%3Ctext x='50%25' y='50%25' text-anchor='middle' dy='.3em' font-size='20' fill='%23999'%3E${item.image.name.substring(0, 5)}%3C/text%3E%3C/svg%3E`;
        
        return `
            <div class="image-item ${isUnused ? 'unused' : ''}">
                <div class="image-container" style="width: 100%; margin-bottom: 8px; background-color: #f5f5f5; border-radius: 4px; overflow: hidden; position: relative; padding-top: 150%;">
                    <div class="image-loading" style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); color: #999;">
                        <i class="fas fa-spinner fa-spin"></i>
                    </div>
                    <img data-src="${ImageUtils.getImageUrl(item.image.name)}" 
                         src="${placeholderSvg}" 
                         alt="${item.image.name}" 
                         draggable="true" 
                         data-image-id="${item.image.id}" 
                         class="lazy"
                         style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; object-fit: contain; max-width: 300px; max-height: 450px; border-radius: 4px; cursor: grab; transition: transform 0.3s ease, opacity 0.3s ease; background-color: white; opacity: 1; image-rendering: -webkit-optimize-contrast; image-rendering: pixelated;">
                    <div class="image-error" style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); color: #ff4d4f; display: none;">
                        <i class="fas fa-image"></i>
                    </div>
                    <div class="recently-replaced-time" style="position: absolute; bottom: 0; left: 0; right: 0; background: linear-gradient(transparent, rgba(0, 0, 0, 0.7)); color: white; padding: 24px 12px 8px; font-size: 12px; font-weight: 500; pointer-events: none;">
                        ${timeStr}
                    </div>
                    <div class="drag-hint" style="position: absolute; top: 8px; right: 8px; background: rgba(0, 0, 0, 0.6); color: white; padding: 4px 8px; border-radius: 12px; font-size: 10px; opacity: 0; transition: opacity 0.3s ease; pointer-events: none;">
                        <i class="fas fa-grip-vertical"></i> 拖拽替换
                    </div>
                </div>
                <div class="image-name" title="${item.image.name}">
                    ${shortName}
                    
                </div>
            </div>
        `;
    }).join('');
    
    container.innerHTML = imagesHtml;
    
    // 添加拖拽事件监听
    const images = container.querySelectorAll('.image-item img');
    images.forEach(img => {
        img.addEventListener('dragstart', handleImageDragStart);
        
        // 观察图片元素
        if (lazyLoadObserver) {
            lazyLoadObserver.observe(img);
        }
    });
    
    // 添加悬停效果
    const items = container.querySelectorAll('.image-item');
    items.forEach(item => {
        item.addEventListener('mouseenter', () => {
            const img = item.querySelector('img');
            const dragHint = item.querySelector('.drag-hint');
            
            if (img) {
                img.style.transform = 'scale(1.05)';
            }
            if (dragHint) {
                dragHint.style.opacity = '1';
            }
        });
        
        item.addEventListener('mouseleave', () => {
            const img = item.querySelector('img');
            const dragHint = item.querySelector('.drag-hint');
            
            if (img) {
                img.style.transform = 'scale(1)';
            }
            if (dragHint) {
                dragHint.style.opacity = '0';
            }
        });
    });
}

// 定期清理最近替换图片（每30秒）
setInterval(cleanupRecentlyReplacedImages, 3000000);

// 初始化数据
async function initializeData(restoreSelectedJson = true) {
    // 先加载JSON文件，不等待图片加载完成
    await loadJsonFiles();
    
    // 初始化筛选下拉框选项显示
    updateMainSelectedTags();
    
    // 只在需要时恢复选中的JSON文件
    if (restoreSelectedJson) {
        try {
            // 检查当前是否已经有选中的JSON文件，如果有则不再恢复
            if (!currentState.selectedJson) {
                // 尝试从localStorage中恢复选中的JSON文件
                const savedJson = localStorage.getItem('selectedJson');
                if (savedJson) {
                    const parsedJson = JSON.parse(savedJson);
                    // 简化恢复逻辑：直接使用保存的JSON信息，不再重新请求检查
                    // 这样可以避免额外的API请求，提高加载速度
                    selectJsonFile(parsedJson);
                }
            }
        } catch (error) {
            console.error('恢复选中的JSON文件失败:', error);
            // 如果恢复失败，清除localStorage中的存储
            localStorage.removeItem('selectedJson');
        }
    }
    
    // 更新缓存状态显示
    updateCacheStatus();
    
    // 在后台加载图片，不阻塞页面初始化
    loadImagesFromApi();
    
    // 在后台执行数据迁移，不阻塞页面初始化
    migrateDataFromLocalStorage().catch(error => {
        console.error('数据迁移失败:', error);
    });
}

// 从API加载图片列表
async function loadImagesFromApi(forceRefresh = false, pageSize = 1000) {
    try {
        // 清空当前图片列表，准备重新加载
        currentState.allImages = [];
        currentState.filteredImages = [];
        
        // 清除图片URL缓存，以便重新生成正确的URL
        ImageUtils.imageUrlCache.clear();
        
        // 重置标签加载标志
        currentState.imageTagsLoaded = false;
        
        // 检查IndexedDB是否可用
        if (isIndexedDBAvailable()) {
            // 检查缓存是否有效，并且不是强制刷新
            if (!forceRefresh && await isCacheValid()) {
                console.log('使用缓存的图片数据');
                const cachedData = await getCachedImageData();
                
                // 直接使用缓存的图片数据
                currentState.allImages = cachedData.data.images;
                currentState.filteredImages = [...currentState.allImages];
                
                // 更新图片统计
                updateImageStats();
                
                // 加载缓存的标签数据
                if (cachedData.data.tags) {
                    updateImagesWithCachedTags(cachedData.data.tags);
                    currentState.imageTagsLoaded = true;
                } else {
                    // 如果缓存中没有标签数据，从API加载
                    await loadImageTags();
                }
                
                // 如果当前有选中的JSON文件，重新渲染关卡列表，确保图片能够正确显示
                if (currentState.selectedJson) {
                    renderLevelCards();
                }
                
                // 所有图片加载完成后，调用renderImageGrid初始化网格
                renderImageGrid();
                
                return; // 缓存有效，直接返回
            }
        }
        
        console.log('从API分页加载图片数据');
        // 缓存无效或强制刷新，从API获取数据
        let page = 1;
        let hasMoreImages = true;
        let allImages = [];
        let formattedImages = [];
        
        // 设置最大加载页数，避免一次性加载过多图片
        const maxPages = 20; // 最多加载20页，共20,000张图片
        let loadedPages = 0;
        
        while (hasMoreImages && loadedPages < maxPages) {
            console.log(`加载第 ${page} 页图片数据`);
            const apiUrl = `${API_BASE_URL}/get-image-library/?page=${page}&page_size=${pageSize}`;
            const response = await apiCall(apiUrl);
            if (!response) {
                hasMoreImages = false;
                continue;
            }
            const data = await response.json();
            
            if (data.images && Array.isArray(data.images) && data.images.length > 0) {
                // 转换图片数据格式
                const pageImages = data.images.map((img, index) => ({
                    id: (page - 1) * pageSize + index + 1,
                    name: img.filename,
                    url: img.url,
                    thumbnail_url: img.thumbnail_url, // 添加缩略图URL
                    path: img.path,
                    tags: [], // 后续从标签文件中获取
                    used: false,
                    size: `${Math.round(img.size / 1024)}KB`
                }));
                
                // 添加到所有图片列表
                allImages = [...allImages, ...data.images];
                formattedImages = [...formattedImages, ...pageImages];
                
                // 更新当前状态，实现渐进式加载
                currentState.allImages = formattedImages;
                currentState.filteredImages = [...formattedImages];
                
                // 更新图片统计
                updateImageStats();
                
                // 检查是否还有更多图片（如果返回的图片数量小于pageSize，说明是最后一页）
                hasMoreImages = data.images.length === pageSize;
                page++;
                loadedPages++;
                
                // 每加载两页，更新一次UI，提高用户体验
                if (loadedPages % 2 === 0) {
                    console.log(`已加载 ${formattedImages.length} 张图片，正在更新UI...`);
                    // 如果当前有选中的JSON文件，重新渲染关卡列表
                    if (currentState.selectedJson) {
                        renderLevelCards();
                    }
                    // 调用renderImageGrid更新图片网格
                    renderImageGrid();
                }
            } else {
                hasMoreImages = false;
            }
        }
        
        if (formattedImages.length > 0) {
            console.log(`图片加载完成，共加载 ${formattedImages.length} 张图片`);
            
            // 清除图片URL缓存，以便重新生成正确的URL
            ImageUtils.clearUrlCache();
            
            // 加载所有图片的标签信息
            await loadImageTags();
            
            // 如果当前有选中的JSON文件，重新渲染关卡列表，确保图片能够正确显示
            if (currentState.selectedJson) {
                renderLevelCards();
            }
            
            // 所有图片加载完成后，调用renderImageGrid初始化网格
            renderImageGrid();
        }
    } catch (error) {
        console.error('加载图片列表失败:', error);
    }
}

// 加载所有图片的标签信息
async function loadImageTags() {
    try {
        // 直接获取所有标签分类和标签，兼容原有API
        const categoriesApiUrl = `${API_BASE_URL}/get-tags-from-folder/`;
        const categoriesResponse = await apiCall(categoriesApiUrl);
        if (!categoriesResponse) return;
        
        const categoriesData = await categoriesResponse.json();
        
        if (categoriesData.categories && Array.isArray(categoriesData.categories)) {
            // 创建一个映射：图片名 -> 标签列表
            const imageToTagsMap = new Map();
            
            // 遍历所有图片，初始化映射
            currentState.allImages.forEach(image => {
                imageToTagsMap.set(image.name, []);
            });
            
            // 获取所有标签名称
            const allTags = [];
            for (const category of categoriesData.categories) {
                allTags.push(...category.tags);
            }
                
                // 批量获取所有标签对应的图片
                if (allTags.length > 0) {
                    // 分批处理，每批50个标签，避免URL过长
                    const batchSize = 50;
                    for (let i = 0; i < allTags.length; i += batchSize) {
                        const batchTags = allTags.slice(i, i + batchSize);
                        const tagImagesApiUrl = `${API_BASE_URL}/images-by-tags/?tags=${encodeURIComponent(batchTags.join(','))}`;
                        const tagImagesResponse = await apiCall(tagImagesApiUrl);
                        if (!tagImagesResponse) continue;
                        
                        const tagImagesData = await tagImagesResponse.json();
                        
                        if (tagImagesData.images && Array.isArray(tagImagesData.images)) {
                            // 遍历该批次标签下的所有图片
                            for (const tagImageData of tagImagesData.images) {
                                const { image_name, tags } = tagImageData;
                                // 如果图片在我们的图片列表中，添加标签
                                if (imageToTagsMap.has(image_name)) {
                                    const existingTags = imageToTagsMap.get(image_name);
                                    for (const tag of tags) {
                                        // 避免重复添加标签
                                        if (!existingTags.includes(tag)) {
                                            existingTags.push(tag);
                                        }
                                    }
                                    imageToTagsMap.set(image_name, existingTags);
                                }
                            }
                        }
                    }
                }
                
                // 更新所有图片的tags属性
                currentState.allImages.forEach(image => {
                    image.tags = imageToTagsMap.get(image.name) || [];
                });
                
                // 将图片列表和标签数据存入缓存
                const cacheData = {
                    images: currentState.allImages,
                    tags: Object.fromEntries(imageToTagsMap) // 转换Map为对象以便存储
                };
                setCachedImageData(cacheData);
                
                // 更新UI显示
                // 只在首次加载标签时重新渲染，避免重复重置分页
                if (!currentState.imageTagsLoaded) {
                    renderImageGrid();
                    currentState.imageTagsLoaded = true;
                } else {
                    // 否则只更新现有图片的标签，不重置分页
                    updateImageGreenFrames();
                }
        }
        
    } catch (error) {
        console.error('加载图片标签失败:', error);
        // 不显示错误通知，因为这是辅助功能
    }
}

// 使用缓存的标签数据更新图片
function updateImagesWithCachedTags(cachedImageToTagsMap) {
    try {
        // 将缓存的对象转换为Map
        const imageToTagsMap = new Map(Object.entries(cachedImageToTagsMap));
        
        // 更新所有图片的tags属性
        currentState.allImages.forEach(image => {
            image.tags = imageToTagsMap.get(image.name) || [];
        });
        
        // 更新UI显示
        // 只更新现有图片的标签，不重置分页
        updateImageGreenFrames();

    } catch (error) {
        console.error('使用缓存标签更新图片失败:', error);
    }
}



// 显示缺失图片弹窗
function showMissingImagesModal(missingImages) {
    // 创建模态框容器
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
        z-index: 1050;
        background-color: rgba(0, 0, 0, 0.5);
    `;
    
    // 生成缺失图片列表HTML
    const missingImagesHtml = missingImages.map(item => `
        <div style="margin-bottom: 12px;">
            <strong>关卡 ${item.level}</strong>
            <div style="margin-left: 16px;">
                缺失图片: ${item.imageName}
            </div>
        </div>
    `).join('');
    
    modal.innerHTML = `
        <div class="modal-content" style="background: white; border-radius: 8px; padding: 20px; max-width: 500px; width: 100%; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);">
            <div class="modal-header bg-warning text-white" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; padding: 12px 16px; border-radius: 6px 6px 0 0; background: linear-gradient(135deg, #ffd700 0%, #ffed4e 100%);">
                <h5 class="modal-title" style="margin: 0; font-size: 16px;">检测到缺失图片</h5>
                <button type="button" class="close text-white" onclick="closeModal(this);" style="background: none; border: none; font-size: 20px; cursor: pointer;">
                    <span aria-hidden="true">&times;</span>
                </button>
            </div>
            <div class="modal-body" style="padding: 0 16px;">
                <p>以下关卡使用的图片不存在于图片库中:</p>
                ${missingImagesHtml}
                <p style="margin-top: 16px;">是否继续保存？</p>
            </div>
            <div class="modal-footer" style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; padding: 12px 16px 0;">
                <button type="button" class="btn btn-secondary" onclick="closeModal(this);" style="padding: 6px 16px;">取消</button>
                <button type="button" class="btn btn-primary" onclick="closeModal(this); continueSaveJsonToLocal();" style="padding: 6px 16px;">继续保存</button>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
}



// 更新图片统计
function updateImageStats() {
    const totalCount = currentState.allImages.length;
    const filteredCount = currentState.filteredImages.length;
    const tagImageCount = currentState.tagImages.length;
    
    // 确保元素存在再更新
    const imageCountEl = document.getElementById('image-count');
    const previewCountEl = document.getElementById('previewCount');
    const tagImageCountEl = document.getElementById('tagImageCount');
    
    if (imageCountEl) {
        imageCountEl.textContent = `${filteredCount}张图片`;
    }
    if (previewCountEl) {
        previewCountEl.textContent = `${currentState.levelImages.length}张图片`;
    }
    if (tagImageCountEl) {
        tagImageCountEl.textContent = `${tagImageCount}张图片`;
    }
}

// 加载本地JSON记录
async function loadLocalJsonRecords() {
    const records = await getLocalSaveRecords();
    // 转换成本地JSON记录格式，与云端JSON文件格式保持一致
    return records.map(record => ({
        id: record.id,
        name: record.filename,
        modified: record.saveTime,
        size: formatFileSize(record.size),
        type: '本地记录',
        local: true, // 标记为本地记录
        record: record // 保存完整记录信息
    }));
}

// 打开JSON选择弹窗
function openJsonModal() {
    document.getElementById('json-modal').style.display = 'flex';
    
    // 并行加载云端JSON和本地JSON记录
    Promise.all([
        loadJsonFiles(),
        (async () => {
            const localRecords = await loadLocalJsonRecords();
            renderLocalJsonList(localRecords);
        })()
    ]);
}

// 关闭JSON弹窗
function closeJsonModal() {
    document.getElementById('json-modal').style.display = 'none';
}

// 加载JSON文件列表
async function loadJsonFiles() {
    try {
        // 直接从API获取数据，不使用缓存
        const apiUrl = `${API_BASE_URL}/get-json-files/`;
        const response = await apiCall(apiUrl);
        if (!response) return [];
        
        const data = await response.json();
        let jsonFiles = [];
        
        if (data.files && Array.isArray(data.files)) {
            jsonFiles = data.files.map((file, index) => ({
                id: index + 1,
                name: file.name,
                modified: new Date(file.last_modified * 1000).toLocaleString('zh-CN'),
                size: `${Math.round(file.size / 1024)}KB`,
                type: '关卡文件',
                local: false // 标记为云端文件
            }));
        }
        
        renderJsonList(jsonFiles);
        return jsonFiles;
    } catch (error) {
        console.error('加载JSON文件失败:', error);
        return [];
    }
}

// 渲染JSON列表
function renderJsonList(jsonFiles) {
    const listContainer = document.getElementById('json-list');
    listContainer.innerHTML = '';
    
    // 添加云端JSON标题
    const cloudTitle = document.createElement('h5');
    cloudTitle.style.cssText = 'margin: 15px 0 10px; font-size: 16px; font-weight: 600; color: #1890ff; border-bottom: 1px solid #e8e8e8; padding-bottom: 5px;';
    cloudTitle.innerHTML = '<i class="fas fa-cloud"></i> 云端JSON文件';
    listContainer.appendChild(cloudTitle);
    
    if (jsonFiles.length === 0) {
        const emptyState = document.createElement('div');
        emptyState.className = 'empty-state';
        emptyState.style.cssText = 'padding: 20px; color: #999; text-align: center;';
        emptyState.innerHTML = `
            <i class="fas fa-folder-open" style="font-size: 32px; margin-bottom: 10px;"></i>
            <p>暂无云端JSON文件</p>
        `;
        listContainer.appendChild(emptyState);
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

// 渲染本地JSON列表
function renderLocalJsonList(localJsonFiles) {
    const listContainer = document.getElementById('local-json-list');
    listContainer.innerHTML = '';
    
    // 添加本地JSON标题
    const localTitle = document.createElement('h5');
    localTitle.style.cssText = 'margin: 15px 0 10px; font-size: 16px; font-weight: 600; color: #52c41a; border-bottom: 1px solid #e8e8e8; padding-bottom: 5px;';
    localTitle.innerHTML = '<i class="fas fa-database"></i> 本地JSON记录';
    listContainer.appendChild(localTitle);
    
    if (localJsonFiles.length === 0) {
        const emptyState = document.createElement('div');
        emptyState.className = 'empty-state';
        emptyState.style.cssText = 'padding: 20px; color: #999; text-align: center;';
        emptyState.innerHTML = `
            <i class="fas fa-file-alt" style="font-size: 32px; margin-bottom: 10px;"></i>
            <p>暂无本地JSON记录</p>
            <small>您可以保存当前JSON文件到本地记录</small>
        `;
        listContainer.appendChild(emptyState);
        return;
    }
    
    localJsonFiles.forEach(json => {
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
    // 检查当前是否已选中相同的JSON文件，如果是则直接返回，避免重复加载
    if (currentState.selectedJson && currentState.selectedJson.id === json.id) {
        closeJsonModal();
        return;
    }
    
    // 检查是否有未保存的修改
    if (currentState.hasUnsavedChanges) {
        const choice = confirm('您有未保存的修改，是否保存？\n\n确定 - 保存修改并切换文件\n取消 - 放弃修改并切换文件');
        
        if (choice) {
            // 保存修改
            saveJsonToLocal();
        }
        // 无论选择保存还是放弃，都继续切换文件
        // 取消会中断函数执行，不会切换文件
    }
    
    // 确保json对象有完整的属性
    const fullJson = {
        id: json.id || -1,
        name: json.name,
        modified: json.modified || new Date().toLocaleString('zh-CN'),
        size: json.size || '未知',
        type: json.type || '关卡文件',
        local: json.local || false // 标记是否为本地记录
    };
    
    currentState.selectedJson = fullJson;
    
    // 将选中的JSON文件存储到localStorage中，用于页面刷新后恢复
    localStorage.setItem('selectedJson', JSON.stringify(fullJson));
    
    // 更新预览标题
    const previewTitleEl = document.getElementById('previewTitle');
    if (previewTitleEl) {
        previewTitleEl.textContent = `关卡预览 - ${json.name}`;
    }
    
    // 根据JSON类型调用不同的加载函数
    if (json.local) {
        // 本地JSON记录，调用loadJsonFromLocalRecord
        loadJsonFromLocalRecord(json.id);
    } else {
        // 云端JSON文件，调用loadJsonFromCloud，确保每次都从云端加载最新版本
        loadJsonFromCloud(json.name);
    }
    
    closeJsonModal();
    
    // 重置标签列表
    currentState.selectedCategoryTags = {};
    updateMainSelectedTags();
    
    // 重置筛选条件
    currentState.filteredImages = [...currentState.allImages];
    
    // 重置下拉按钮文本
    const filterBtn = document.getElementById('filterDropdownBtn');
    if (filterBtn) {
        filterBtn.innerHTML = `筛选 <i class="fas fa-chevron-down"></i>`;
    }
    
    // 清空搜索框
    const searchInput = document.getElementById('image-search');
    if (searchInput) {
        searchInput.value = '';
    }
    
    // 刷新页面显示
    const noImagesMessageEl = document.getElementById('noImagesMessage');
    if (noImagesMessageEl) {
        noImagesMessageEl.style.display = 'none';
    }
    updateImageStats();
    
    // 设置默认关卡展示区间为1到200
    const levelStartInputEl = document.getElementById('levelStartInput');
    const levelEndInputEl = document.getElementById('levelEndInput');
    if (levelStartInputEl) {
        levelStartInputEl.value = '1';
    }
    if (levelEndInputEl) {
        levelEndInputEl.value = '200';
    }
    

}

// 加载JSON文件内容
async function loadJsonFileContent(jsonFileName) {
    try {
        // 每次都从服务器读取最新的JSON文件内容，不使用缓存

        const response = await apiCall(`${API_BASE_URL}/get-json-file-content/?filename=${encodeURIComponent(jsonFileName)}`);
        if (!response) return;
        
        const data = await response.json();
        
        // 确保jsonContent是正确的格式
        let levelsData = data;
        // 检查是否是从服务器返回的格式（包含levels属性）
        if (data.levels) {
            levelsData = data.levels;
        }
        
        // 确保levelsData是对象
        if (typeof levelsData === 'object' && levelsData !== null) {
            currentState.jsonLevels = levelsData;
            
            // 计算实际的关卡数量（忽略非数字键）
            const actualLevelCount = Object.keys(levelsData).filter(key => !isNaN(Number(key))).length;

            
            // 设置默认关卡展示区间为1到50并自动加载，减少初始加载数量
            const levelStartInputEl = document.getElementById('levelStartInput');
            const levelEndInputEl = document.getElementById('levelEndInput');
            if (levelStartInputEl) {
                levelStartInputEl.value = '1';
            }
            if (levelEndInputEl) {
                levelEndInputEl.value = '50';
            }
            loadLevelRange();
            
            // 从JSON中提取所有使用的图片名称
            const usedImageNames = new Set();
            Object.values(levelsData).forEach(level => {
                if (level.pngName) {
                    // 提取实际文件名（去掉jigs/前缀）
                    const actualFilename = level.pngName.replace('jigs/', '');
                    usedImageNames.add(actualFilename);
                }
            });
            
            // 更新所有图片的使用状态
            currentState.allImages.forEach(img => {
                img.used = usedImageNames.has(img.name);
            });
            
            // 更新图片的绿框状态，不重新加载图片列表
            updateImageGreenFrames();
        } else {
            console.error('JSON文件格式不正确，无法解析关卡数据');
            currentState.jsonLevels = {};
        }
    } catch (error) {
        console.error('加载JSON文件内容失败:', error);
        currentState.jsonLevels = {};
    }
}

// 设置并加载关卡区间
function setLevelRange(start, end) {
    const levelStartInputEl = document.getElementById('levelStartInput');
    const levelEndInputEl = document.getElementById('levelEndInput');
    
    if (levelStartInputEl && levelEndInputEl) {
        levelStartInputEl.value = start;
        levelEndInputEl.value = end;
        loadLevelRange();
    }
}

// 加载关卡展示区间
function loadLevelRange() {
    if (!currentState.selectedJson) {
        console.warn('请先选择JSON文件');
        return;
    }
    
    if (Object.keys(currentState.jsonLevels).length === 0) {
        console.warn('JSON文件中没有关卡数据');
        return;
    }
    
    // 从两个输入框中获取数值
    const levelStartInputEl = document.getElementById('levelStartInput');
    const levelEndInputEl = document.getElementById('levelEndInput');
    
    if (!levelStartInputEl || !levelEndInputEl) {
        console.error('关卡展示区间输入框不存在');
        return;
    }
    
    const startLevel = parseInt(levelStartInputEl.value);
    const endLevel = parseInt(levelEndInputEl.value);
    
    // 验证输入
    if (isNaN(startLevel) || isNaN(endLevel)) {
        console.warn('请输入有效的关卡数值');
        return;
    }
    
    if (startLevel > endLevel) {
        console.warn('开始关卡不能大于结束关卡');
        return;
    }
    
    // 筛选关卡数据
    const displayLevels = [];
    for (let i = startLevel; i <= endLevel; i++) {
        if (currentState.jsonLevels[i]) {
            displayLevels.push({
                level: i,
                ...currentState.jsonLevels[i]
            });
        }
    }
    
    currentState.currentDisplayLevels = displayLevels;
    renderLevelCards();

}

// 渲染关卡卡片
function renderLevelCards() {
    const container = document.getElementById('levelCardsContainer');
    
    // 清除关卡图片相关的缓存，确保生成最新的图片URL
    ImageUtils.clearUrlCache();
    
    if (currentState.currentDisplayLevels.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-gamepad"></i>
                <p>暂无关卡数据</p>
                <button class="btn btn-outline-primary mt-3" onclick="loadLevelRange()">
                    重新加载
                </button>
            </div>
        `;
        return;
    }
    
    // 创建文档片段，减少DOM重绘
    const fragment = document.createDocumentFragment();
    
    // 创建网格容器
    const gridContainer = document.createElement('div');
    gridContainer.style.cssText = 'display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px;';
    
    // 生成关卡卡片HTML字符串
    const cardsHtml = currentState.currentDisplayLevels.map(level => `
        <div class="level-card" 
             data-level="${level.level}"
             style="background: white; border-radius: 12px; padding: 16px; box-shadow: 0 4px 12px rgba(0,0,0,0.08); transition: transform 0.2s; display: flex; flex-direction: column; height: 100%;">
            <!-- 关卡标题 -->
            <h3 style="margin-top: 0; margin-bottom: 8px; text-align: center; color: #333; font-size: 16px; font-weight: 600;">
                关卡 ${level.level}
            </h3>
            
            <!-- 关卡图片 -->
            <div style="display: flex; justify-content: center; margin-bottom: 4px; flex: 5; align-items: center; position: relative;">
                <div class="image-loading" style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); color: #999; display: flex; justify-content: center; align-items: center;">
                    <i class="fas fa-spinner fa-spin"></i>
                </div>
                <img data-src="${getImageUrlFromFilename(level.pngName)}" 
                     src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 300'%3E%3Crect width='200' height='300' fill='%23f5f5f5'/%3E%3Ctext x='50%25' y='50%25' text-anchor='middle' dy='.3em' font-size='20' fill='%23999'%3E关卡图%3C/text%3E%3C/svg%3E" 
                     alt="关卡 ${level.level} 图片" 
                     onclick="openPuzzleEditor('${level.pngName}')"
                     class="lazy"
                     style="max-width: 100%; max-height: 220px; object-fit: contain; border-radius: 8px; border: 1px solid #e0e0e0; cursor: pointer; transition: transform 0.2s; image-rendering: -webkit-optimize-contrast; image-rendering: pixelated; position: relative;"
                     onmouseover="this.style.transform='scale(1.05)';"
                     onmouseout="this.style.transform='scale(1)';">
                <div class="image-error" style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); color: #ff4d4f; display: none; cursor: pointer;" title="点击重试">
                    <i class="fas fa-image"></i>
                    <span style="margin-left: 8px; font-size: 14px;">图片加载失败</span>
                </div>
            </div>
            
            <!-- 关卡信息 -->
            <div style="display: flex; gap: 12px; margin-bottom: 10px; margin-top: 8px; justify-content: space-between;">
                <!-- 难度 -->
                <div style="display: flex; flex-direction: column; gap: 5px; flex: 1;">
                    <label style="font-weight: 600; color: #666; font-size: 13px;">难度:</label>
                    <select onchange="updateDifficulty(${level.level}, this.value)" style="padding: 6px 9px; border: 1px solid #e0e0e0; border-radius: 4px; font-size: 13px; width: 100%; background: white;">
                        <option value="0" ${level.difficulty === '0' ? 'selected' : ''}>简单</option>
                        <option value="1" ${level.difficulty === '1' ? 'selected' : ''}>困难</option>
                    </select>
                </div>
                
                <!-- 尺寸 -->
                <div style="display: flex; flex-direction: column; gap: 5px; flex: 1;">
                    <label style="font-weight: 600; color: #666; font-size: 13px;">尺寸:</label>
                    <select onchange="updatePuzzleSize(${level.level}, this.value)" style="padding: 6px 9px; border: 1px solid #e0e0e0; border-radius: 4px; font-size: 13px; width: 100%; background: white;">
                        <option value="3x3" ${level.piecesSize === '3x3' ? 'selected' : ''}>3x3</option>
                        <option value="4x4" ${level.piecesSize === '4x4' ? 'selected' : ''}>4x4</option>
                        <option value="5x5" ${level.piecesSize === '5x5' ? 'selected' : ''}>5x5</option>
                        <option value="6x6" ${level.piecesSize === '6x6' ? 'selected' : ''}>6x6</option>
                        <option value="7x7" ${level.piecesSize === '7x7' ? 'selected' : ''}>7x7</option>
                        <option value="8x8" ${level.piecesSize === '8x8' ? 'selected' : ''}>8x8</option>
                    </select>
                </div>
            </div>
            
            <!-- 操作按钮 -->
            <div style="display: flex; gap: 8px; align-items: center;">
            </div>
        </div>
    `).join('');
    
    // 使用DOMParser解析HTML字符串
    const parser = new DOMParser();
    const doc = parser.parseFromString(cardsHtml, 'text/html');
    const cards = doc.body.children;
    
    // 将卡片添加到网格容器
    Array.from(cards).forEach(card => {
        gridContainer.appendChild(card);
    });
    
    // 添加到文档片段
    fragment.appendChild(gridContainer);
    
    // 清空容器并添加文档片段（一次DOM操作）
    container.innerHTML = '';
    container.appendChild(fragment);
    
    // 观察关卡图片元素
    const levelImages = container.querySelectorAll('.level-card img');
    // 确保懒加载观察者已初始化
    initLazyLoadObserver();
    levelImages.forEach(img => {
        lazyLoadObserver.observe(img);
    });
}

// 根据文件名获取图片URL
/**
 * 图片处理工具函数，统一处理图片相关操作
 */
const ImageUtils = {
    /**
     * 图片URL缓存，减少重复计算
     * 格式: { [filename_useThumbnail]: url }
     */
    imageUrlCache: new Map(),
    
    /**
     * 提取实际图片文件名（去掉jigs/前缀）
     * @param {string} filename - 带前缀的图片文件名
     * @returns {string} - 实际图片文件名
     */
    extractActualFilename: function(filename) {
        if (!filename) return '';
        // 移除jigs/前缀
        let actualFilename = filename.replace('jigs/', '');
        // 如果文件名包含路径分隔符，只保留最后一部分
        if (actualFilename.includes('/')) {
            actualFilename = actualFilename.split('/').pop();
        }
        if (actualFilename.includes('\\')) {
            actualFilename = actualFilename.split('\\').pop();
        }
        return actualFilename;
    },
    
    /**
     * 在图片库中查找图片对象
     * @param {string} filename - 图片文件名
     * @returns {object|null} - 图片对象或null
     */
    findImage: function(filename) {
        if (!currentState || !currentState.allImages || !filename) {
            return null;
        }
        const actualFilename = this.extractActualFilename(filename);
        return currentState.allImages.find(img => img.name.toLowerCase() === actualFilename.toLowerCase());
    },
    
    /**
     * 根据图片文件名获取图片URL
     * @param {string} filename - 图片文件名，支持带jigs/前缀的格式
     * @param {boolean} useThumbnail - 是否使用缩略图，默认为true
     * @returns {string} - 图片URL，若找不到则返回默认占位图
     */
    getImageUrl: function(filename, useThumbnail = true) {
        // 生成缓存键
        const cacheKey = `${filename}_${useThumbnail}`;
        
        // 检查缓存，如果存在则直接返回
        if (this.imageUrlCache.has(cacheKey)) {
            return this.imageUrlCache.get(cacheKey);
        }
        
        // 确保文件名存在，不存在则返回默认占位图
        if (!filename) {
            const defaultUrl = '/static/placeholder.png';
            this.imageUrlCache.set(cacheKey, defaultUrl);
            return defaultUrl;
        }
        
        // 在图片库中查找对应的图片对象
        const image = this.findImage(filename);
        let url;
        
        // 如果找到图片，返回其URL
        if (image) {
            // 如果useThumbnail为true且图片有thumbnail_url，则返回缩略图URL
            if (useThumbnail && image.thumbnail_url) {
                url = image.thumbnail_url;
            } else {
                // 否则返回原图URL
                url = image.url;
            }
        } else {
            // 提取实际文件名
            const actualFilename = this.extractActualFilename(filename);
            
            // 添加调试日志，记录图片查找失败的详细信息
            console.debug(`ImageUtils.getImageUrl: 未找到图片对象`, {
                filename: filename,
                actualFilename: actualFilename,
                useThumbnail: useThumbnail,
                allImagesLength: currentState.allImages ? currentState.allImages.length : 0,
                isImageInList: currentState.allImages ? currentState.allImages.some(img => img.name === actualFilename) : false
            });
            
            // 如果没有找到，返回一个合理的默认URL
            url = `data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='100' viewBox='0 0 100 100'%3E%3Crect width='100' height='100' fill='%23f0f0f0'/%3E%3Ctext x='50' y='30' font-size='14' text-anchor='middle' dy='.3em' fill='%23ff6b6b' font-weight='bold'%3E图片缺失%3C/text%3E%3Ctext x='50' y='50' font-size='12' text-anchor='middle' dy='.3em' fill='%23666'%3E${encodeURIComponent(actualFilename)}%3C/text%3E%3C/svg%3E`;
        }
        
        // 缓存URL并返回
        this.imageUrlCache.set(cacheKey, url);
        return url;
    },
    
    /**
     * 清除图片URL缓存
     */
    clearUrlCache: function() {
        this.imageUrlCache.clear();
    },
    
    /**
     * 根据文件名清除特定缓存
     * @param {string} filename - 图片文件名
     */
    clearUrlCacheByFilename: function(filename) {
        // 清除该文件名的所有缓存条目（包括缩略图和原图）
        for (const cacheKey of this.imageUrlCache.keys()) {
            if (cacheKey.startsWith(filename + '_')) {
                this.imageUrlCache.delete(cacheKey);
            }
        }
    }
};

// 保留原函数用于向后兼容
function getImageUrlFromFilename(filename, useThumbnail = true) {
    return ImageUtils.getImageUrl(filename, useThumbnail);
}

// 更新关卡难度
function updateDifficulty(levelNumber, newDifficulty) {
    // 更新当前关卡的难度
    if (currentState.jsonLevels[levelNumber]) {
        currentState.jsonLevels[levelNumber].difficulty = newDifficulty;
    }
}

// 更新拼图尺寸
function updatePuzzleSize(levelNumber, newSize) {
    // 更新当前关卡的尺寸
    if (currentState.jsonLevels[levelNumber]) {
        currentState.jsonLevels[levelNumber].piecesSize = newSize;
    }
}

// 打开拼图面板
function openPuzzleEditor(filename) {
    // 确保文件名存在
    if (!filename) {
        showNotification('图片文件名不能为空', 'error');
        return;
    }
    
    // 确保currentState存在
    if (!currentState) {
        showNotification('应用状态未初始化', 'error');
        return;
    }
    
    // 使用ImageUtils工具查找图片
    const image = ImageUtils.findImage(filename);
    
    if (image) {
        // 如果找到图片对象，直接使用
        openPuzzlePanel(image);
    } else {
        // 如果没有找到，创建一个临时图片对象，不添加到allImages数组
        const actualFilename = ImageUtils.extractActualFilename(filename);
        console.warn(`未找到图片对象: ${actualFilename}，使用临时对象`);
        
        // 使用ImageUtils生成图片URL，确保使用原图URL
        const imageUrl = ImageUtils.getImageUrl(filename, false);
        
        // 创建临时图片对象
        const tempImage = {
            id: Date.now(),
            name: actualFilename,
            url: imageUrl,
            path: '',
            tags: [],
            used: false,
            size: '0KB'
        };
        
        // 打开拼图画布
        openPuzzlePanel(tempImage);
    }
}

// 获取难度文字描述
function getDifficultyText(difficulty) {
    const difficultyMap = {
        '0': '简单',
        '1': '困难'
    };
    return difficultyMap[difficulty] || '未知';
}



// 渲染图片网格


// 渲染图片网格
function renderImageGrid() {
    const grid = document.getElementById('image-list');
    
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
    
    // 初始化懒加载观察者
    initLazyLoadObserver();
    
    // 重置分页状态
    currentState.currentPage = 1;
    currentState.hasMore = true;
    currentState.isLoading = false;
    
    // 清空容器
    grid.innerHTML = '';
    
    // 初始加载第一页图片
    renderImages();
    
    // 添加滚动事件监听
    addScrollEventListener();
}

// 全局Intersection Observer实例
let lazyLoadObserver;

// 初始化懒加载观察者
function initLazyLoadObserver() {
    // 如果已经初始化，直接返回
    if (lazyLoadObserver) return;
    
    // 创建Intersection Observer实例
    lazyLoadObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                const img = entry.target;
                // 加载真实图片
                loadImage(img);
                // 停止观察
                lazyLoadObserver.unobserve(img);
            }
        });
    }, {
        rootMargin: '50px 0px', // 提前50px加载
        threshold: 0 // 只要图片边缘进入视口就触发加载
    });
}

// 渲染当前页的图片
function renderImages() {
    // 如果正在加载或没有更多图片，直接返回
    if (currentState.isLoading || !currentState.hasMore) return;
    
    // 确保懒加载观察者已初始化
    initLazyLoadObserver();
    
    // 设置加载状态
    currentState.isLoading = true;
    
    const grid = document.getElementById('image-list');
    // 使用分页逻辑计算起始和结束索引
    const startIndex = (currentState.currentPage - 1) * currentState.pageSize;
    const endIndex = Math.min(startIndex + currentState.pageSize, currentState.filteredImages.length);
    
    // 检查是否还有更多图片
    if (endIndex >= currentState.filteredImages.length) {
        currentState.hasMore = false;
    }
    
    // 获取当前页的图片
    const pageImages = currentState.filteredImages.slice(startIndex, endIndex);
    
    // 创建加载指示器
    const loadingIndicator = document.createElement('div');
    loadingIndicator.id = 'loading-indicator';
    loadingIndicator.innerHTML = '<i class="fas fa-spinner fa-spin"></i> 加载中...';
    loadingIndicator.style.display = 'flex';
    loadingIndicator.style.justifyContent = 'center';
    loadingIndicator.style.alignItems = 'center';
    loadingIndicator.style.padding = '20px';
    loadingIndicator.style.gridColumn = '1 / -1';
    grid.appendChild(loadingIndicator);
    
    // 延迟渲染，避免阻塞主线程
    setTimeout(() => {
        // 创建文档片段，减少DOM重绘
        const fragment = document.createDocumentFragment();
        
        // 生成图片HTML字符串
        const imagesHtml = pageImages.map(image => {
            const isInLevel = currentState.levelImages.some(img => img.id === image.id);
            const isUnused = !image.used;
            
            // 截断图片名称，长度大于10时显示省略号
            const shortName = image.name.length > 10 ? image.name.substring(0, 10) + '...' : image.name;
            
            // SVG占位符
            const placeholderSvg = `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 300'%3E%3Crect width='200' height='300' fill='%23f5f5f5'/%3E%3Ctext x='50%25' y='50%25' text-anchor='middle' dy='.3em' font-size='20' fill='%23999'%3E${image.name.substring(0, 5)}%3C/text%3E%3C/svg%3E`;
            
            return `
                <div class="image-item ${isInLevel ? 'selected' : ''} ${isUnused ? 'unused' : ''}">
                    <div class="image-container" style="width: 100%; margin-bottom: 8px; background-color: #f5f5f5; border-radius: 4px; overflow: hidden; position: relative; padding-top: 150%;">
                        <div class="image-loading" style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); color: #999;">
                            <i class="fas fa-spinner fa-spin"></i>
                        </div>
                        <img data-src="${ImageUtils.getImageUrl(image.name)}" 
                             src="${placeholderSvg}" 
                             alt="${image.name}" 
                             onclick="addToLevelPreview(${image.id})" 
                             draggable="true"
                             data-image-id="${image.id}"
                             class="lazy"
                             style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; object-fit: contain; max-width: 300px; max-height: 450px; border-radius: 4px; cursor: grab; transition: opacity 0.3s ease; opacity: 1; background-color: white; image-rendering: -webkit-optimize-contrast; object-position: center; filter: blur(0px);">
                        <div class="image-error" style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); color: #ff4d4f; display: none;">
                            <i class="fas fa-image"></i>
                        </div>
                    </div>
                    <div class="image-name" title="${image.name}">${shortName}</div>
                </div>
            `;
        }).join('');
        
        // 使用DOMParser解析HTML字符串
        const parser = new DOMParser();
        const doc = parser.parseFromString(imagesHtml, 'text/html');
        const imageItems = doc.body.children;
        
        // 将图片项添加到文档片段
        Array.from(imageItems).forEach(item => {
            // 添加拖拽事件监听器
            const img = item.querySelector('img');
            img.addEventListener('dragstart', handleImageDragStart);
            
            // 观察图片元素
            lazyLoadObserver.observe(img);
            
            fragment.appendChild(item);
        });
        
        // 将文档片段添加到网格（一次DOM操作）
        grid.appendChild(fragment);
        
        // 移除加载指示器
        loadingIndicator.remove();
        
        // 更新分页状态
        currentState.currentPage++;
        currentState.isLoading = false;
    }, 50); // 减少延迟时间
}

// 更新图片的绿框状态，不重新加载图片列表
function updateImageGreenFrames() {
    const imageItems = document.querySelectorAll('.image-item');
    
    imageItems.forEach(item => {
        const img = item.querySelector('img');
        if (img) {
            const imageId = parseInt(img.dataset.imageId);
            const image = currentState.allImages.find(img => img.id === imageId);
            
            if (image) {
                // 更新图片元素的类名，反映其使用状态
                if (image.used) {
                    item.classList.remove('unused');
                } else {
                    item.classList.add('unused');
                }
            }
        }
    });
}

// LRU缓存管理器 - 用于缓存图片数据
class LRUCache {
    constructor(maxSize = 1000) {
        this.maxSize = maxSize;
        this.cache = new Map();
    }
    
    set(key, value) {
        // 如果存在，先删除
        if (this.cache.has(key)) {
            this.cache.delete(key);
        }
        
        // 添加到缓存末尾（最新位置）
        this.cache.set(key, value);
        
        // 如果超过最大容量，删除最旧的（缓存头部）
        if (this.cache.size > this.maxSize) {
            const oldestKey = this.cache.keys().next().value;
            this.cache.delete(oldestKey);
        }
    }
    
    get(key) {
        const value = this.cache.get(key);
        if (value) {
            // 移到最新位置
            this.cache.delete(key);
            this.cache.set(key, value);
        }
        return value;
    }
    
    has(key) {
        return this.cache.has(key);
    }
    
    clear() {
        this.cache.clear();
    }
}

// 初始化图片LRU缓存，缓存最近使用的1000张图片
const imageCache = new LRUCache(1000);

// 图片加载失败的URL缓存，避免重复尝试
const failedImageUrls = new Set();

// 优化图片加载函数，添加图片压缩和缓存
function loadImage(img, retryCount = 0) {
    const dataSrc = img.dataset.src;
    if (!dataSrc) return;
    
    // 如果该URL已经失败过3次，直接显示错误
    if (failedImageUrls.has(dataSrc) && retryCount >= 3) {
        showImageError(img);
        return;
    }
    
    // 检查LRU缓存中是否已有该图片
    const cachedImageData = imageCache.get(dataSrc);
    if (cachedImageData) {
        console.log('使用LRU缓存的图片数据:', dataSrc);
        const loadingIndicator = img.parentElement.querySelector('.image-loading');
        const errorIndicator = img.parentElement.querySelector('.image-error');
        
        // 更新图片src
        img.src = cachedImageData;
        
        // 移除lazy和loading类
        img.classList.remove('lazy');
        img.classList.remove('loading');
        img.classList.add('loaded');
        img.style.opacity = '1';
        
        // 隐藏加载指示器
        if (loadingIndicator) {
            loadingIndicator.style.display = 'none';
        }
        
        // 隐藏错误指示器
        if (errorIndicator) {
            errorIndicator.style.display = 'none';
        }
        
        return;
    }
    
    const loadingIndicator = img.parentElement.querySelector('.image-loading');
    const errorIndicator = img.parentElement.querySelector('.image-error');
    
    // 移除lazy类，标记为正在加载
    img.classList.remove('lazy');
    img.classList.add('loading');
    
    // 先显示加载状态
    if (loadingIndicator) {
        loadingIndicator.style.display = 'flex';
    }
    
    // 隐藏错误状态
    if (errorIndicator) {
        errorIndicator.style.display = 'none';
    }
    
    // 使用新的图片对象进行加载
    const imgObj = new Image();
    // 设置超时时间（5秒）
    const timeoutId = setTimeout(() => {
        // 超时处理
        if (imgObj && imgObj.src === dataSrc) {
            imgObj.onabort();
        }
    }, 5000);
    
    // 图片加载完成事件
    imgObj.onload = () => {
        clearTimeout(timeoutId);
        
        // 检测是否为缩略图URL，如果是则跳过客户端压缩
        const isThumbnail = dataSrc.includes('thumbnail=true');
        let finalImageUrl;
        
        if (isThumbnail) {
            // 直接使用缩略图，不进行二次压缩
            finalImageUrl = dataSrc;
            img.src = finalImageUrl;
        } else {
            // 不是缩略图，使用Canvas压缩图片，降低分辨率
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            
            // 计算压缩后的尺寸，保持原比例
            const maxWidth = 300;
            const maxHeight = 450;
            let { width, height } = imgObj;
            
            if (width > height) {
                if (width > maxWidth) {
                    height = Math.round(height * (maxWidth / width));
                    width = maxWidth;
                }
            } else {
                if (height > maxHeight) {
                    width = Math.round(width * (maxHeight / height));
                    height = maxHeight;
                }
            }
            
            // 设置Canvas尺寸
            canvas.width = width;
            canvas.height = height;
            
            // 绘制图片到Canvas
            ctx.drawImage(imgObj, 0, 0, width, height);
            
            // 获取压缩后的图片DataURL，使用更低的压缩质量
            finalImageUrl = canvas.toDataURL('image/jpeg', 0.5); // 使用JPEG格式，质量50%
            
            // 设置压缩后的图片作为src
            img.src = finalImageUrl;
        }
        
        // 将图片数据存入LRU缓存
        imageCache.set(dataSrc, finalImageUrl);
        
        // 添加loaded类，触发过渡效果
        img.classList.remove('loading');
        img.classList.add('loaded');
        img.style.opacity = '1';
        
        if (loadingIndicator) {
            // 平滑隐藏加载动画
            loadingIndicator.style.opacity = '0';
            setTimeout(() => {
                loadingIndicator.style.display = 'none';
                loadingIndicator.style.opacity = '1';
            }, 300);
        }
        
        // 从失败缓存中移除（如果存在）
        failedImageUrls.delete(dataSrc);
    };
    
    // 图片加载错误事件
    imgObj.onerror = () => {
        clearTimeout(timeoutId);
        
        // 增加重试计数
        retryCount++;
        
        if (retryCount < 3) {
            // 延迟重试（指数退避）
            setTimeout(() => {
                loadImage(img, retryCount);
            }, 1000 * Math.pow(2, retryCount));
        } else {
            // 重试次数达到上限，显示错误
            failedImageUrls.add(dataSrc);
            img.classList.remove('loading');
            img.classList.add('error');
            
            if (loadingIndicator) {
                loadingIndicator.style.display = 'none';
            }
            
            if (errorIndicator) {
                errorIndicator.style.display = 'flex';
                // 添加点击重试功能
                errorIndicator.onclick = () => {
                    // 重置状态
                    img.classList.remove('error');
                    errorIndicator.style.display = 'none';
                    // 重新加载图片，重置重试计数
                    loadImage(img, 0);
                };
            }
        }
    };
    
    // 图片加载中断事件（用于超时处理）
    imgObj.onabort = () => {
        clearTimeout(timeoutId);
        
        // 增加重试计数
        retryCount++;
        
        if (retryCount < 3) {
            // 延迟重试（指数退避）
            setTimeout(() => {
                loadImage(img, retryCount);
            }, 1000 * Math.pow(2, retryCount));
        } else {
            // 重试次数达到上限，显示错误
            failedImageUrls.add(dataSrc);
            showImageError(img);
        }
    };
    
    // 设置真实图片URL，开始加载
    imgObj.src = dataSrc;
    
    // 如果图片已经在缓存中，立即触发onload事件
    if (imgObj.complete) {
        imgObj.onload();
    }
}

// 显示图片加载错误
function showImageError(img) {
    const loadingIndicator = img.parentElement.querySelector('.image-loading');
    const errorIndicator = img.parentElement.querySelector('.image-error');
    
    img.classList.remove('loading');
    img.classList.add('error');
    
    if (loadingIndicator) {
        loadingIndicator.style.display = 'none';
    }
    
    if (errorIndicator) {
        errorIndicator.style.display = 'flex';
        // 添加点击重试功能
        errorIndicator.onclick = () => {
            // 重置状态
            img.classList.remove('error');
            errorIndicator.style.display = 'none';
            // 重新加载图片，重置重试计数
            loadImage(img, 0);
        };
    }
}





// 为关卡列表图片添加懒加载支持
function initLevelImagesLazyLoad() {
    // 为关卡卡片中的图片添加懒加载
    const levelImages = document.querySelectorAll('.level-card img');
    levelImages.forEach(img => {
        // 检查是否已经设置了data-src，如果没有则添加
        if (!img.dataset.src && img.src && !img.src.startsWith('data:image/svg+xml')) {
            // 保存原始src为data-src
            img.dataset.src = img.src;
            // 使用占位符
            const placeholderSvg = `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 300'%3E%3Crect width='200' height='300' fill='%23f5f5f5'/%3E%3Ctext x='50%25' y='50%25' text-anchor='middle' dy='.3em' font-size='20' fill='%23999'%3E关卡图%3C/text%3E%3C/svg%3E`;
            img.src = placeholderSvg;
            // 添加懒加载类
            img.classList.add('lazy');
            // 观察图片
            if (lazyLoadObserver) {
                lazyLoadObserver.observe(img);
            }
        }
    });
}

// 节流函数，优化滚动事件处理
function throttle(func, delay) {
    let timeoutId;
    let lastExecTime = 0;
    
    return function(...args) {
        const currentTime = Date.now();
        const elapsed = currentTime - lastExecTime;
        
        const execute = () => {
            lastExecTime = currentTime;
            func.apply(this, args);
        };
        
        if (elapsed >= delay) {
            execute();
        } else {
            clearTimeout(timeoutId);
            timeoutId = setTimeout(execute, delay);
        }
    };
}

// 添加滚动事件监听
function addScrollEventListener() {
    const grid = document.getElementById('image-list');
    
    // 移除现有的滚动事件监听，避免重复添加
    grid.removeEventListener('scroll', handleScroll);
    
    // 添加新的滚动事件监听，使用节流优化
    grid.addEventListener('scroll', throttle(handleScroll, 200));
}

// 处理滚动事件
function handleScroll() {
    const grid = document.getElementById('image-list');
    
    // 计算滚动到底部的距离阈值
    const scrollThreshold = 200;
    const scrollPosition = grid.scrollTop + grid.clientHeight;
    const totalHeight = grid.scrollHeight;
    
    // 当滚动到距离底部200px时，加载更多图片
    if (scrollPosition >= totalHeight - scrollThreshold && currentState.hasMore && !currentState.isLoading) {
        loadMoreImages();
    }
}

// 加载更多图片
function loadMoreImages() {
    if (currentState.isLoading || !currentState.hasMore) return;
    
    // 增加页码
    currentState.currentPage++;
    
    // 渲染下一页图片
    renderImages();
}











// 本地保存记录管理
// 从localStorage迁移数据到IndexedDB
async function migrateDataFromLocalStorage() {
    try {
        // 检查localStorage中是否有旧数据
        const oldRecords = localStorage.getItem('jsonSaveRecords');
        if (oldRecords) {
            const records = JSON.parse(oldRecords);
            if (records.length > 0) {
                // 获取现有记录，避免重复
                const existingRecords = await getLocalSaveRecords();
                const existingIds = new Set(existingRecords.map(r => r.id));
                
                // 过滤掉已存在的记录
                const newRecords = records.filter(r => !existingIds.has(r.id));
                
                if (newRecords.length > 0) {
                    // 保存到IndexedDB
                    const db = await openDB();
                    const transaction = db.transaction(JSON_RECORDS_STORE_NAME, 'readwrite');
                    const store = transaction.objectStore(JSON_RECORDS_STORE_NAME);
                    
                    // 批量保存
                    newRecords.forEach(record => {
                        store.put(record);
                    });
                    
                    await new Promise((resolve, reject) => {
                        transaction.oncomplete = () => resolve();
                        transaction.onerror = () => reject(transaction.error);
                    });
                    
                    console.log(`成功迁移 ${newRecords.length} 条记录到IndexedDB`);
                }
                
                // 清除localStorage中的旧数据
                localStorage.removeItem('jsonSaveRecords');
            }
        }
    } catch (error) {
        console.error('迁移数据失败:', error);
    }
}

// 获取本地保存记录
async function getLocalSaveRecords() {
    try {
        // 先尝试从IndexedDB获取数据
        const db = await openDB();
        const transaction = db.transaction(JSON_RECORDS_STORE_NAME, 'readonly');
        const store = transaction.objectStore(JSON_RECORDS_STORE_NAME);
        const request = store.getAll();
        
        const records = await new Promise((resolve, reject) => {
            transaction.oncomplete = () => {
                resolve(request.result || []);
            };
            transaction.onerror = () => {
                reject(transaction.error);
            };
        });
        
        // 按保存时间降序排序
        return records.sort((a, b) => {
            const dateA = new Date(a.saveTime);
            const dateB = new Date(b.saveTime);
            return dateB - dateA;
        });
    } catch (error) {
        console.error('获取本地保存记录失败:', error);
        return [];
    }
}

// 保存记录到本地存储
async function saveLocalRecord(filename, content, description = '') {
    try {
        const record = {
            id: Date.now(),
            filename: filename,
            saveTime: new Date().toISOString(), // 使用ISO格式保存时间，便于排序
            content: content,
            size: new Blob([content]).size,
            description: description
        };
        
        // 先获取现有记录，确保事务创建前完成
        const existingRecords = await getLocalSaveRecords();
        
        // 保存到IndexedDB
        const db = await openDB();
        const transaction = db.transaction(JSON_RECORDS_STORE_NAME, 'readwrite');
        const store = transaction.objectStore(JSON_RECORDS_STORE_NAME);
        
        // 检查记录数量，限制最多保存20条
        if (existingRecords.length >= 20) {
            // 删除最旧的记录
            const oldestRecord = existingRecords[existingRecords.length - 1];
            store.delete(oldestRecord.id);
        }
        
        // 保存新记录
        store.put(record);
        
        await new Promise((resolve, reject) => {
            transaction.oncomplete = () => resolve(record);
            transaction.onerror = () => reject(transaction.error);
        });
        
        return record;
    } catch (error) {
        console.error('保存记录失败:', error);
        throw error;
    }
}

// 删除本地保存记录
async function deleteLocalRecord(recordId) {
    try {
        const db = await openDB();
        const transaction = db.transaction(JSON_RECORDS_STORE_NAME, 'readwrite');
        const store = transaction.objectStore(JSON_RECORDS_STORE_NAME);
        
        await new Promise((resolve, reject) => {
            const request = store.delete(recordId);
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
        
        // 刷新所有相关UI
        refreshLocalRecordUIs();
    } catch (error) {
        console.error('删除记录失败:', error);
    }
}

// 清空所有本地保存记录
async function clearAllLocalRecords() {
    try {
        const db = await openDB();
        const transaction = db.transaction(JSON_RECORDS_STORE_NAME, 'readwrite');
        const store = transaction.objectStore(JSON_RECORDS_STORE_NAME);
        
        await new Promise((resolve, reject) => {
            const request = store.clear();
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
        
        // 刷新所有相关UI
        refreshLocalRecordUIs();
    } catch (error) {
        console.error('清空记录失败:', error);
    }
}

// 刷新所有相关的本地记录UI
function refreshLocalRecordUIs() {
    // 刷新JSON选择弹窗中的本地记录列表（如果弹窗已打开）
    const jsonModal = document.getElementById('json-modal');
    if (jsonModal && window.getComputedStyle(jsonModal).display !== 'none') {
        loadLocalJsonRecords().then(localRecords => {
            renderLocalJsonList(localRecords);
        });
    }
    
    // 刷新其他可能显示本地记录的UI组件
    // 例如：提交弹窗、本地记录页面等
    // 由于这些页面/弹窗是独立的，它们会在打开时重新加载数据，所以不需要在这里特别处理
    
    // 刷新本地记录页面（如果当前在该页面）
    const localSavesPage = document.getElementById('saveRecordsList');
    if (localSavesPage) {
        // 调用页面特定的刷新函数（如果存在）
        if (typeof loadSaveRecords === 'function') {
            loadSaveRecords();
        }
    }
}

// 添加滚动事件监听
// 节流函数
function throttle(func, delay) {
    let lastCall = 0;
    return function(...args) {
        const now = Date.now();
        if (now - lastCall >= delay) {
            lastCall = now;
            func.apply(this, args);
        }
    };
}



// 打开标签选择弹窗
function openTagModal() {
    document.getElementById('tag-modal').style.display = 'flex';
    loadTagCategories();
}

// 关闭标签弹窗
function closeTagModal() {
    document.getElementById('tag-modal').style.display = 'none';
}

// 加载标签分类
async function loadTagCategories() {
    try {
        // 调用API获取标签文件夹中的标签
        const apiUrl = `${API_BASE_URL}/get-tags-from-folder/`;
        const response = await apiCall(apiUrl);
        if (!response) {
            showNotification('加载标签分类失败', 'error');
            return;
        }
        
        const data = await response.json();
        
        if (data.categories && Array.isArray(data.categories)) {
            renderTagCategories(data.categories);
        } else {
            showNotification('标签数据格式不正确', 'warning');
        }
    } catch (error) {
        console.error('加载标签分类失败:', error);
        showNotification('加载标签分类失败', 'error');
    }
}

// 渲染标签分类
function renderTagCategories(categories) {
    const container = document.getElementById('tag-categories');
    container.innerHTML = '';
    
    categories.forEach(category => {
        const div = document.createElement('div');
        const isActive = currentState.currentCategory && currentState.currentCategory.name === category.name;
        div.className = `tag-category-item ${isActive ? 'active' : ''}`;
        div.innerHTML = `
            <i class="fas fa-tags"></i>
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
    if (event && event.currentTarget) {
        event.currentTarget.classList.add('active');
    }
    
    const contentDiv = document.getElementById('tagContent');
    if (contentDiv) {
        contentDiv.innerHTML = `
            <h6 style="margin-bottom: 16px;">${category.name}</h6>
            <div>
                ${category.tags.map(tag => {
                    const isSelected = currentState.selectedCategoryTags[category.name] === tag;
                    return `
                        <div class="tag-option ${isSelected ? 'selected' : ''}" 
                             onclick="selectTagInCategory('${category.name}', '${tag}', event)">
                            <input type="radio" 
                                   name="category_${category.name}" 
                                   value="${tag}"
                                   ${isSelected ? 'checked' : ''}>
                            <span>${tag}</span>
                        </div>
                    `;
                }).join('')}
                <!-- 添加新标签选项 -->
                <div class="tag-option add-new-tag" onclick="showAddNewTagInput('${category.name}')">
                    <input type="radio" 
                           name="category_${category.name}" 
                           value="__add_new_tag__">
                    <span>+ 添加新标签</span>
                </div>
                <!-- 新标签输入框（默认隐藏） -->
                <div id="addNewTagContainer" style="margin-top: 10px; display: none;">
                    <input type="text" id="newTagName" placeholder="输入新标签名称" style="width: 150px; padding: 5px; margin-right: 5px; border: 1px solid #d9d9d9; border-radius: 4px;">
                    <button onclick="addNewTag('${category.name}')" class="btn btn-sm btn-primary">确定</button>
                    <button onclick="hideAddNewTagInput()" class="btn btn-sm btn-secondary">取消</button>
                </div>
            </div>
        `;
    }
}

// 显示添加新标签的输入框
function showAddNewTagInput(category) {
    // 隐藏所有其他标签的选中状态
    document.querySelectorAll('.tag-option').forEach(option => {
        option.classList.remove('selected');
    });
    
    // 显示新标签输入框
    const container = document.getElementById('addNewTagContainer');
    if (container) {
        container.style.display = 'block';
        // 聚焦到输入框
        const input = document.getElementById('newTagName');
        if (input) {
            input.focus();
        }
    }
}

// 隐藏添加新标签的输入框
function hideAddNewTagInput() {
    const container = document.getElementById('addNewTagContainer');
    if (container) {
        container.style.display = 'none';
        // 清空输入框
        const input = document.getElementById('newTagName');
        if (input) {
            input.value = '';
        }
    }
}

// 添加新标签
async function addNewTag(category) {
    const input = document.getElementById('newTagName');
    if (!input) return;
    
    const newTagName = input.value.trim();
    if (!newTagName) {
        showNotification('请输入标签名称', 'warning');
        return;
    }
    
    // 检查标签名称是否已经存在
    const isTagExists = currentState.currentCategory.tags.includes(newTagName);
    if (isTagExists) {
        showNotification('标签已存在', 'warning');
        return;
    }
    
    // 1. 显示加载状态

    
    try {
        // 2. 调用API将新标签保存到云端
        // 我们需要创建一个临时的图片-标签映射，将新标签与当前编辑的图片关联
        let targetImage = puzzleState.currentEditingImage;
        
        // 如果没有当前编辑的图片，我们可以选择第一张图片作为临时目标
        if (!targetImage && currentState.allImages.length > 0) {
            targetImage = currentState.allImages[0];
        }
        
        // 调用API创建新标签，不关联任何图片
        const response = await apiCall(`${API_BASE_URL}/update-image-tags/`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                filename: targetImage ? targetImage.name : 'dummy', // 传递一个假文件名，因为is_new_tag为true时不会使用它
                tags: [newTagName],
                category: category,
                is_new_tag: true // 标记为添加新标签，不关联图片
            })
        });
        
        const data = await response.json();
        if (!data.success) {
            showNotification(`保存新标签失败: ${data.message}`, 'error');
            return;
        }
        
        // 3. 将新标签添加到当前分类的标签列表中，并排序
        currentState.currentCategory.tags.push(newTagName);
        currentState.currentCategory.tags.sort();
        
        // 4. 设置新标签为当前分类的选中标签
        currentState.selectedCategoryTags[category] = newTagName;
        
        // 5. 直接重新渲染当前分类的标签内容，不重新加载整个标签分类
        showTagContent(currentState.currentCategory);
        
        // 6. 隐藏输入框
        hideAddNewTagInput();
        
        // 7. 更新当前编辑图片的标签
        if (puzzleState.currentEditingImage) {
            puzzleState.currentEditingImage.tags = [...new Set([...puzzleState.currentEditingImage.tags, newTagName])];
        }
        
    } catch (error) {
        console.error('保存新标签到云端失败:', error);
        showNotification('保存新标签到云端失败，但标签已添加到本地', 'warning');
        
        // 即使保存失败，也将新标签添加到本地列表中
        currentState.currentCategory.tags.push(newTagName);
        currentState.currentCategory.tags.sort();
        showTagContent(currentState.currentCategory);
        hideAddNewTagInput();
    }
}

// 在分类中选择标签
function selectTagInCategory(category, tag, event) {
    // 一个分类只能选择一个标签
    currentState.selectedCategoryTags[category] = tag;
    
    // 更新UI - 移除所有选中状态
    document.querySelectorAll('.tag-option').forEach(option => {
        option.classList.remove('selected');
        // 移除所有radio的checked状态
        const input = option.querySelector('input[type="radio"]');
        if (input) {
            input.checked = false;
        }
    });
    
    // 为当前选中的标签添加选中状态
    if (event && event.currentTarget) {
        event.currentTarget.classList.add('selected');
        // 更新当前选中标签的radio的checked状态
        const input = event.currentTarget.querySelector('input[type="radio"]');
        if (input) {
            input.checked = true;
        }
    } else {
        // 如果没有事件对象，通过选择器找到对应的元素
        const tagOptions = document.querySelectorAll('.tag-option');
        tagOptions.forEach(option => {
            const input = option.querySelector('input[type="radio"]');
            if (input && input.value === tag && input.name === `category_${category}`) {
                option.classList.add('selected');
                input.checked = true;
            }
        });
    }
    
    // 检查拼图面板是否显示（即当前是否在拼图预览页面）
    const puzzlePanel = document.getElementById('puzzlePanel');
    const isPuzzlePanelVisible = puzzlePanel && puzzlePanel.style.display !== 'none';
    
    // 只有在非拼图预览页面时，才调用标签筛选函数，更新图片列表
    if (!isPuzzlePanelVisible) {
        filterImagesByTags();
        // 更新主界面已选标签和筛选下拉框选项
        updateMainSelectedTags();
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
    
    // 检查拼图面板是否显示（即当前是否在拼图预览页面）
    const puzzlePanel = document.getElementById('puzzlePanel');
    const isPuzzlePanelVisible = puzzlePanel && puzzlePanel.style.display !== 'none';
    
    // 只有在非拼图预览页面时，才更新主界面的已选标签显示
    if (!isPuzzlePanelVisible) {
        updateMainSelectedTags();
    }
}

// 更新主界面已选标签
function updateMainSelectedTags() {
    const tags = Object.entries(currentState.selectedCategoryTags);
    
    // 显示/隐藏相关选项（无论container是否存在，都要执行这部分逻辑）
    const showTaggedImagesOption = document.getElementById('showTaggedImagesOption');
    const filterUncategorizedImagesOption = document.getElementById('filterUncategorizedImagesOption');
    
    if (tags.length > 0) {
        // 有已选标签时
        // 显示"分类下所有图片"选项
        if (showTaggedImagesOption) {
            showTaggedImagesOption.style.display = 'block';
        }
        // 隐藏"未分类图片"选项
        if (filterUncategorizedImagesOption) {
            filterUncategorizedImagesOption.style.display = 'none';
        }
    } else {
        // 没有已选标签时
        // 隐藏"显示分类下所有图片"选项
        if (showTaggedImagesOption) {
            showTaggedImagesOption.style.display = 'none';
        }
        // 显示"未分类图片"选项
        if (filterUncategorizedImagesOption) {
            filterUncategorizedImagesOption.style.display = 'block';
        }
    }
    
    // 更新已选标签显示（仅当container存在时执行）
    const container = document.getElementById('selectedTagsContainer');
    if (!container) return;
    
    if (tags.length === 0) {
        container.innerHTML = '';
        return;
    }
    
    // 直接替换内容，不需要单独处理noTagsMessage
    container.innerHTML = tags.map(([category, tag]) => `
        <div class="tag-chip">
            <span>${category}: ${tag}</span>
            <span class="remove-btn" onclick="removeTag('${category}')">×</span>
        </div>
    `).join('');
}

// 显示已选标签下的所有图片
function showTaggedImages() {
    const tags = Object.values(currentState.selectedCategoryTags);
    
    if (tags.length === 0) {
        showNotification('未选择标签', 'warning');
        return;
    }
    
    // 调用标签筛选函数，显示已选标签下的所有图片
    filterImagesByTags();
    
    // 更新下拉按钮文本
    const filterBtn = document.getElementById('filterDropdownBtn');
    if (filterBtn) {
        filterBtn.innerHTML = `显示分类所有图片 <i class="fas fa-chevron-down"></i>`;
    }
    

}

// 移除标签
function removeTag(category) {
    delete currentState.selectedCategoryTags[category];
    updateSelectedTagsPreview();
    
    // 检查拼图面板是否显示（即当前是否在拼图预览页面）
    const puzzlePanel = document.getElementById('puzzlePanel');
    const isPuzzlePanelVisible = puzzlePanel && puzzlePanel.style.display !== 'none';
    
    // 只有在非拼图预览页面时，才更新主界面的已选标签显示
    if (!isPuzzlePanelVisible) {
        updateMainSelectedTags();
        filterImagesByTags();
    }
}

// 打开拼图标签编辑弹窗
function openPuzzleTagModal() {
    // 保存当前图片信息到全局状态，便于标签保存时使用
    if (puzzleState.currentImage) {
        puzzleState.currentEditingImage = puzzleState.currentImage;
        
        // 清空当前标签选择
        currentState.selectedCategoryTags = {};
        
        // 加载当前图片的标签到选择状态
        if (puzzleState.currentImage.tags && puzzleState.currentImage.tags.length > 0) {
            // 这里简化处理，假设标签分类和标签名称是相同的格式
            // 实际项目中可能需要更复杂的标签映射逻辑
            puzzleState.currentImage.tags.forEach(tag => {
                // 假设标签名称包含分类信息，或者使用默认分类
                // 这里使用标签本身作为分类名
                currentState.selectedCategoryTags[tag] = tag;
            });
        }
    }
    document.getElementById('tag-modal').style.display = 'flex';
    loadTagCategories();
}

// 确认标签选择
function confirmTags() {
    closeTagModal();
    
    // 检查是否是拼图标签编辑模式
    if (puzzleState.currentEditingImage) {
        // 保存标签到当前拼图图片
        savePuzzleTags();
    } else {
        // 普通图片标签过滤
        filterImagesByTags();
    }
}

// 保存拼图标签
async function savePuzzleTags() {
    if (!puzzleState.currentEditingImage) {
        showNotification('未找到当前编辑的图片', 'warning');
        return;
    }
    
    // 获取已选标签
    const selectedTags = Object.values(currentState.selectedCategoryTags);
    
    // 更新当前图片的标签
    puzzleState.currentEditingImage.tags = selectedTags;
    
    // 更新UI显示
    const tagList = document.getElementById('puzzleTagList');
    if (tagList) {
        if (selectedTags.length === 0) {
            tagList.innerHTML = '<span style="background: #f0f0f0; color: #999; padding: 2px 8px; border-radius: 12px; font-size: 11px;">无标签</span>';
        } else {
            tagList.innerHTML = selectedTags.map(tag => 
                `<span style="background: #e6f7ff; color: #1890ff; padding: 2px 8px; border-radius: 12px; font-size: 11px;">${tag}</span>`
            ).join('');
        }
    }
    
    try {
        // 调用API保存标签到云端
        const response = await apiCall(`${API_BASE_URL}/update-image-tags/`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                filename: puzzleState.currentEditingImage.name,
                tags: selectedTags,
                category: currentState.currentCategory ? currentState.currentCategory.name : 'uncategorized'
            })
        });
        
        const data = await response.json();
        if (!data.success) {
            showNotification(`标签保存失败: ${data.message}`, 'error');
        }
    } catch (error) {
        console.error('保存标签到云端失败:', error);
        showNotification('保存标签到云端失败，标签仅保存在本地', 'warning');
    }
    
    // 重置当前编辑图片
    puzzleState.currentEditingImage = null;
}

// 处理图片拖拽开始事件
function handleImageDragStart(e) {
    const img = e.target;
    const imageId = parseInt(img.dataset.imageId);
    const image = currentState.allImages.find(img => img.id === imageId);
    
    if (image) {
        e.dataTransfer.setData('text/plain', JSON.stringify(image));
        e.dataTransfer.effectAllowed = 'copy';
        img.style.cursor = 'grabbing';
    }
}

// 处理关卡卡片拖拽悬停事件
function handleLevelCardDragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    
    // 使用this获取关卡卡片元素（已通过call()设置）
    const levelCard = this;
    levelCard.style.backgroundColor = '#f0f8ff';
    levelCard.style.border = '2px dashed #007bff';
}

// 更新单个关卡卡片的图片
function updateLevelCardImage(levelNumber, newImage) {
    // 找到对应的关卡卡片
    const levelCard = document.querySelector(`[data-level="${levelNumber}"]`);
    if (!levelCard) {
        console.error(`找不到关卡 ${levelNumber} 的卡片`);
        return;
    }
    
    // 更新关卡的pngName
    const pngName = `jigs/${newImage.name}`;
    
    // 获取并更新图片元素
    const img = levelCard.querySelector('img');
    if (img) {
        // 更新图片的data-src属性，使用缩略图URL
        img.dataset.src = getImageUrlFromFilename(pngName, true);
        // 重置图片的src为占位符，触发重新加载
        img.src = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 300'%3E%3Crect width='200' height='300' fill='%23f5f5f5'/%3E%3Ctext x='50%25' y='50%25' text-anchor='middle' dy='.3em' font-size='20' fill='%23999'%3E关卡图%3C/text%3E%3C/svg%3E";
        // 重新观察图片元素，触发懒加载
        lazyLoadObserver.observe(img);
    }
    
    // 更新图片的onclick属性
    if (img) {
        img.onclick = function() {
            openPuzzleEditor(pngName);
        };
    }
}

// 处理关卡卡片拖拽放下事件
function handleLevelCardDrop(e) {
    e.preventDefault();
    
    // 使用this获取关卡卡片元素（已通过call()设置）
    const levelCard = this;
    
    // 恢复卡片样式
    levelCard.style.backgroundColor = 'white';
    levelCard.style.border = 'none';
    
    // 获取拖拽的图片数据
    const imageData = e.dataTransfer.getData('text/plain');
    if (!imageData) return;
    
    const newImage = JSON.parse(imageData);
    
    const levelNumber = parseInt(levelCard.dataset.level);
    
    if (isNaN(levelNumber)) {
        console.error('无效的关卡编号');
        return;
    }
    
    // 更新关卡的pngName
    if (currentState.jsonLevels[levelNumber]) {
        // 获取关卡当前的旧图片名称
        const oldPngName = currentState.jsonLevels[levelNumber].pngName;
        let oldImageName = '';
        if (oldPngName) {
            oldImageName = oldPngName.replace('jigs/', '');
        }
        
        // 替换关卡的pngName为新图片
        currentState.jsonLevels[levelNumber].pngName = `jigs/${newImage.name}`;
        
        // 更新当前显示的关卡数据
        const displayLevel = currentState.currentDisplayLevels.find(level => level.level === levelNumber);
        if (displayLevel) {
            displayLevel.pngName = `jigs/${newImage.name}`;
        }
        
        // 更新图片的使用状态
        // 1. 标记新图片为已使用
        const newImageObj = currentState.allImages.find(img => img.name === newImage.name);
        if (newImageObj) {
            newImageObj.used = true;
        }
        
        // 2. 如果有旧图片，标记为未使用并添加到最近替换列表
        if (oldImageName) {
            const oldImageObj = currentState.allImages.find(img => img.name === oldImageName);
            if (oldImageObj) {
                oldImageObj.used = false;
                // 添加到最近替换列表
                addRecentlyReplacedImage(oldImageObj, levelNumber);
            }
        }
        
        // 更新单个关卡卡片的图片
        updateLevelCardImage(levelNumber, newImage);
        
        // 局部更新图片使用状态样式，避免刷新整个图片列表
        updateImageUsageStyle(newImage.name, true);  // 标记新图片为已使用
        if (oldImageName) {
            updateImageUsageStyle(oldImageName, false);  // 标记旧图片为未使用
        }
        
        // 设置未保存修改标志
        currentState.hasUnsavedChanges = true;
        
        // 图片已更新
    } else {
        console.error(`关卡 ${levelNumber} 不存在`);
        showNotification(`关卡 ${levelNumber} 不存在`, 'error');
    }
}

// 更新图片使用状态样式
function updateImageUsageStyle(imageName, isUsed) {
    // 查找所有图片项
    const imageItems = document.querySelectorAll('.image-item');
    
    // 遍历所有图片项，找到匹配的图片
    imageItems.forEach(item => {
        const imgElement = item.querySelector('img');
        if (imgElement) {
            // 获取图片ID和名称
            const imageId = parseInt(imgElement.dataset.imageId);
            const image = currentState.allImages.find(img => img.id === imageId);
            
            // 检查图片名称是否匹配
            if (image && image.name === imageName) {
                // 更新图片的使用状态
                image.used = isUsed;
                
                // 更新DOM元素的类名
                if (isUsed) {
                    // 标记为已使用：移除unused类名
                    item.classList.remove('unused');
                } else {
                    // 标记为未使用：添加unused类名
                    item.classList.add('unused');
                }
            }
        }
    });
}

// 检测重复图片的函数
function detectDuplicateImages() {
    if (!currentState.jsonLevels || Object.keys(currentState.jsonLevels).length === 0) {
        return null;
    }
    
    // 统计每个图片使用的关卡
    const imageUsage = {};
    
    // 遍历所有关卡
    for (const levelNumber in currentState.jsonLevels) {
        if (currentState.jsonLevels.hasOwnProperty(levelNumber)) {
            const level = currentState.jsonLevels[levelNumber];
            const imageName = level.pngName;
            
            if (imageName) {
                if (!imageUsage[imageName]) {
                    imageUsage[imageName] = [];
                }
                imageUsage[imageName].push(levelNumber);
            }
        }
    }
    
    // 查找重复使用的图片
    const duplicates = [];
    for (const imageName in imageUsage) {
        if (imageUsage[imageName].length > 1) {
            duplicates.push({
                imageName: imageName,
                levels: imageUsage[imageName]
            });
        }
    }
    
    return duplicates;
}

// 显示重复图片提示弹窗
function showDuplicateImagesModal(duplicates) {
    // 创建模态框容器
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
        z-index: 1050;
        background-color: rgba(0, 0, 0, 0.5);
    `;
    
    // 生成重复图片列表HTML
    const duplicatesHtml = duplicates.map(item => `
        <div style="margin-bottom: 12px;">
            <strong>图片: ${item.imageName}</strong>
            <div style="margin-left: 16px;">
                重复关卡: ${item.levels.join(', ')}
            </div>
        </div>
    `).join('');
    
    modal.innerHTML = `
        <div class="modal-content" style="background: white; border-radius: 8px; padding: 20px; max-width: 500px; width: 100%; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);">
            <div class="modal-header bg-warning text-white" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; padding: 12px 16px; border-radius: 6px 6px 0 0; background: linear-gradient(135deg, #ffd700 0%, #ffed4e 100%);">
                <h5 class="modal-title" style="margin: 0; font-size: 16px;">检测到重复图片</h5>
                <button type="button" class="close text-white" onclick="closeModal(this);" style="background: none; border: none; font-size: 20px; cursor: pointer;">
                    <span aria-hidden="true">&times;</span>
                </button>
            </div>
            <div class="modal-body" style="padding: 0 16px;">
                <p>以下图片在多个关卡中重复使用:</p>
                ${duplicatesHtml}
                <p style="margin-top: 16px;">是否继续保存？</p>
            </div>
            <div class="modal-footer" style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; padding: 12px 16px 0;">
                <button type="button" class="btn btn-secondary" onclick="closeModal(this);" style="padding: 6px 16px;">取消</button>
                <button type="button" class="btn btn-primary" onclick="closeModal(this); continueSaveJsonToLocal();" style="padding: 6px 16px;">继续保存</button>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
}

// 继续保存JSON文件
function continueSaveJsonToLocal() {
    if (!currentState.jsonLevels || Object.keys(currentState.jsonLevels).length === 0) {
        showNotification('没有可保存的关卡数据', 'warning');
        return;
    }
    
    // 1. 先检测重复图片
    const duplicates = detectDuplicateImages();
    if (duplicates.length > 0) {
        // 显示重复图片提示弹窗
        showDuplicateImagesModalForContinueSave(duplicates);
        return;
    }
    
    // 2. 再检测缺失图片
    const missingImages = checkMissingImages();
    if (missingImages.length > 0) {
        // 显示缺失图片提示弹窗
        showMissingImagesModalForContinueSave(missingImages);
        return;
    }
    
    // 3. 通过所有验证，显示重命名弹窗
    showRenameModalForSave();
}

// 显示继续保存用的重复图片提示弹窗
function showDuplicateImagesModalForContinueSave(duplicates) {
    // 创建模态框容器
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
        z-index: 1050;
        background-color: rgba(0, 0, 0, 0.5);
    `;
    
    // 生成重复图片列表HTML
    const duplicatesHtml = duplicates.map(item => `
        <div style="margin-bottom: 12px;">
            <strong>图片: ${item.imageName}</strong>
            <div style="margin-left: 16px;">
                重复关卡: ${item.levels.join(', ')}
            </div>
        </div>
    `).join('');
    
    modal.innerHTML = `
        <div class="modal-content" style="background: white; border-radius: 8px; padding: 20px; max-width: 500px; width: 100%; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);">
            <div class="modal-header bg-warning text-white" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; padding: 12px 16px; border-radius: 6px 6px 0 0; background: linear-gradient(135deg, #ffd700 0%, #ffed4e 100%);">
                <h5 class="modal-title" style="margin: 0; font-size: 16px;">检测到重复图片</h5>
                <button type="button" class="close text-white" onclick="closeModal(this);" style="background: none; border: none; font-size: 20px; cursor: pointer;">
                    <span aria-hidden="true">&times;</span>
                </button>
            </div>
            <div class="modal-body" style="padding: 0 16px;">
                <p>以下图片在多个关卡中重复使用:</p>
                ${duplicatesHtml}
                <p style="margin-top: 16px;">是否继续保存？</p>
            </div>
            <div class="modal-footer" style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; padding: 12px 16px 0;">
                <button type="button" class="btn btn-secondary" onclick="closeModal(this);" style="padding: 6px 16px;">取消</button>
                <button type="button" class="btn btn-primary" onclick="closeModal(this); showRenameModalForSave();" style="padding: 6px 16px;">继续保存</button>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
}

// 显示继续保存用的缺失图片提示弹窗
function showMissingImagesModalForContinueSave(missingImages) {
    // 创建模态框容器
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
        z-index: 1050;
        background-color: rgba(0, 0, 0, 0.5);
    `;
    
    // 生成缺失图片列表HTML
    const missingImagesHtml = missingImages.map(item => `
        <div style="margin-bottom: 12px;">
            <strong>关卡 ${item.level}</strong>
            <div style="margin-left: 16px;">
                缺失图片: ${item.imageName}
            </div>
        </div>
    `).join('');
    
    modal.innerHTML = `
        <div class="modal-content" style="background: white; border-radius: 8px; padding: 20px; max-width: 500px; width: 100%; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);">
            <div class="modal-header bg-warning text-white" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; padding: 12px 16px; border-radius: 6px 6px 0 0; background: linear-gradient(135deg, #ffd700 0%, #ffed4e 100%);">
                <h5 class="modal-title" style="margin: 0; font-size: 16px;">检测到缺失图片</h5>
                <button type="button" class="close text-white" onclick="closeModal(this);" style="background: none; border: none; font-size: 20px; cursor: pointer;">
                    <span aria-hidden="true">&times;</span>
                </button>
            </div>
            <div class="modal-body" style="padding: 0 16px;">
                <p>以下关卡使用的图片不存在于图片库中:</p>
                ${missingImagesHtml}
                <p style="margin-top: 16px;">是否继续保存？</p>
            </div>
            <div class="modal-footer" style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; padding: 12px 16px 0;">
                <button type="button" class="btn btn-secondary" onclick="closeModal(this);" style="padding: 6px 16px;">取消</button>
                <button type="button" class="btn btn-primary" onclick="closeModal(this); showRenameModalForSave();" style="padding: 6px 16px;">继续保存</button>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
}

// 显示保存用的重命名弹窗
function showRenameModalForSave() {
    // 创建重命名弹窗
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
        z-index: 1050;
        background-color: rgba(0, 0, 0, 0.5);
    `;
    
    modal.innerHTML = `
        <div class="modal-content" style="background: white; border-radius: 8px; padding: 20px; max-width: 500px; width: 100%; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);">
            <div class="modal-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; padding: 12px 16px; border-radius: 6px 6px 0 0; background: linear-gradient(135deg, #4fa8fb 0%, #87c5ff 100%); color: white;">
                <h5 class="modal-title" style="margin: 0; font-size: 16px;">保存JSON文件</h5>
                <button type="button" class="close" onclick="closeModal(this);" style="background: none; border: none; font-size: 20px; cursor: pointer; color: white;">
                    <span aria-hidden="true">&times;</span>
                </button>
            </div>
            <div class="modal-body" style="padding: 0 16px;">
                <div class="form-group" style="margin-bottom: 16px;">
                    <label for="save-json-filename" style="display: block; margin-bottom: 8px; font-weight: 500;">文件名</label>
                    <input type="text" class="form-control" id="save-json-filename" placeholder="请输入文件名" 
                           value="${currentState.selectedJson ? currentState.selectedJson.name : 'level_data.json'}" 
                           style="width: 100%; padding: 8px 12px; border: 1px solid #ddd; border-radius: 6px; font-size: 14px;">
                    <small class="form-text text-muted" style="display: block; margin-top: 4px; font-size: 12px; color: #6c757d;">请确保文件名以.json结尾</small>
                </div>
                <div class="form-group" style="margin-bottom: 16px;">
                    <label for="save-json-description" style="display: block; margin-bottom: 8px; font-weight: 500;">备注</label>
                    <textarea class="form-control" id="save-json-description" placeholder="请输入本次修改的用途或说明（可选）" 
                              style="width: 100%; padding: 8px 12px; border: 1px solid #ddd; border-radius: 6px; font-size: 14px; resize: vertical; min-height: 80px;"></textarea>
                    <small class="form-text text-muted" style="display: block; margin-top: 4px; font-size: 12px; color: #6c757d;">备注信息将被记录到云端提交中</small>
                </div>
            </div>
            <div class="modal-footer" style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; padding: 12px 16px 0;">
                <button type="button" class="btn btn-secondary" onclick="closeModal(this);" style="padding: 6px 16px;">取消</button>
                <button type="button" class="btn btn-primary" onclick="saveJsonWithFilename();" style="padding: 6px 16px;">保存</button>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
}

// 保存JSON文件（带文件名）
async function saveJsonWithFilename() {
    if (!currentState.jsonLevels || Object.keys(currentState.jsonLevels).length === 0) {
        showNotification('没有可保存的关卡数据', 'warning');
        return;
    }
    
    try {
        // 获取输入的文件名和备注
        const filenameInput = document.getElementById('save-json-filename');
        const descriptionInput = document.getElementById('save-json-description');
        
        let filename = filenameInput.value.trim();
        const description = descriptionInput ? descriptionInput.value.trim() : '';
        
        if (!filename) {
            showNotification('请输入文件名', 'warning');
            return;
        }
        
        // 确保文件名以.json结尾
        if (!filename.endsWith('.json')) {
            filename += '.json';
        }
        
        // 关闭模态框
        closeModal(filenameInput);
        
        // 直接保存，图片检查已在前面完成
        await saveJsonData(filename, description);
        
        // JSON文件已保存到本地记录
    } catch (error) {
        console.error('保存JSON文件失败:', error);
        showNotification('保存JSON文件失败', 'error');
    }
}

// 保存JSON数据到本地记录
async function saveJsonData(filename, description) {
    try {
        // 转换为JSON字符串（与服务器返回格式保持一致，包含levels属性）
        const jsonData = { levels: currentState.jsonLevels };
        const jsonString = JSON.stringify(jsonData, null, 2);
        
        // 保存到本地记录，包含备注信息
        await saveLocalRecord(filename, jsonString, description);
        
        // 保存成功，清除未保存修改标志
        currentState.hasUnsavedChanges = false;
        
        // 显示保存成功通知
        showNotification('JSON文件保存成功', 'success');
    } catch (error) {
        console.error('保存JSON数据失败:', error);
        showNotification('保存JSON文件失败', 'error');
    }
}

// 显示重复图片提示弹窗（用于保存操作）
function showDuplicateImagesModalForSave(duplicates, filename, description) {
    // 创建模态框容器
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
        z-index: 1050;
        background-color: rgba(0, 0, 0, 0.5);
    `;
    
    // 生成重复图片列表HTML
    const duplicatesHtml = duplicates.map(item => `
        <div style="margin-bottom: 12px;">
            <strong>图片: ${item.imageName}</strong>
            <div style="margin-left: 16px;">
                重复关卡: ${item.levels.join(', ')}
            </div>
        </div>
    `).join('');
    
    modal.innerHTML = `
        <div class="modal-content" style="background: white; border-radius: 8px; padding: 20px; max-width: 500px; width: 100%; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);">
            <div class="modal-header bg-warning text-white" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; padding: 12px 16px; border-radius: 6px 6px 0 0; background: linear-gradient(135deg, #ffd700 0%, #ffed4e 100%);">
                <h5 class="modal-title" style="margin: 0; font-size: 16px;">检测到重复图片</h5>
                <button type="button" class="close text-white" onclick="closeModal(this);" style="background: none; border: none; font-size: 20px; cursor: pointer;">
                    <span aria-hidden="true">&times;</span>
                </button>
            </div>
            <div class="modal-body" style="padding: 0 16px;">
                <p>以下图片在多个关卡中重复使用:</p>
                ${duplicatesHtml}
                <p style="margin-top: 16px;">是否继续保存？</p>
            </div>
            <div class="modal-footer" style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; padding: 12px 16px 0;">
                <button type="button" class="btn btn-secondary" onclick="closeModal(this);" style="padding: 6px 16px;">取消</button>
                <button type="button" class="btn btn-primary" onclick="closeModal(this); saveJsonData('${filename}', '${description}');" style="padding: 6px 16px;">继续保存</button>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
}

// 显示缺失图片提示弹窗（用于保存操作）
function showMissingImagesModalForSave(missingImages, filename, description) {
    // 创建模态框容器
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
        z-index: 1050;
        background-color: rgba(0, 0, 0, 0.5);
    `;
    
    // 生成缺失图片列表HTML
    const missingImagesHtml = missingImages.map(item => `
        <div style="margin-bottom: 12px;">
            <strong>关卡 ${item.level}</strong>
            <div style="margin-left: 16px;">
                缺失图片: ${item.imageName}
            </div>
        </div>
    `).join('');
    
    modal.innerHTML = `
        <div class="modal-content" style="background: white; border-radius: 8px; padding: 20px; max-width: 500px; width: 100%; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);">
            <div class="modal-header bg-warning text-white" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; padding: 12px 16px; border-radius: 6px 6px 0 0; background: linear-gradient(135deg, #ffd700 0%, #ffed4e 100%);">
                <h5 class="modal-title" style="margin: 0; font-size: 16px;">检测到缺失图片</h5>
                <button type="button" class="close text-white" onclick="closeModal(this);" style="background: none; border: none; font-size: 20px; cursor: pointer;">
                    <span aria-hidden="true">&times;</span>
                </button>
            </div>
            <div class="modal-body" style="padding: 0 16px;">
                <p>以下关卡使用的图片不存在于图片库中:</p>
                ${missingImagesHtml}
                <p style="margin-top: 16px;">是否继续保存？</p>
            </div>
            <div class="modal-footer" style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; padding: 12px 16px 0;">
                <button type="button" class="btn btn-secondary" onclick="closeModal(this);" style="padding: 6px 16px;">取消</button>
                <button type="button" class="btn btn-primary" onclick="closeModal(this); saveJsonData('${filename}', '${description}');" style="padding: 6px 16px;">继续保存</button>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
}

// 将JSON保存到本地文件
function saveJsonToLocal() {
    if (!currentState.jsonLevels || Object.keys(currentState.jsonLevels).length === 0) {
        showNotification('没有可保存的关卡数据', 'warning');
        return;
    }
    
    // 1. 先检测重复图片
    const duplicates = detectDuplicateImages();
    
    if (duplicates.length > 0) {
        // 显示重复图片提示弹窗
        showDuplicateImagesModal(duplicates);
    } else {
        // 2. 没有重复图片，再检查缺失图片
        const missingImages = checkMissingImages();
        
        if (missingImages.length > 0) {
            // 显示缺失图片提示弹窗
            showMissingImagesModal(missingImages);
        } else {
            // 3. 没有重复图片和缺失图片，显示保存弹窗
            showSaveDialog();
        }
    }
}

// 检查缺失图片（返回缺失图片数组）
function checkMissingImages() {
    // 确保currentState存在
    if (!currentState) {
        console.warn('当前状态未初始化，无法检查关卡图片');
        return [];
    }
    
    // 确保已加载JSON关卡数据
    if (!currentState.jsonLevels || typeof currentState.jsonLevels !== 'object' || Object.keys(currentState.jsonLevels).length === 0) {
        console.warn('未加载关卡数据，无法检查关卡图片');
        return [];
    }
    
    // 确保已加载图片库
    if (!currentState.allImages || !Array.isArray(currentState.allImages) || currentState.allImages.length === 0) {
        console.warn('未加载图片库，无法检查关卡图片');
        return [];
    }
    
    // 收集图片库中所有可用的图片名（小写，用于比较）
    const availableImageNames = new Set(
        currentState.allImages.map(img => {
            // 确保img和img.name存在
            if (!img || typeof img.name !== 'string') {
                return '';
            }
            return img.name.toLowerCase();
        }).filter(name => name !== '')
    );
    
    // 收集缺失图片的关卡
    const missingImages = [];
    
    // 遍历所有关卡
    Object.keys(currentState.jsonLevels).forEach(levelKey => {
        // 只处理数字键（实际关卡）
        if (isNaN(Number(levelKey))) {
            return;
        }
        
        const level = currentState.jsonLevels[levelKey];
        // 确保level和level.pngName存在
        if (level && typeof level.pngName === 'string' && level.pngName.trim() !== '') {
            // 使用ImageUtils提取实际文件名
            const actualFilename = ImageUtils.extractActualFilename(level.pngName);
            // 检查图片是否存在（大小写不敏感）
            if (actualFilename && !availableImageNames.has(actualFilename.toLowerCase())) {
                missingImages.push({
                    level: levelKey,
                    imageName: actualFilename
                });
            }
        }
    });
    
    return missingImages;
}

// 显示保存弹窗
function showSaveDialog() {
    // 检查当前是否有选中的JSON文件
    if (currentState.selectedJson) {
        // 有选中的JSON文件，显示重命名弹窗
        continueSaveJsonToLocal();
    } else {
        // 没有选中的JSON文件，直接保存
        continueSaveJsonToLocal();
    }
}

// 上传JSON文件并支持重命名
function uploadJsonWithRename() {
    if (!currentState.selectedJson) {
        showNotification('请先选择JSON文件', 'warning');
        return;
    }
    
    // 显示本地保存记录选择弹窗
    showLocalSaveSelectionModal();
}

// 显示本地保存记录选择弹窗
async function showLocalSaveSelectionModal() {
    try {
        // 获取本地保存记录
        const records = await getLocalSaveRecords();
        
        // 创建模态框容器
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
            z-index: 1050;
            background-color: rgba(0, 0, 0, 0.5);
        `;
        const confirmMessage2 = isSuperUser ? '提交将覆盖当前选择的JSON文件' : '确认后将提交到审核中心，等待超级管理员审核';
        
        // 生成记录列表HTML
        let recordsHtml = '';
        if (records.length === 0) {
            recordsHtml = `
                <div class="empty-state" style="padding: 40px 20px; text-align: center;">
                    <i class="fas fa-folder-open" style="font-size: 48px; color: #ccc; margin-bottom: 16px;"></i>
                    <p style="color: #999;">暂无本地保存记录</p>
                </div>
            `;
        } else {
            recordsHtml = `
                <div class="json-list" style="max-height: 400px; overflow-y: auto; border: 1px solid #ddd; border-radius: 6px;">
                    ${records.map(record => {
                        // 构建备注信息显示内容
                        const descriptionHtml = record.description && record.description.trim() ? 
                            `<div style="margin-top: 6px; padding: 6px; background: #fffbe6; border: 1px solid #ffe58f; border-radius: 3px; font-size: 11px; color: #d48806;">
                                <div style="font-weight: 500; display: inline;">备注：</div>
                                <div style="white-space: pre-wrap; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; display: inline;">${record.description}</div>
                            </div>` : 
                            `<div style="margin-top: 6px; font-size: 11px; color: #52c41a;">无备注</div>`;
                        
                        return `
                        <div class="json-item" style="padding: 12px 16px; border-bottom: 1px solid #eee; cursor: pointer; transition: background-color 0.2s;" 
                             data-record-id="${record.id}" data-record-filename="${record.filename}">
                            <div class="json-name" style="font-weight: 500; color: #262626; margin-bottom: 4px;">${record.filename}</div>
                            <div class="json-meta" style="font-size: 12px; color: #8c8c8c;">
                                <span>${new Date(record.saveTime).toLocaleString('zh-CN')}</span> • 
                                <span>${formatFileSize(record.size)}</span>
                            </div>
                            ${descriptionHtml}
                        </div>
                        `;
                    }).join('')}
                </div>
            `;
        }
        
        // 生成模态框HTML
        modal.innerHTML = `
            <div class="modal-content" style="background: white; border-radius: 8px; padding: 20px; max-width: 600px; width: 100%; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);">
                <div class="modal-header bg-primary text-white" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; padding: 12px 16px; border-radius: 6px 6px 0 0; background: linear-gradient(135deg, #4fa8fb 0%, #87c5ff 100%);">
                    <h5 class="modal-title" style="margin: 0; font-size: 16px;">选择本地记录</h5>
                    <button type="button" class="close text-white" onclick="closeModal(this);" style="background: none; border: none; font-size: 20px; cursor: pointer;">
                        <span aria-hidden="true">&times;</span>
                    </button>
                </div>
                <div class="modal-body" style="padding: 0 16px;">
                    <p style="margin-bottom: 16px;">${confirmMessage2}</p>
                    ${recordsHtml}
                </div>
                <div class="modal-footer" style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; padding: 12px 16px 0;">
                    <button type="button" class="btn btn-secondary" onclick="closeModal(this);" style="padding: 6px 16px;">取消</button>
                    ${records.length > 0 ? `
                        <button type="button" class="btn btn-primary" id="use-current-json-btn" style="padding: 6px 16px;">使用当前JSON</button>
                    ` : ''}
                </div>
            </div>
        `;
        
        document.body.appendChild(modal);
        
        // 添加事件监听器
        modal.querySelectorAll('.json-item').forEach(item => {
            item.addEventListener('click', async () => {
                const recordId = parseInt(item.dataset.recordId);
                const filename = item.dataset.recordFilename;
                
                // 关闭当前弹窗
                closeModal(modal);
                
                // 获取完整记录对象
                const allRecords = await getLocalSaveRecords();
                const record = allRecords.find(r => r.id === recordId);
                
                if (record) {
                    // 显示自定义确认模态框，传递完整记录对象
                    showCustomConfirmModal(record);
                } else {
                    showNotification('未找到指定记录', 'error');
                }
            });
        });
        
        // 使用当前JSON上传
        const useCurrentBtn = modal.getElementById('use-current-json-btn');
        if (useCurrentBtn) {
            useCurrentBtn.addEventListener('click', () => {
                // 关闭当前弹窗
                closeModal(modal);
                
                // 继续上传流程
                proceedWithUpload();
            });
        }
        
        // 自定义确认模态框
        function showCustomConfirmModal(record) {
            // 调试：打印record对象内容
            console.log('record对象内容:', record);
            
            // 检查用户角色
            const isSuperUser = window.isSuperUser || localStorage.getItem('isSuperUser') === 'true';
            
            // 创建模态框容器
            const confirmModal = document.createElement('div');
            confirmModal.className = 'modal-overlay';
            confirmModal.style.cssText = `
                position: fixed;
                top: 0;
                left: 0;
                width: 100%;
                height: 100%;
                display: flex;
                justify-content: center;
                align-items: center;
                z-index: 1050;
                background-color: rgba(0, 0, 0, 0.5);
            `;
            
            // 确保record对象存在description属性
            const recordDescription = record.description || '';
            // 调试：打印record.description的值
            console.log('record.description的值:', recordDescription);
            
            const descriptionHtml = recordDescription.trim() ? 
                `<div style="margin-top: 8px; padding: 8px; background: #fffbe6; border: 1px solid #ffe58f; border-radius: 4px; font-size: 13px;">
                    <div style="font-weight: 500; color: #fa8c16; display: inline;">保存备注：</div>
                    <div style="color: #d48806; white-space: pre-wrap; display: inline;">${recordDescription}</div>
                </div>` : 
                `<div style="margin-top: 8px; padding: 8px; background: #f6ffed; border: 1px solid #b7eb8f; border-radius: 4px; font-size: 13px; color: #52c41a;">
                    无保存备注
                </div>`;
            
            // 创建确认信息文本
            const confirmMessage = isSuperUser ? '确认后将直接推送到云端，无需额外确认' : '';
            const confirmMessage1 = isSuperUser ? '提交将覆盖当前选择的JSON文件' : '确认后将提交到审核中心，等待超级管理员审核';
            
            confirmModal.innerHTML = `
                <div class="modal-content" style="background: white; border-radius: 8px; padding: 0; max-width: 400px; width: 100%; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);">
                    <div class="modal-header bg-primary text-white" style="display: flex; justify-content: space-between; align-items: center; padding: 12px 16px; border-radius: 6px 6px 0 0; background: linear-gradient(135deg, #4fa8fb 0%, #87c5ff 100%);">
                        <h5 class="modal-title" style="margin: 0; font-size: 16px;">
                            <i class="fas fa-exclamation-triangle"></i> 确认提交
                        </h5>
                        <button type="button" class="close text-white" onclick="closeModal(this);" style="background: none; border: none; font-size: 20px; cursor: pointer;">
                            <span aria-hidden="true">&times;</span>
                        </button>
                    </div>
                    <div class="modal-body" style="padding: 20px 16px;">
                        <div style="display: flex; align-items: flex-start; margin-bottom: 16px;">
                            <i class="fas fa-info-circle" style="color: #1890ff; font-size: 24px; margin-right: 12px; margin-top: 2px;"></i>
                            <div>
                                <p style="margin: 0 0 8px 0; font-weight: 500;">${confirmMessage1}</p>
                                <p style="margin: 0; font-size: 14px; color: #666;">${confirmMessage}</p>
                            </div>
                        </div>
                        <div class="file-info" style="background: #f5f5f5; padding: 12px; border-radius: 6px; font-size: 14px;">
                            <div style="margin-bottom: 4px; font-weight: 500;">${record.filename}</div>
                            <div style="color: #666; font-size: 12px;">${new Date(record.saveTime).toLocaleString('zh-CN')} • ${formatFileSize(record.size)}</div>
                            ${descriptionHtml}
                        </div>
                    </div>
                    <div class="modal-footer" style="display: flex; justify-content: flex-end; gap: 8px; padding: 12px 16px; border-top: 1px solid #eee;">
                        <button type="button" class="btn btn-secondary" onclick="closeModal(this);" style="padding: 6px 16px; background: #f0f0f0; color: #333; border: 1px solid #d9d9d9; border-radius: 4px; cursor: pointer; transition: all 0.3s; &:hover { background: #e6e6e6; }">取消</button>
                        <button type="button" class="btn btn-primary" id="confirm-submit-btn" style="padding: 6px 16px; background: linear-gradient(135deg, #4fa8fb 0%, #87c5ff 100%); color: white; border: none; border-radius: 4px; cursor: pointer; transition: all 0.3s; &:hover { opacity: 0.9; }">确认提交</button>
                    </div>
                </div>
            `;
            
            document.body.appendChild(confirmModal);
            
            // 确认提交
            const confirmBtn = confirmModal.getElementById('confirm-submit-btn');
            confirmBtn.addEventListener('click', async () => {
                // 关闭确认弹窗
                closeModal(confirmModal);
                
                try {
                    // 解析JSON内容
                    const jsonContent = JSON.parse(record.content);
                    
                    // 确保jsonContent是正确的格式
                    let levelsData = jsonContent;
                    // 检查是否是从服务器返回的格式（包含levels属性）
                    if (jsonContent.levels) {
                        levelsData = jsonContent.levels;
                    }
                    
                    // 覆盖当前JSON数据
                    currentState.jsonLevels = levelsData;
                    
                    // 1. 检测重复图片
                    const duplicates = detectDuplicateImages();
                    
                    if (duplicates.length > 0) {
                        // 显示重复图片提示弹窗，确保传递备注信息
                        showDuplicateImagesModalForUploadWithDescription(duplicates, true, record.description);
                    } else {
                        // 2. 检测缺失图片
                        const missingImages = checkMissingImages();
                        
                        if (missingImages.length > 0) {
                            // 显示缺失图片提示弹窗，传递备注信息
                            showMissingImagesModalForUploadWithDescription(missingImages, true, record.description);
                        } else {
                            // 3. 没有重复和缺失图片，直接上传，传递备注信息
                            uploadJsonToServer(filename, true, record.description);
                        }
                    }
                } catch (error) {
                    console.error('加载本地记录失败:', error);
                    showNotification('加载本地记录失败', 'error');
                }
            });
        }
    } catch (error) {
        console.error('显示本地保存记录弹窗失败:', error);
        showNotification('获取本地记录失败', 'error');
    }
}

// 继续上传流程
function proceedWithUpload(autoPush = false) {
    if (!currentState.jsonLevels || Object.keys(currentState.jsonLevels).length === 0) {
        showNotification('没有可上传的关卡数据', 'warning');
        return;
    }
    
    // 检查用户角色，普通用户自动提交到审核中心
    const isSuperUser = window.isSuperUser || localStorage.getItem('isSuperUser') === 'true';
    
    // 普通用户自动设置autoPush为true，确保直接进入审核流程
    const finalAutoPush = !isSuperUser || autoPush;
    
    // 检测重复图片
    const duplicates = detectDuplicateImages();
    
    if (duplicates.length > 0) {
        // 显示重复图片提示弹窗
        showDuplicateImagesModalForUpload(duplicates, finalAutoPush);
    } else {
        // 没有重复图片，直接使用当前文件名上传
        uploadJsonToServer(currentState.selectedJson.name, finalAutoPush);
    }
}

// 关闭模态框函数
function closeModal(element) {
    // 移除当前模态框容器（.modal-overlay）
    const modalOverlay = element.closest('.modal-overlay');
    if (modalOverlay) {
        modalOverlay.remove();
    }
    
    // 移除所有旧的模态框背景蒙层（兼容旧结构）
    const backdrops = document.querySelectorAll('.modal-backdrop');
    backdrops.forEach(backdrop => {
        backdrop.remove();
    });
    
    // 移除所有旧的模态框元素（兼容旧结构）
    const oldModals = document.querySelectorAll('.modal.fade.show');
    oldModals.forEach(modal => {
        modal.remove();
    });
}

// 显示上传用的重复图片提示弹窗
function showDuplicateImagesModalForUpload(duplicates, autoPush = false) {
    showDuplicateImagesModalForUploadWithDescription(duplicates, autoPush, '');
}

// 显示上传用的重复图片提示弹窗（支持备注信息）
function showDuplicateImagesModalForUploadWithDescription(duplicates, autoPush = false, description = '') {
    // 创建模态框容器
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
        z-index: 1050;
        background-color: rgba(0, 0, 0, 0.5);
    `;
    
    // 生成重复图片列表HTML
    const duplicatesHtml = duplicates.map(item => `
        <div style="margin-bottom: 12px;">
            <strong>图片: ${item.imageName}</strong>
            <div style="margin-left: 16px;">
                重复关卡: ${item.levels.join(', ')}
            </div>
        </div>
    `).join('');
    
    modal.innerHTML = `
        <div class="modal-content" style="background: white; border-radius: 8px; padding: 20px; max-width: 500px; width: 100%; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);">
            <div class="modal-header bg-warning text-white" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; padding: 12px 16px; border-radius: 6px 6px 0 0; background: linear-gradient(135deg, #ffd700 0%, #ffed4e 100%);">
                <h5 class="modal-title" style="margin: 0; font-size: 16px;">检测到重复图片</h5>
                <button type="button" class="close text-white" onclick="closeModal(this);" style="background: none; border: none; font-size: 20px; cursor: pointer;">
                    <span aria-hidden="true">&times;</span>
                </button>
            </div>
            <div class="modal-body" style="padding: 0 16px;">
                <p>以下图片在多个关卡中重复使用:</p>
                ${duplicatesHtml}
                <p style="margin-top: 16px;">是否继续上传？</p>
                ${autoPush ? `<p style="margin-top: 8px; font-size: 14px; color: #1890ff;">继续上传后将直接推送到云端，无需额外确认</p>` : ''}
            </div>
            <div class="modal-footer" style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; padding: 12px 16px 0;">
                <button type="button" class="btn btn-secondary" onclick="closeModal(this);" style="padding: 6px 16px;">取消</button>
                <button type="button" class="btn btn-primary" onclick="closeModal(this); uploadJsonToServer(currentState.selectedJson.name, ${autoPush}, '${description}');" style="padding: 6px 16px;">继续上传</button>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
}

// 显示缺失图片提示弹窗（用于上传操作，带备注信息）
function showMissingImagesModalForUploadWithDescription(missingImages, autoPush = false, description = '') {
    // 创建模态框容器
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
        z-index: 1050;
        background-color: rgba(0, 0, 0, 0.5);
    `;
    
    // 生成缺失图片列表HTML
    const missingImagesHtml = missingImages.map(item => `
        <div style="margin-bottom: 12px;">
            <strong>关卡 ${item.level}</strong>
            <div style="margin-left: 16px;">
                缺失图片: ${item.imageName}
            </div>
        </div>
    `).join('');
    
    modal.innerHTML = `
        <div class="modal-content" style="background: white; border-radius: 8px; padding: 20px; max-width: 500px; width: 100%; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);">
            <div class="modal-header bg-warning text-white" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; padding: 12px 16px; border-radius: 6px 6px 0 0; background: linear-gradient(135deg, #ffd700 0%, #ffed4e 100%);">
                <h5 class="modal-title" style="margin: 0; font-size: 16px;">检测到缺失图片</h5>
                <button type="button" class="close text-white" onclick="closeModal(this);" style="background: none; border: none; font-size: 20px; cursor: pointer;">
                    <span aria-hidden="true">&times;</span>
                </button>
            </div>
            <div class="modal-body" style="padding: 0 16px;">
                <p>以下关卡使用的图片不存在于图片库中:</p>
                ${missingImagesHtml}
                <p style="margin-top: 16px;">是否继续上传？</p>
                ${autoPush ? `<p style="margin-top: 8px; font-size: 14px; color: #1890ff;">继续上传后将直接推送到云端，无需额外确认</p>` : ''}
            </div>
            <div class="modal-footer" style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; padding: 12px 16px 0;">
                <button type="button" class="btn btn-secondary" onclick="closeModal(this);" style="padding: 6px 16px;">取消</button>
                <button type="button" class="btn btn-primary" onclick="closeModal(this); uploadJsonToServer(currentState.selectedJson.name, ${autoPush}, '${description}');" style="padding: 6px 16px;">继续上传</button>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
}

// 显示重命名弹窗
function showRenameModalForUpload() {
    // 创建重命名弹窗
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
        z-index: 1050;
        background-color: rgba(0, 0, 0, 0.5);
    `;
    
    modal.innerHTML = `
        <div class="modal-content" style="background: white; border-radius: 8px; padding: 20px; max-width: 500px; width: 100%; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);">
            <div class="modal-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; padding: 12px 16px; border-radius: 6px 6px 0 0; background: linear-gradient(135deg, #4fa8fb 0%, #87c5ff 100%); color: white;">
                <h5 class="modal-title" style="margin: 0; font-size: 16px;">重命名JSON文件</h5>
                <button type="button" class="close" onclick="closeModal(this);" style="background: none; border: none; font-size: 20px; cursor: pointer; color: white;">
                    <span aria-hidden="true">&times;</span>
                </button>
            </div>
            <div class="modal-body" style="padding: 0 16px;">
                <div class="form-group" style="margin-bottom: 16px;">
                    <label for="json-filename" style="display: block; margin-bottom: 8px; font-weight: 500;">文件名</label>
                    <input type="text" class="form-control" id="json-filename" placeholder="请输入文件名" 
                           value="${currentState.selectedJson ? currentState.selectedJson.name : 'level_data.json'}" 
                           style="width: 100%; padding: 8px 12px; border: 1px solid #ddd; border-radius: 6px; font-size: 14px;">
                    <small class="form-text text-muted" style="display: block; margin-top: 4px; font-size: 12px; color: #6c757d;">请确保文件名以.json结尾</small>
                </div>
            </div>
            <div class="modal-footer" style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; padding: 12px 16px 0;">
                <button type="button" class="btn btn-secondary" onclick="closeModal(this);" style="padding: 6px 16px;">取消</button>
                <button type="button" class="btn btn-primary" onclick="submitJsonUpload()" style="padding: 6px 16px;">上传</button>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
    
    // 提交上传
    window.submitJsonUpload = function() {
        const filenameInput = document.getElementById('json-filename');
        let filename = filenameInput.value.trim();
        
        if (!filename) {
            showNotification('请输入文件名', 'warning');
            return;
        }
        
        // 确保文件名以.json结尾
        if (!filename.endsWith('.json')) {
            filename += '.json';
        }
        
        // 关闭弹窗
        closeModal(filenameInput);
        
        // 执行上传
        uploadJsonToServer(filename);
    };
}

// 上传JSON文件到服务器
async function uploadJsonToServer(filename, autoPush = false, description = '') {
    try {

        
        // 转换为JSON字符串
        const jsonString = JSON.stringify(currentState.jsonLevels, null, 2);
        
        // 创建FormData对象
        const formData = new FormData();
        formData.append('file', new Blob([jsonString], { type: 'application/json' }), filename);
        
        // 调用API上传文件
        const response = await apiCall(`${API_BASE_URL}/upload-json-file/`, {
            method: 'POST',
            body: formData
        });
        
        const data = await response.json();
        
        if (data.success) {
            // 检查用户角色
            const isSuperUser = window.isSuperUser || localStorage.getItem('isSuperUser') === 'true';
            
            // 保存关卡到任务记录中
            const taskId = await saveLevelToTask(filename, description);
            
            if (isSuperUser) {
                // 超级管理员可以选择是否直接推送到云端
                // 如果是自动推送，直接推送到云端，无需询问
                if (autoPush) {
                    await pushTaskToCloud(taskId);
                } else {
                    // 询问用户是否要推送到云端
                    if (confirm('JSON文件已成功上传，是否要推送到云端？')) {
                        await pushTaskToCloud(taskId);
                    }
                }
            } else {
                // 普通用户直接提交到审核中心，无需询问
                await pushTaskToCloud(taskId);
            }
            
            // 上传成功后留在当前页面
            // Refresh the JSON file list to include the updated file
            loadJsonFiles();
        } else {
            showNotification(`上传失败: ${data.message}`, 'error');
        }
    } catch (error) {
        console.error('上传JSON文件失败:', error);
        showNotification('上传JSON文件失败', 'error');
    }
}

// 保存关卡到任务记录中
async function saveLevelToTask(jsonName, description = '') {
    try {
        // 提取关卡数据
        const levels = currentState.jsonLevels;
        
        // 提取关卡图片
        const levelImages = [];
        for (const levelId in levels) {
            const level = levels[levelId];
            if (level.image) {
                levelImages.push(level.image);
            }
        }
        
        // 检查用户角色
        const isSuperUser = window.isSuperUser || localStorage.getItem('isSuperUser') === 'true';
        
        // 调用保存草稿API
        const response = await apiCall(`${API_BASE_URL}/save-draft/`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                json_name: jsonName,
                levels: levels,
                level_images: levelImages,
                description: description,
                status: isSuperUser ? 'draft' : 'pending' // 普通用户提交的任务状态为待审核
            })
        });
        
        if (response.ok) {
            const data = await response.json();
            return data.task_id; // 返回任务ID
        } else {
            console.error('保存关卡任务失败:', response.status);
            return null;
        }
    } catch (error) {
        console.error('保存关卡任务时发生错误:', error);
        return null;
    }
}

// 推送到云端或提交审核
async function pushTaskToCloud(taskId) {
    if (!taskId) {
        return;
    }
    
    try {
        // 检查用户角色
        const isSuperUser = window.isSuperUser || localStorage.getItem('isSuperUser') === 'true';
        
        if (isSuperUser) {
            // 超级管理员直接推送到云端

            
            // 调用推送API
            const response = await apiCall(`${API_BASE_URL}/tasks/${taskId}/push/`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    push_method: 'direct'
                })
            });
            
            if (!response || !response.ok) {
                console.error('推送到云端失败:', response ? response.status : '未知错误');
                showNotification('推送到云端失败，请稍后重试', 'error');
            }
        } else {
            // 普通用户提交到审核中心

            
            // 调用提交审核API
            const response = await apiCall(`${API_BASE_URL}/tasks/${taskId}/submit-for-review/`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    submit_method: 'review'
                })
            });
            
            if (!response.ok) {
                console.error('提交到审核中心失败:', response.status);
                showNotification('提交到审核中心失败，请稍后重试', 'error');
            }
        }
    } catch (error) {
        console.error('提交操作失败:', error);
        showNotification('提交操作失败，请稍后重试', 'error');
    }
}

// 根据标签筛选图片
async function filterImagesByTags() {
    const tags = Object.values(currentState.selectedCategoryTags);
    
    if (tags.length === 0) {
        // 如果没有选择标签，恢复显示所有图片
        currentState.filteredImages = [...currentState.allImages];
        renderImageGrid();
        return;
    }
    
    try {
        // 调用API根据标签获取图片
        const tagsStr = tags.join(',');
        const apiUrl = `${API_BASE_URL}/images-by-tags/?tags=${encodeURIComponent(tagsStr)}`;
        const response = await apiCall(apiUrl);
        if (!response) return;
        
        const data = await response.json();
        
        if (data.images && Array.isArray(data.images)) {
            // 根据获取到的图片文件名过滤现有的图片列表
            const tagImageNames = new Set(data.images);
            currentState.filteredImages = currentState.allImages.filter(image => 
                tagImageNames.has(image.name)
            );
            
            // 更新主图片列表为标签筛选结果
            renderImageGrid();
        }
    } catch (error) {
        console.error('根据标签筛选图片失败:', error);
        showNotification('根据标签筛选图片失败', 'error');
    }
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
            <img src="${ImageUtils.getImageUrl(image.name)}" alt="${image.name}" 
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
    
    // 恢复显示所有图片
    currentState.filteredImages = [...currentState.allImages];
    renderImageGrid();
    

}

// 搜索图片
function filterImages() {
    const searchTerm = document.getElementById('image-search').value.toLowerCase();
    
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

    
    // 更新下拉按钮文本
    const filterBtn = document.getElementById('filterDropdownBtn');
    if (filterBtn) {
        filterBtn.innerHTML = `未使用 <i class="fas fa-chevron-down"></i>`;
    }
}

// 筛选未分类图片
async function filterUncategorizedImages() {
    try {
        // 调用API获取所有已标签图片
        const apiUrl = `${API_BASE_URL}/images-by-tags/?tags=all`;
        const response = await apiCall(apiUrl);
        if (!response) return;
        
        const data = await response.json();
        
        // 获取已标签的图片文件名集合
        const taggedImageNames = new Set(data.images || []);
        
        const tags = Object.values(currentState.selectedCategoryTags);
        let filteredImages = [];
        
        if (tags.length > 0) {
            // 如果有已选标签，只显示这些标签下的未分类图片
            filteredImages = currentState.filteredImages.filter(image => 
                !taggedImageNames.has(image.name)
            );
        } else {
            // 如果没有已选标签，显示所有未分类图片
            filteredImages = currentState.allImages.filter(image => 
                !taggedImageNames.has(image.name)
            );
        }
        
        currentState.filteredImages = filteredImages;
        renderImageGrid();

        
        // 更新下拉按钮文本
        const filterBtn = document.getElementById('filterDropdownBtn');
        if (filterBtn) {
            filterBtn.innerHTML = `未分类 <i class="fas fa-chevron-down"></i>`;
        }
    } catch (error) {
        console.error('获取已标签图片失败:', error);
        showNotification('获取已标签图片失败', 'error');
    }
}

// 重置筛选条件
function resetFilter() {
    currentState.filteredImages = [...currentState.allImages];
    document.getElementById('image-search').value = '';
    
    // 清空已选标签
    currentState.selectedCategoryTags = {};
    updateMainSelectedTags();
    
    // 重置当前分类，确保下次打开弹窗时显示第一个分类
    currentState.currentCategory = null;
    
    // 检查标签弹窗是否打开，如果打开则关闭它
    const tagModal = document.getElementById('tag-modal');
    if (tagModal && tagModal.style.display === 'flex') {
        tagModal.style.display = 'none';
    }
    
    renderImageGrid();

    
    // 更新下拉按钮文本为默认值
    const filterBtn = document.getElementById('filterDropdownBtn');
    if (filterBtn) {
        filterBtn.innerHTML = `筛选 <i class="fas fa-chevron-down"></i>`;
    }
}

// 打开拼图面板
function addToLevelPreview(imageId) {
    const image = currentState.allImages.find(img => img.id === imageId);
    if (image) {
        openPuzzlePanel(image);
    }
}

// 修改openPuzzlePanel函数，确保使用原图URL
function openPuzzlePanel(image) {
    console.log('openPuzzlePanel called with image:', image);
    
    // 保存当前图片信息，确保使用原始URL
    puzzleState.currentImage = {
        ...image,
        url: image.url // 确保使用原始URL，不使用缩略图
    };
    
    // 设置默认网格尺寸
    puzzleState.gridSize = 3;
    
    // 获取当前页面主体
    const body = document.body;
    
    // 创建或获取拼图面板
    let puzzlePanel = document.getElementById('puzzlePanel');
    if (!puzzlePanel) {
        console.log('Creating new puzzle panel');
        puzzlePanel = createPuzzlePanel();
        console.log('Puzzle panel created:', puzzlePanel);
    } else {
        console.log('Puzzle panel already exists:', puzzlePanel);
    }
    
    // 确保拼图面板显示
    puzzlePanel.style.display = 'block';
    
    // 调整拼图面板样式，确保它显示在右侧，宽度30%
    puzzlePanel.style.position = 'fixed';
    puzzlePanel.style.top = '60px'; // 适应导航栏高度
    puzzlePanel.style.right = '0';
    puzzlePanel.style.width = '29.5%';
    puzzlePanel.style.height = 'calc(100% - 60px)'; // 适应导航栏高度
    puzzlePanel.style.zIndex = '10000';
    puzzlePanel.style.visibility = 'visible';
    puzzlePanel.style.opacity = '1';
    
    // 调整main-container的margin-right，为拼图预览留出空间
    const mainContainer = document.querySelector('.main-container');
    if (mainContainer) {
        mainContainer.style.marginRight = '30%';
        mainContainer.style.transition = 'margin-right 0.3s cubic-bezier(0.4, 0, 0.2, 1)';
    }
    
    // 调整左侧面板（图片列表）宽度为30%
    const leftPanel = document.querySelector('.left-panel');
    if (leftPanel) {
        leftPanel.style.flex = '0 0 40%';
        leftPanel.style.transition = 'flex 0.3s cubic-bezier(0.4, 0, 0.2, 1)';
    }
    
    // 调整右侧面板（关卡展示）宽度为40%
    const rightPanel = document.querySelector('.right-panel');
    if (rightPanel) {
        rightPanel.style.flex = '0 0 60%'; // 70% - 因为main-container会被压缩30%
        rightPanel.style.transition = 'flex 0.3s cubic-bezier(0.4, 0, 0.2, 1)';
    }
    
    // 生成拼图游戏
    console.log('Calling generatePuzzle');
    generatePuzzle();
    
    // 更新UI显示
    console.log('Calling updatePuzzleUI');
    updatePuzzleUI(image);
    
    console.log('openPuzzlePanel completed');
}



// 拼图状态
if (typeof puzzleState === 'undefined') {
    var puzzleState = {
    // 配置信息
    gridSize: 3,              // 网格尺寸
    totalPieces: 0,           // 总拼块数
    imageUrl: null,
    
    // 状态数据
    currentImage: null,
    pieces: [],               // 拼块数组
    originalPieces: [],       // 原始拼块数组（用于重置）
    pieceSize: {              // 拼块尺寸
        width: 0,
        height: 0
    },
    puzzleSize: {             // 拼图整体尺寸
        width: 0,
        height: 0
    },
    
    // 游戏状态
    isDragging: false,        // 是否正在拖动
    draggedPiece: null,       // 当前拖动的拼块
    isPuzzleMode: false,      // 是否处于拼图模式
    movesCount: 0,            // 移动次数
    startTime: null,          // 游戏开始时间
    isSolved: false,          // 是否已解决
    
    // DOM缓存
    cache: {
        puzzlePanel: null,
        puzzleBoard: null,
        originalImage: null,
        gridSizeDropdown: null,
        pieceElements: {}
    }
};
}

// 新的核心拼图函数

// 2.1 生成拼图 ( generatePuzzle() )
// - 功能 : 触发拼图生成流程
// - 流程 :
//   1. 检查当前是否有加载图片
//   2. 获取用户选择的拼图尺寸（3×3 到 8×8）
//   3. 调用 createPuzzle() 创建拼图块
//   4. 调用 showPuzzleMode() 切换到拼图模式
function generatePuzzle() {
    console.log('开始生成拼图');
    
    // 1. 检查当前是否有加载图片
    if (!puzzleState.currentImage) {
        showNotification('未找到图片信息', 'warning');
        return;
    }
    
    // 2. 获取用户选择的拼图尺寸（3×3 到 8×8）
    const gridSizeSelect = document.getElementById('gridSizeSelect');
    if (gridSizeSelect) {
        puzzleState.gridSize = parseInt(gridSizeSelect.value);
    } else {
        // 默认使用3x3
        puzzleState.gridSize = 3;
    }
    
    // 3. 调用 createPuzzle() 创建拼图块
    createPuzzle();
    
    // 4. 调用 showPuzzleMode() 切换到拼图模式
    showPuzzleMode();
    
    console.log('拼图生成流程完成');
}

// 2.2 创建拼图块 ( createPuzzle() )
// - 功能 : 将原图分割成指定数量的拼图块
// - 实现 :
//   1. 使用 HTML5 Canvas 绘制原始图片
//   2. 根据指定尺寸（如 5×5）计算每个拼图块的大小
//   3. 将 Canvas 分割成多个小 Canvas，每个对应一个拼图块
//   4. 为每个拼图块保存原始位置信息
//   5. 调用 shufflePuzzle() 打乱拼图块
function createPuzzle() {
    console.log('开始创建拼图块');
    
    const image = puzzleState.currentImage;
    const gridSize = puzzleState.gridSize;
    
    // 重置状态
    puzzleState.pieces = [];
    puzzleState.originalPieces = [];
    puzzleState.totalPieces = gridSize * gridSize;
    puzzleState.imageUrl = image.url;
    puzzleState.movesCount = 0;
    puzzleState.startTime = Date.now();
    puzzleState.isSolved = false;
    
    // 创建Canvas用于图片分割
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    
    // 加载图片并分割
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = function() {
        // 计算合适的拼图尺寸 - 放大画布
        const maxSize = 800;
        let width = img.width;
        let height = img.height;
        
        // 保持比例缩放
        if (width > height) {
            if (width > maxSize) {
                height = Math.round(height * (maxSize / width));
                width = maxSize;
            }
        } else {
            if (height > maxSize) {
                width = Math.round(width * (maxSize / height));
                height = maxSize;
            }
        }
        
        puzzleState.puzzleSize = { width, height };
        puzzleState.pieceSize = {
            width: width / gridSize,
            height: height / gridSize
        };
        
        // 设置Canvas尺寸
        canvas.width = width;
        canvas.height = height;
        ctx.drawImage(img, 0, 0, width, height);
        
        // 创建拼图块
        for (let row = 0; row < gridSize; row++) {
            for (let col = 0; col < gridSize; col++) {
                // 计算拼块在原始图片中的位置
                const x = col * puzzleState.pieceSize.width;
                const y = row * puzzleState.pieceSize.height;
                
                // 创建拼块对象
                const piece = {
                    id: `piece_${row}_${col}`,
                    originalRow: row,
                    originalCol: col,
                    currentRow: row,
                    currentCol: col,
                    x: x,
                    y: y,
                    width: puzzleState.pieceSize.width,
                    height: puzzleState.pieceSize.height,
                    imageData: null
                };
                
                // 创建小Canvas并绘制拼块
                const pieceCanvas = document.createElement('canvas');
                pieceCanvas.width = puzzleState.pieceSize.width;
                pieceCanvas.height = puzzleState.pieceSize.height;
                const pieceCtx = pieceCanvas.getContext('2d');
                pieceCtx.drawImage(canvas, x, y, puzzleState.pieceSize.width, puzzleState.pieceSize.height, 0, 0, puzzleState.pieceSize.width, puzzleState.pieceSize.height);
                
                // 保存拼块的图像数据
                piece.imageData = pieceCanvas.toDataURL();
                
                // 添加到拼块数组
                puzzleState.pieces.push(piece);
            }
        }
        
        // 保存原始拼块数组（用于重置）
        puzzleState.originalPieces = JSON.parse(JSON.stringify(puzzleState.pieces));
        
        // 调用 shufflePuzzle() 打乱拼图块
        shufflePuzzle();
        
        // 显示拼图
        displayPuzzle();
        
        console.log('拼图块创建完成');
    };
    
    img.src = image.url;
}

// 2.3 显示拼图 ( displayPuzzle() )
// - 功能 : 在页面上显示拼图
// - 实现 :
//   1. 根据窗口大小计算合适的拼图显示尺寸
//   2. 使用 CSS Grid 布局创建拼图网格
//   3. 为每个拼图块创建 img 元素
//   4. 设置拖拽事件监听器
//   5. 将拼图块添加到网格中
function displayPuzzle() {
    console.log('开始显示拼图');
    
    // 确保拼图面板已经初始化，如果没有则尝试重新获取
    let puzzleBoard = puzzleState.cache.puzzleBoard;
    if (!puzzleBoard) {
        console.log('尝试重新获取拼图面板');
        puzzleBoard = document.getElementById('puzzleBoard');
        if (!puzzleBoard) {
            console.error('拼图面板未初始化');
            return;
        }
        puzzleState.cache.puzzleBoard = puzzleBoard;
    }
    
    // 1. 根据窗口大小计算合适的拼图显示尺寸
    const gridSize = puzzleState.gridSize;
    const puzzleContainerWidth = puzzleBoard.clientWidth;
    const puzzleContainerHeight = puzzleBoard.clientHeight;
    
    // 计算拼图网格尺寸
    const gridSizePx = Math.min(puzzleContainerWidth, puzzleContainerHeight) * 0.9;
    
    // 2. 使用 CSS Grid 布局创建拼图网格
    puzzleBoard.style.cssText = `
        position: relative;
        width: 95%;
        height: 95%;
        background: white;
        box-shadow: 0 0 20px rgba(0, 0, 0, 0.1);
        border-radius: 8px;
        overflow: hidden;
        display: grid;
        grid-template-columns: repeat(${gridSize}, 1fr);
        grid-template-rows: repeat(${gridSize}, 1fr);
        gap: 2px;
    `;
    
    // 清空拼图板
    puzzleBoard.innerHTML = '';
    
    // 3. 为每个拼图块创建 img 元素
    puzzleState.pieces.forEach(piece => {
        const pieceElement = document.createElement('img');
        pieceElement.className = 'puzzle-piece';
        pieceElement.id = piece.id;
        pieceElement.src = piece.imageData;
        pieceElement.draggable = true;
        pieceElement.style.cssText = `
            width: 100%;
            height: 100%;
            object-fit: cover;
            cursor: grab;
            transition: transform 0.2s ease;
            box-sizing: border-box;
            border: 1px solid rgba(0, 0, 0, 0.1);
        `;
        
        // 4. 设置拖拽事件监听器
        pieceElement.addEventListener('dragstart', handlePieceDragStart);
        pieceElement.addEventListener('dragover', handlePieceDragOver);
        pieceElement.addEventListener('drop', handlePieceDrop);
        pieceElement.addEventListener('dragend', handlePieceDragEnd);
        pieceElement.addEventListener('mouseenter', () => {
            pieceElement.style.transform = 'scale(1.05)';
        });
        pieceElement.addEventListener('mouseleave', () => {
            pieceElement.style.transform = 'scale(1)';
        });
        
        // 5. 将拼图块添加到网格中
        puzzleBoard.appendChild(pieceElement);
        
        // 保存DOM引用
        puzzleState.cache.pieceElements[piece.id] = pieceElement;
    });
    
    console.log('拼图显示完成');
}

// 2.4 打乱拼图 ( shufflePuzzle() )
// - 功能 : 重新打乱拼图块顺序
// - 实现 :
//   1. 使用 Fisher-Yates 洗牌算法打乱拼图块数组
//   2. 更新每个拼图块的当前位置
//   3. 重新调用 displayPuzzle() 显示打乱后的拼图
function shufflePuzzle() {
    console.log('开始打乱拼图');
    
    // 1. 使用 Fisher-Yates 洗牌算法打乱拼图块数组
    const pieces = puzzleState.pieces;
    for (let i = pieces.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pieces[i], pieces[j]] = [pieces[j], pieces[i]];
    }
    
    // 2. 更新每个拼图块的当前位置
    pieces.forEach((piece, index) => {
        piece.currentRow = Math.floor(index / puzzleState.gridSize);
        piece.currentCol = index % puzzleState.gridSize;
    });
    
    // 3. 重新调用 displayPuzzle() 显示打乱后的拼图
    // displayPuzzle(); // 会在 createPuzzle 中调用
    
    console.log('拼图打乱完成');
}

// 2.5 拼图模式切换
// - showPuzzleMode() : 第 1413-1440 行，隐藏原图，显示拼图
function showPuzzleMode() {
    console.log('切换到拼图模式');
    
    puzzleState.isPuzzleMode = true;
    
    // 隐藏原图（如果有）
    if (puzzleState.cache.originalImage) {
        puzzleState.cache.originalImage.style.display = 'none';
    }
    
    // 显示拼图
    let puzzleBoard = puzzleState.cache.puzzleBoard;
    if (!puzzleBoard) {
        puzzleBoard = document.getElementById('puzzleBoard');
        if (puzzleBoard) {
            puzzleState.cache.puzzleBoard = puzzleBoard;
        }
    }
    
    if (puzzleBoard) {
        puzzleBoard.style.display = 'grid';
    }
    
    console.log('拼图模式切换完成');
}

// - backToImage() : 第 1443-1470 行，返回原图模式
function backToImage() {
    console.log('返回原图模式');
    
    puzzleState.isPuzzleMode = false;
    
    // 显示原图（如果有）
    if (puzzleState.cache.originalImage) {
        puzzleState.cache.originalImage.style.display = 'block';
    }
    
    // 隐藏拼图
    let puzzleBoard = puzzleState.cache.puzzleBoard;
    if (!puzzleBoard) {
        puzzleBoard = document.getElementById('puzzleBoard');
        if (puzzleBoard) {
            puzzleState.cache.puzzleBoard = puzzleBoard;
        }
    }
    
    if (puzzleBoard) {
        puzzleBoard.style.display = 'none';
    }
    
    console.log('原图模式切换完成');
}

// 3. 拖拽交互功能

// - handlePieceDragStart() : 开始拖拽时记录索引
function handlePieceDragStart(e) {
    console.log('开始拖拽拼块:', e.target.id);
    
    puzzleState.isDragging = true;
    puzzleState.draggedPiece = e.target.id;
    
    e.dataTransfer.setData('text/plain', e.target.id);
    e.target.style.opacity = '0.5';
}

// - handlePieceDragOver() : 允许拖拽放置
function handlePieceDragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
}

// - handlePieceDrop() : 处理拼图块交换
function handlePieceDrop(e) {
    e.preventDefault();
    
    const draggedPieceId = e.dataTransfer.getData('text/plain');
    const targetPieceId = e.target.id;
    
    if (draggedPieceId === targetPieceId) return;
    
    console.log('交换拼块:', draggedPieceId, '和', targetPieceId);
    
    // 找到两个拼块在数组中的索引
    const draggedIndex = puzzleState.pieces.findIndex(piece => piece.id === draggedPieceId);
    const targetIndex = puzzleState.pieces.findIndex(piece => piece.id === targetPieceId);
    
    if (draggedIndex === -1 || targetIndex === -1) return;
    
    // 交换拼块在数组中的位置
    [puzzleState.pieces[draggedIndex], puzzleState.pieces[targetIndex]] = [puzzleState.pieces[targetIndex], puzzleState.pieces[draggedIndex]];
    
    // 更新当前位置
    puzzleState.pieces.forEach((piece, index) => {
        piece.currentRow = Math.floor(index / puzzleState.gridSize);
        piece.currentCol = index % puzzleState.gridSize;
    });
    
    // 更新显示
    displayPuzzle();
    
    // 检查是否完成拼图
    checkPuzzleComplete();
    
    // 增加移动次数
    puzzleState.movesCount++;
}

// - handlePieceDragEnd() : 拖拽结束时恢复透明度
function handlePieceDragEnd(e) {
    console.log('拖拽结束');
    
    puzzleState.isDragging = false;
    puzzleState.draggedPiece = null;
    
    e.target.style.opacity = '1';
}

// 检查拼图是否完成
function checkPuzzleComplete() {
    console.log('检查拼图是否完成');
    
    const isComplete = puzzleState.pieces.every(piece => {
        return piece.originalRow === piece.currentRow && piece.originalCol === piece.currentCol;
    });
    
    if (isComplete && !puzzleState.isSolved) {
        puzzleState.isSolved = true;
        const timeSpent = Math.floor((Date.now() - puzzleState.startTime) / 1000);
        
        // 给所有拼图块添加完成动画
        setTimeout(() => {
            // 给拼图板添加完成动画
            const puzzleBoard = document.querySelector('.puzzle-board');
            if (puzzleBoard) {
                puzzleBoard.classList.add('completed');
            }
            
            // 给所有拼图块添加完成动画
            Object.values(puzzleState.cache.pieceElements).forEach((el, index) => {
                // 添加完成类，触发CSS动画
                el.classList.add('completed');
                
                // 为每个拼图块添加延迟，形成波浪效果
                el.style.animationDelay = `${index * 0.05}s`;
                
                // 添加最终阴影效果
                el.style.boxShadow = '0 0 20px rgba(82, 196, 26, 0.8)';
            });
            
            // 1.5秒后添加最终状态效果
            setTimeout(() => {
                Object.values(puzzleState.cache.pieceElements).forEach(el => {
                    el.style.boxShadow = '0 0 30px rgba(82, 196, 26, 1)';
                    el.style.transform = 'scale(1.05)';
                });
                
                // 0.5秒后恢复正常大小
                setTimeout(() => {
                    Object.values(puzzleState.cache.pieceElements).forEach(el => {
                        el.style.transform = 'scale(1)';
                    });
                }, 500);
            }, 1500);
        }, 300);
    }
    
    return isComplete;
}

// 重置拼图
function resetPuzzleGame() {
    console.log('重置拼图');
    
    // 重置拼图状态
    puzzleState.pieces = JSON.parse(JSON.stringify(puzzleState.originalPieces));
    puzzleState.isSolved = false;
    puzzleState.movesCount = 0;
    puzzleState.startTime = Date.now();
    
    // 打乱拼图
    shufflePuzzle();
    
    // 重新显示拼图
    displayPuzzle();
    

}

// 关闭拼图面板函数（供HTML直接调用）
function closePuzzlePanel() {
    console.log('closePuzzlePanel called from HTML');
    
    // 获取拼图面板元素
    const puzzlePanel = document.getElementById('puzzlePanel');
    if (!puzzlePanel) return;
    
    // 彻底移除拼图面板
    puzzlePanel.remove();
    
    // 恢复左侧页面内容的原始样式
    const contentWrapper = document.querySelector('.container') || document.body;
    console.log('Content wrapper:', contentWrapper);
    contentWrapper.style.marginRight = '0';
    contentWrapper.style.transition = 'margin-right 0.3s ease';
    
    // 恢复图片列表和关卡展示容器的原始宽度
    const imageList = document.getElementById('image-list');
    const levelCardsContainer = document.getElementById('levelCardsContainer');
    
    if (imageList) {
        imageList.style.width = '';
    }
    
    if (levelCardsContainer) {
        levelCardsContainer.style.width = '';
    }
    
    // 重置拖拽状态
    puzzleState.isDragging = false;
    puzzleState.draggedPiece = null;
    
    // 重置拼图状态
    puzzleState.currentImage = null;
    puzzleState.pieces = [];
    puzzleState.grid = [];
    puzzleState.boardCache = null;
    puzzleState.cache.puzzleBoard = null;
    
    console.log('Puzzle panel closed and all styles reset');
}

// 打开拼图面板
function openPuzzlePanel(image) {
    console.log('openPuzzlePanel called with image:', image);
    
    // 保存当前图片信息，确保使用原始URL
    puzzleState.currentImage = {
        ...image,
        url: image.url // 确保使用原始URL，不使用缩略图
    };
    
    // 设置默认网格尺寸
    puzzleState.gridSize = 3;
    
    // 获取当前页面主体
    const body = document.body;
    
    // 创建或获取拼图面板
    let puzzlePanel = document.getElementById('puzzlePanel');
    if (!puzzlePanel) {
        console.log('Creating new puzzle panel');
        puzzlePanel = createPuzzlePanel();
        console.log('Puzzle panel created:', puzzlePanel);
    } else {
        console.log('Puzzle panel already exists:', puzzlePanel);
    }
    
    // 确保拼图面板显示
    puzzlePanel.style.display = 'block';
    
    // 调整拼图面板样式，确保它显示在右侧，宽度30%
    puzzlePanel.style.position = 'fixed';
    puzzlePanel.style.top = '60px'; // 适应导航栏高度
    puzzlePanel.style.right = '0';
    puzzlePanel.style.width = '29.5%';
    puzzlePanel.style.height = 'calc(100% - 60px)'; // 适应导航栏高度
    puzzlePanel.style.zIndex = '10000';
    puzzlePanel.style.visibility = 'visible';
    puzzlePanel.style.opacity = '1';
    
    // 调整main-container的margin-right，为拼图预览留出空间
    const mainContainer = document.querySelector('.main-container');
    if (mainContainer) {
        mainContainer.style.marginRight = '30%';
        mainContainer.style.transition = 'margin-right 0.3s cubic-bezier(0.4, 0, 0.2, 1)';
    }
    
    // 调整左侧面板（图片列表）宽度为30%
    const leftPanel = document.querySelector('.left-panel');
    if (leftPanel) {
        leftPanel.style.flex = '0 0 40%';
        leftPanel.style.transition = 'flex 0.3s cubic-bezier(0.4, 0, 0.2, 1)';
    }
    
    // 调整右侧面板（关卡展示）宽度为40%
    const rightPanel = document.querySelector('.right-panel');
    if (rightPanel) {
        rightPanel.style.flex = '0 0 60%'; // 70% - 因为main-container会被压缩30%
        rightPanel.style.transition = 'flex 0.3s cubic-bezier(0.4, 0, 0.2, 1)';
    }
    
    // 生成拼图游戏
    console.log('Calling generatePuzzle');
    generatePuzzle();
    
    // 更新UI显示
    console.log('Calling updatePuzzleUI');
    updatePuzzleUI(image);
    
    console.log('openPuzzlePanel completed');
}

// 创建拼图面板
function createPuzzlePanel() {
    // 添加CSS动画样式
    const styleElement = document.createElement('style');
    styleElement.textContent = `
        /* 拼图完成动画 - 闪烁效果 */
        @keyframes puzzleCompleteFlash {
            0%, 100% { box-shadow: 0 0 10px rgba(82, 196, 26, 0.5); transform: scale(1); }
            50% { box-shadow: 0 0 30px rgba(82, 196, 26, 1); transform: scale(1.02); }
        }
        
        /* 拼图完成动画 - 弹跳效果 */
        @keyframes puzzleCompleteBounce {
            0%, 100% { transform: translateY(0) scale(1); }
            25% { transform: translateY(-10px) scale(1.05); }
            50% { transform: translateY(0) scale(1); }
            75% { transform: translateY(-5px) scale(1.02); }
        }
        
        /* 拼图完成动画 - 旋转效果 */
        @keyframes puzzleCompleteRotate {
            0% { transform: rotate(0deg) scale(1); }
            50% { transform: rotate(5deg) scale(1.05); }
            100% { transform: rotate(0deg) scale(1); }
        }
        
        /* 拼图完成动画 - 最终状态 */
        .puzzle-piece.completed {
            animation: puzzleCompleteFlash 1s ease-in-out 3, puzzleCompleteBounce 1s ease-in-out 1 1.5s;
            box-shadow: 0 0 20px rgba(82, 196, 26, 0.8);
        }
        
        /* 拼图整体完成效果 */
        .puzzle-board.completed {
            animation: puzzleCompleteRotate 1.5s ease-in-out 1;
        }
    `;
    document.head.appendChild(styleElement);
    
    const panel = document.createElement('div');
    panel.id = 'puzzlePanel';
    panel.className = 'puzzle-panel';
    panel.style.cssText = `
        background: white;
        display: flex;
        flex-direction: column;
        z-index: 10000;
        padding: 16px 24px;
        box-sizing: border-box;
        color: #262626;
        box-shadow: -8px 0 32px rgba(0, 0, 0, 0.12);
        transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        height: 100%;
        overflow: auto;
        border-radius: 0;
    `;
    
    // 面板标题
    const header = document.createElement('div');
    header.className = 'puzzle-header';
    header.style.cssText = `
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 8px;
        padding-bottom: 12px;
        border-bottom: 1px solid #e8e8e8;
    `;
    
    const title = document.createElement('h2');
    title.textContent = '拼图预览';
    title.style.cssText = `
        margin: 0;
        font-size: 20px;
        font-weight: 600;
        color: #262626;
        display: flex;
        align-items: center;
        gap: 12px;
    `;
    
    const titleIcon = document.createElement('i');
    titleIcon.className = 'fas fa-puzzle-piece';
    titleIcon.style.cssText = `
        color: var(--primary-color);
    `;
    title.prepend(titleIcon);
    
    const closeBtn = document.createElement('button');
    closeBtn.innerHTML = '<i class="fas fa-times"></i>';
    closeBtn.className = 'btn btn-light btn-icon';
    closeBtn.id = 'puzzleCloseBtn';
    closeBtn.style.cssText = `
        width: 36px;
        height: 36px;
        padding: 0;
        border-radius: 8px;
        font-size: 16px;
        color: #666;
        background: #f0f0f0;
        border: none;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: all 0.2s ease;
    `;
    closeBtn.onclick = () => {
        console.log('Close button clicked');
        
        // 获取拼图面板元素
        const puzzlePanel = document.getElementById('puzzlePanel');
        if (!puzzlePanel) return;
        
        // 彻底移除拼图面板
        puzzlePanel.remove();
        
        // 恢复main-container的原始margin-right
        const mainContainer = document.querySelector('.main-container');
        if (mainContainer) {
            mainContainer.style.marginRight = '0';
            mainContainer.style.transition = 'margin-right 0.3s ease';
        }
        
        // 恢复左侧面板（图片列表）的原始宽度40%
        const leftPanel = document.querySelector('.left-panel');
        if (leftPanel) {
            leftPanel.style.flex = '0 0 40%';
            leftPanel.style.transition = 'flex 0.3s ease';
        }
        
        // 恢复右侧面板（关卡展示）的原始宽度60%
        const rightPanel = document.querySelector('.right-panel');
        if (rightPanel) {
            rightPanel.style.flex = '0 0 60%';
            rightPanel.style.transition = 'flex 0.3s ease';
        }
        
        // 恢复图片列表和关卡展示容器的原始宽度
        const imageList = document.getElementById('image-list');
        const levelCardsContainer = document.getElementById('levelCardsContainer');
        
        if (imageList) {
            imageList.style.width = '';
        }
        
        if (levelCardsContainer) {
            levelCardsContainer.style.width = '';
        }
        
        // 重置拖拽状态
        puzzleState.isDragging = false;
        puzzleState.draggedPiece = null;
        puzzleState.draggingGroup = null;
        
        // 重置拼图状态
        puzzleState.currentImage = null;
        puzzleState.pieces = [];
        puzzleState.grid = [];
        puzzleState.boardCache = null;
        
        console.log('Puzzle panel closed and all styles reset');
    };
    
    header.appendChild(title);
    header.appendChild(closeBtn);
    panel.appendChild(header);
    
    // 信息卡片容器
    const infoCardsContainer = document.createElement('div');
    infoCardsContainer.style.cssText = `
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
        margin-bottom: 12px;
    `;
    
    // 图片信息卡片
    const imageInfoCard = document.createElement('div');
    imageInfoCard.className = 'puzzle-image-info-card';
    imageInfoCard.style.cssText = `
        background: linear-gradient(135deg, var(--primary-color) 0%, #69b1ff 100%);
        color: white;
        padding: 14px;
        border-radius: 8px;
        box-shadow: 0 4px 16px rgba(82, 160, 243, 0.2);
    `;
    
    const imageInfoTitle = document.createElement('div');
    imageInfoTitle.textContent = '图片信息';
    imageInfoTitle.style.cssText = `
        font-weight: 600;
        margin-bottom: 10px;
        font-size: 14px;
    `;
    
    const imageInfoContent = document.createElement('div');
    imageInfoContent.style.cssText = `
        display: flex;
        flex-direction: column;
        gap: 6px;
        font-size: 12px;
    `;
    
    imageInfoContent.id = 'puzzleImageInfo';
    
    imageInfoCard.appendChild(imageInfoTitle);
    imageInfoCard.appendChild(imageInfoContent);
    infoCardsContainer.appendChild(imageInfoCard);
    
    // 标签信息卡片
    const tagInfoCard = document.createElement('div');
    tagInfoCard.className = 'puzzle-tag-info-card';
    tagInfoCard.style.cssText = `
        background: linear-gradient(135deg, #52c41a 0%, #73d13d 100%);
        color: white;
        padding: 14px;
        border-radius: 8px;
        box-shadow: 0 4px 16px rgba(82, 196, 26, 0.2);
    `;
    
    const tagInfoTitle = document.createElement('div');
    tagInfoTitle.textContent = '标签信息';
    tagInfoTitle.style.cssText = `
        font-weight: 600;
        margin-bottom: 10px;
        font-size: 14px;
    `;
    
    const tagList = document.createElement('div');
    tagList.id = 'puzzleTagList';
    tagList.style.cssText = `
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
        font-size: 12px;
    `;
    
    tagInfoCard.appendChild(tagInfoTitle);
    tagInfoCard.appendChild(tagList);
    infoCardsContainer.appendChild(tagInfoCard);
    panel.appendChild(infoCardsContainer);
    
    // 紧凑控制面板
    const controlSection = document.createElement('div');
    controlSection.style.cssText = `
        background: #fafafa;
        padding: 12px;
        border-radius: 8px;
        margin-bottom: 12px;
        border: 1px solid #f0f0f0;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 10px;
    `;
    
    // 拼图规格选择 - 缩小尺寸
    const gridSizeLabel = document.createElement('label');
    gridSizeLabel.textContent = '规格:';
    gridSizeLabel.style.cssText = `
        font-weight: 500;
        color: #595959;
        font-size: 12px;
        white-space: nowrap;
    `;
    controlSection.appendChild(gridSizeLabel);
    
    const gridSizeSelect = document.createElement('select');
    gridSizeSelect.id = 'gridSizeSelect';
    gridSizeSelect.className = 'form-select';
    gridSizeSelect.style.cssText = `
        flex: 1;
        min-width: 120px;
        max-width: 180px;
        padding: 6px 10px;
        border-radius: 6px;
        border: 1px solid #d9d9d9;
        font-size: 12px;
        transition: all 0.3s ease;
        background: white;
    `;
    
    gridSizeSelect.addEventListener('focus', function() {
        this.style.borderColor = 'var(--primary-color)';
        this.style.boxShadow = '0 0 0 2px rgba(82, 160, 243, 0.2)';
    });
    
    gridSizeSelect.addEventListener('blur', function() {
        this.style.borderColor = '#d9d9d9';
        this.style.boxShadow = 'none';
    });
    
    const gridSizes = ['3x3', '4x4', '5x5', '6x6', '7x7', '8x8'];
    gridSizes.forEach(size => {
        const option = document.createElement('option');
        option.value = size.split('x')[0];
        option.textContent = `${size} (${size.split('x')[0] * size.split('x')[0]}块)`;
        if (size === '3x3') {
            option.selected = true;
        }
        gridSizeSelect.appendChild(option);
    });
    
    gridSizeSelect.onchange = () => {
        puzzleState.gridSize = parseInt(gridSizeSelect.value);
        generatePuzzle();
    };
    controlSection.appendChild(gridSizeSelect);
    
    // 编辑标签按钮 - 紧凑样式
    const tagBtn = document.createElement('button');
    tagBtn.innerHTML = '<i class="fas fa-tags"></i> 编辑标签';
    tagBtn.className = 'btn btn-outline-primary';
    tagBtn.style.cssText = `
        flex: 1;
        min-width: 100px;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        padding: 6px 12px;
        border-radius: 6px;
        font-size: 12px;
        font-weight: 500;
        transition: all 0.3s ease;
        border: 1px solid var(--primary-color);
        color: var(--primary-color);
    `;
    
    tagBtn.addEventListener('mouseenter', function() {
        this.style.background = 'var(--primary-color)';
        this.style.color = 'white';
    });
    
    tagBtn.addEventListener('mouseleave', function() {
        this.style.background = 'transparent';
        this.style.color = 'var(--primary-color)';
    });
    
    tagBtn.onclick = openPuzzleTagModal;
    controlSection.appendChild(tagBtn);
    
    // 重置按钮 - 整合到控制面板
    const resetBtn = document.createElement('button');
    resetBtn.innerHTML = '<i class="fas fa-redo"></i> 重置';
    resetBtn.className = 'btn btn-outline-secondary';
    resetBtn.style.cssText = `
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        padding: 6px 12px;
        border-radius: 6px;
        font-size: 12px;
        font-weight: 500;
        transition: all 0.3s ease;
        border: 1px solid #d9d9d9;
        color: #595959;
        background: white;
    `;
    
    resetBtn.addEventListener('mouseenter', function() {
        this.style.borderColor = 'var(--primary-color)';
        this.style.color = 'var(--primary-color)';
        this.style.boxShadow = '0 2px 8px rgba(82, 160, 243, 0.2)';
    });
    
    resetBtn.onclick = resetPuzzleGame;
    controlSection.appendChild(resetBtn);
    
    panel.appendChild(controlSection);
    
    // 拼图区域
    const puzzleArea = document.createElement('div');
    puzzleArea.className = 'puzzle-area';
    puzzleArea.style.cssText = `
        flex: 1;
        display: flex;
        justify-content: center;
        align-items: center;
        background: #f5f5f5;
        border-radius: 12px;
        padding: 24px;
        border: 2px dashed #d9d9d9;
        border-radius: 12px;
        padding: 20px;
        margin-bottom: 24px;
        box-shadow: inset 0 2px 8px rgba(0, 0, 0, 0.1);
    `;
    
    // 拼图板
    const puzzleBoard = document.createElement('div');
    puzzleBoard.id = 'puzzleBoard';
    puzzleBoard.className = 'puzzle-board';
    puzzleBoard.style.cssText = `
        position: relative;
        width: 95%;
        max-width: 600px;
        height: 95%;
        max-height: 600px;
        background: white;
        box-shadow: 0 8px 25px rgba(0, 0, 0, 0.15);
        border-radius: 12px;
        overflow: hidden;
        cursor: grab;
        display: flex;
        justify-content: center;
        align-items: center;
    `;
    
    puzzleArea.appendChild(puzzleBoard);
    panel.appendChild(puzzleArea);
    

    
    // 添加到文档
    document.body.appendChild(panel);
    
    // 保存DOM引用
    puzzleState.cache.puzzleBoard = puzzleBoard;
    puzzleState.cache.gridSizeDropdown = gridSizeSelect;
    
    return panel;
}









// 鼠标按下事件
function handlePieceMouseDown(e) {
    const pieceEl = e.target;
    const pieceId = pieceEl.dataset.id;
    const piece = puzzleState.pieces.find(p => p.id === pieceId);
    
    if (!piece) return;
    
    puzzleState.isDragging = true;
    puzzleState.draggedPiece = piece;
    
    // 计算偏移量
    const rect = pieceEl.getBoundingClientRect();
    const boardRect = puzzleState.cache.puzzleBoard.getBoundingClientRect();
    
    puzzleState.dragOffset = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
    };
    
    // 添加拖拽样式类
    pieceEl.classList.add('dragging');
}

// 触摸开始事件
function handlePieceTouchStart(e) {
    e.preventDefault();
    const touch = e.touches[0];
    const pieceEl = e.target;
    const pieceId = pieceEl.dataset.id;
    const piece = puzzleState.pieces.find(p => p.id === pieceId);
    
    if (!piece) return;
    
    puzzleState.isDragging = true;
    puzzleState.draggedPiece = piece;
    
    // 计算偏移量
    const rect = pieceEl.getBoundingClientRect();
    const boardRect = puzzleState.cache.puzzleBoard.getBoundingClientRect();
    
    puzzleState.dragOffset = {
        x: touch.clientX - rect.left,
        y: touch.clientY - rect.top
    };
    
    // 添加拖拽样式类
    pieceEl.classList.add('dragging');
}

// 文档鼠标移动事件
function handleDocumentMouseMove(e) {
    if (!puzzleState.isDragging || !puzzleState.draggedPiece) return;
    
    const puzzleBoard = puzzleState.cache.puzzleBoard;
    const boardRect = puzzleBoard.getBoundingClientRect();
    const gridSize = puzzleState.gridSize;
    
    // 使用缓存的计算结果
    const boardWidth = puzzleState.boardCache.width;
    const boardHeight = puzzleState.boardCache.height;
    const pieceWidth = puzzleState.boardCache.pieceWidth;
    const pieceHeight = puzzleState.boardCache.pieceHeight;
    
    // 计算鼠标在拼图板内的相对位置
    const mouseX = e.clientX - boardRect.left;
    const mouseY = e.clientY - boardRect.top;
    
    // 计算拼块左上角相对于鼠标的位置（考虑缩放因子）
    const scale = 1.05;
    const scaledOffsetX = puzzleState.dragOffset.x / scale;
    const scaledOffsetY = puzzleState.dragOffset.y / scale;
    
    // 计算原始位置 - 鼠标位置减去缩放后的偏移量
    let rawX = mouseX - scaledOffsetX;
    let rawY = mouseY - scaledOffsetY;
    
    // 单个拼块拖拽，限制单个拼块不超出画框
    let transformX = Math.max(0, Math.min(rawX, boardWidth - pieceWidth));
    let transformY = Math.max(0, Math.min(rawY, boardHeight - pieceHeight));
    
    // 更新拼图块位置
    const pieceEl = puzzleState.cache.pieceElements[puzzleState.draggedPiece.id];
    if (pieceEl) {
        // 直接基于鼠标位置设置transform，确保精确跟随
        pieceEl.style.transform = `scale(1.05) translate(${transformX}px, ${transformY}px)`;
    }
    
    // 使用统一的位置变量计算格子坐标
    let x = rawX;
    let y = rawY;
    
    // 智能吸附到网格
    const snapThreshold = 10; // 吸附阈值，单位：像素
    const newCol = Math.round(x / pieceWidth);
    const newRow = Math.round(y / pieceHeight);
    
    // 计算吸附位置
    const snappedX = newCol * pieceWidth;
    const snappedY = newRow * pieceHeight;
    
    // 检查是否需要吸附
    const distanceToSnap = Math.sqrt(Math.pow(snappedX - x, 2) + Math.pow(snappedY - y, 2));
    const shouldSnap = distanceToSnap < snapThreshold;
    
    // 如果需要吸附，使用吸附位置
    if (shouldSnap) {
        x = snappedX;
        y = snappedY;
    }
    
    // 限制在合法范围内
    const finalCol = Math.max(0, Math.min(newCol, gridSize - 1));
    const finalRow = Math.max(0, Math.min(newRow, gridSize - 1));
    
    // 检查目标位置是否已有其他拼图块
    const targetPieceId = puzzleState.grid[finalRow][finalCol];
    const targetPiece = targetPieceId ? puzzleState.pieces.find(p => p.id === targetPieceId) : null;
    
    // 更新视觉反馈
    updateCollisionFeedback(targetPiece, puzzleState.cache.pieceElements[puzzleState.draggedPiece.id], finalCol, finalRow, pieceWidth, pieceHeight);
}

// 文档触摸移动事件
function handleDocumentTouchMove(e) {
    e.preventDefault();
    if (!puzzleState.isDragging || !puzzleState.draggedPiece) return;
    
    const touch = e.touches[0];
    const puzzleBoard = puzzleState.cache.puzzleBoard;
    const boardRect = puzzleBoard.getBoundingClientRect();
    const gridSize = puzzleState.gridSize;
    
    // 使用缓存的计算结果
    const boardWidth = puzzleState.boardCache.width;
    const boardHeight = puzzleState.boardCache.height;
    const pieceWidth = puzzleState.boardCache.pieceWidth;
    const pieceHeight = puzzleState.boardCache.pieceHeight;
    
    // 计算触摸点在拼图板内的相对位置
    const mouseX = touch.clientX - boardRect.left;
    const mouseY = touch.clientY - boardRect.top;
    
    // 计算拼块左上角相对于触摸点的位置（考虑缩放因子）
    const scale = 1.05;
    const scaledOffsetX = puzzleState.dragOffset.x / scale;
    const scaledOffsetY = puzzleState.dragOffset.y / scale;
    
    // 计算原始位置 - 触摸点位置减去缩放后的偏移量
    let rawX = mouseX - scaledOffsetX;
    let rawY = mouseY - scaledOffsetY;
    
    // 单个拼块拖拽，限制单个拼块不超出画框
    let transformX = Math.max(0, Math.min(rawX, boardWidth - pieceWidth));
    let transformY = Math.max(0, Math.min(rawY, boardHeight - pieceHeight));
    
    // 更新拼图块位置
    const pieceEl = puzzleState.cache.pieceElements[puzzleState.draggedPiece.id];
    if (pieceEl) {
        // 直接基于触摸点位置设置transform，确保精确跟随
        pieceEl.style.transform = `scale(1.05) translate(${transformX}px, ${transformY}px)`;
    }
    
    // 使用统一的位置变量计算格子坐标
    let x = rawX;
    let y = rawY;
    
    // 计算最近的格子
    const newCol = Math.round(x / pieceWidth);
    const newRow = Math.round(y / pieceHeight);
    
    // 限制在合法范围内
    const finalCol = Math.max(0, Math.min(newCol, gridSize - 1));
    const finalRow = Math.max(0, Math.min(newRow, gridSize - 1));
    
    // 检查目标位置是否已有其他拼图块
    const targetPieceId = puzzleState.grid[finalRow][finalCol];
    const targetPiece = targetPieceId ? puzzleState.pieces.find(p => p.id === targetPieceId) : null;
    
    // 更新视觉反馈
    updateCollisionFeedback(targetPiece, puzzleState.cache.pieceElements[puzzleState.draggedPiece.id], finalCol, finalRow, pieceWidth, pieceHeight);
}

// 文档鼠标释放事件
function handleDocumentMouseUp(e) {
    if (!puzzleState.isDragging || !puzzleState.draggedPiece) return;
    
    const piece = puzzleState.draggedPiece;
    const pieceEl = puzzleState.cache.pieceElements[piece.id];
    const puzzleBoard = puzzleState.cache.puzzleBoard;
    const boardRect = puzzleBoard.getBoundingClientRect();
    const gridSize = puzzleState.gridSize;
    
    // 使用缓存的计算结果
    const boardWidth = puzzleState.boardCache.width;
    const boardHeight = puzzleState.boardCache.height;
    const pieceWidth = puzzleState.boardCache.pieceWidth;
    const pieceHeight = puzzleState.boardCache.pieceHeight;
    
    // 计算放置位置 - 基于当前鼠标位置计算更准确
    let x, y;
    if (e) {
        // 鼠标事件
        x = e.clientX - boardRect.left - puzzleState.dragOffset.x;
        y = e.clientY - boardRect.top - puzzleState.dragOffset.y;
    } else {
        // 触摸事件
        // 对于触摸事件，我们需要使用其他方式获取位置，但这里简化处理
        // 直接使用拼块当前位置
        x = piece.currentCol * pieceWidth;
        y = piece.currentRow * pieceHeight;
    }
    
    // 限制在拼图板内
    x = Math.max(0, Math.min(x, boardWidth - pieceWidth));
    y = Math.max(0, Math.min(y, boardHeight - pieceHeight));
    
    // 计算最近的格子
    const newCol = Math.round(x / pieceWidth);
    const newRow = Math.round(y / pieceHeight);
    
    // 限制在合法范围内
    const finalCol = Math.max(0, Math.min(newCol, gridSize - 1));
    const finalRow = Math.max(0, Math.min(newRow, gridSize - 1));
    
    // 检查目标位置是否已有其他拼图块
    const targetPieceId = puzzleState.grid[finalRow][finalCol];
    let targetPiece = targetPieceId ? puzzleState.pieces.find(p => p.id === targetPieceId) : null;
    
    // 清空当前位置的网格
    puzzleState.grid[piece.currentRow][piece.currentCol] = null;
    
    if (targetPiece && targetPiece.id !== piece.id) {
        // 交换位置，防止重叠
        // 更新当前拼块位置
        const oldRow = piece.currentRow;
        const oldCol = piece.currentCol;
        
        // 清空目标位置的网格
        puzzleState.grid[finalRow][finalCol] = null;
        
        // 交换位置
        piece.currentRow = finalRow;
        piece.currentCol = finalCol;
        targetPiece.currentRow = oldRow;
        targetPiece.currentCol = oldCol;
        
        // 更新网格状态
        puzzleState.grid[piece.currentRow][piece.currentCol] = piece.id;
        puzzleState.grid[targetPiece.currentRow][targetPiece.currentCol] = targetPiece.id;
        
        // 更新目标拼图块位置
        const targetPieceEl = puzzleState.cache.pieceElements[targetPiece.id];
        if (targetPieceEl) {
            targetPieceEl.style.transform = `scale(1) translate(0, 0)`;
            targetPieceEl.style.left = `${targetPiece.currentCol * pieceWidth}px`;
            targetPieceEl.style.top = `${targetPiece.currentRow * pieceHeight}px`;
        }
    } else {
        // 直接放置
        piece.currentRow = finalRow;
        piece.currentCol = finalCol;
        
        // 更新网格状态
        puzzleState.grid[piece.currentRow][piece.currentCol] = piece.id;
    }
    
    // 更新拼图块位置
    pieceEl.style.transform = `scale(1) translate(0, 0)`;
    pieceEl.style.left = `${piece.currentCol * pieceWidth}px`;
    pieceEl.style.top = `${piece.currentRow * pieceHeight}px`;
    
    // 检查是否正确
    piece.isCorrect = piece.originalRow === piece.currentRow && piece.originalCol === piece.currentCol;
    
    // 恢复样式
    pieceEl.classList.remove('dragging');
    
    // 自动检测组合
    detectGroups();
    
    // 更新UI，高亮显示组合
    updateGroupUI();
    
    // 检查游戏是否完成
    checkPuzzleComplete();
    
    // 重置拖拽状态
    puzzleState.isDragging = false;
    puzzleState.draggedPiece = null;
    puzzleState.draggingGroup = null;
    puzzleState.dragOffset = { x: 0, y: 0 };
    
    // 更新移动次数
    puzzleState.movesCount++;
}

// 文档触摸释放事件
function handleDocumentTouchEnd() {
    handleDocumentMouseUp();
}

// 检查两个拼块在当前布局中是否相邻
function arePiecesAdjacent(piece1, piece2) {
    const rowDiff = Math.abs(piece1.currentRow - piece2.currentRow);
    const colDiff = Math.abs(piece1.currentCol - piece2.currentCol);
    return (rowDiff === 1 && colDiff === 0) || (rowDiff === 0 && colDiff === 1);
}

// 检查两个拼块在原始布局中是否相邻
function areOriginalNeighbors(piece1, piece2) {
    return piece1.correctNeighbors.includes(piece2.id) || piece2.correctNeighbors.includes(piece1.id);
}

// 更新碰撞反馈
function updateCollisionFeedback(targetPiece, pieceEl, finalCol, finalRow, pieceWidth, pieceHeight) {
    // 移除所有拼块的碰撞样式
    Object.values(puzzleState.cache.pieceElements).forEach(el => {
        el.classList.remove('collision');
    });
    
    if (targetPiece) {
        // 碰撞状态：显示红色边框和半透明效果
        pieceEl.classList.add('collision');
        
        // 如果目标块存在，也显示碰撞反馈
        const targetPieceEl = puzzleState.cache.pieceElements[targetPiece.id];
        if (targetPieceEl) {
            targetPieceEl.classList.add('collision');
        }
    }
}





// 打开拼图标签编辑弹窗
function openPuzzleTagModal() {
    if (puzzleState.currentImage) {
        puzzleState.currentEditingImage = puzzleState.currentImage;
    }
    
    // 检查标签弹窗是否存在
    const tagModal = document.getElementById('tag-modal');
    if (tagModal) {
        tagModal.style.display = 'flex';
        loadTagCategories();
    } else {
        showNotification('标签弹窗未找到', 'error');
    }
}

// 保存拼图标签
async function savePuzzleTags() {
    if (!puzzleState.currentEditingImage) {
        showNotification('未找到当前编辑的图片', 'warning');
        return;
    }
    
    // 获取已选标签
    const selectedTags = Object.values(currentState.selectedCategoryTags);
    
    // 更新当前图片的标签
    puzzleState.currentEditingImage.tags = selectedTags;
    
    // 更新UI显示
    const tagList = document.getElementById('puzzleTagList');
    if (tagList) {
        if (selectedTags.length === 0) {
            tagList.innerHTML = '<span style="background: #f0f0f0; color: #999; padding: 2px 8px; border-radius: 12px; font-size: 11px;">无标签</span>';
        } else {
            tagList.innerHTML = selectedTags.map(tag => 
                `<span style="background: #f2fafeff; color: #1890ff; padding: 2px 8px; border-radius: 12px; font-size: 11px;">${tag}</span>`
            ).join('');
        }
    }
    
    try {
        // 调用API保存标签到云端
        const response = await apiCall(`${API_BASE_URL}/update-image-tags/`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                filename: puzzleState.currentEditingImage.name,
                tags: selectedTags,
                category: currentState.currentCategory ? currentState.currentCategory.name : 'uncategorized'
            })
        });
        
        const data = await response.json();
        if (!data.success) {
            showNotification(`标签保存失败: ${data.message}`, 'error');
        }
    } catch (error) {
        console.error('保存标签到云端失败:', error);
        showNotification('保存标签到云端失败，标签仅保存在本地', 'warning');
    }
    
    // 重置当前编辑图片
    puzzleState.currentEditingImage = null;
}

// 更新UI显示
function updatePuzzleUI(image) {
    // 更新图片信息
    const imageInfoContent = document.getElementById('puzzleImageInfo');
    if (imageInfoContent) {
        imageInfoContent.innerHTML = `
            <div><strong>图片名称:</strong> ${image.name || '未知'}</div>
            <div><strong>图片大小:</strong> ${image.size || '未知'}</div>
        `;
    }
    
    // 更新标签信息
    const tagList = document.getElementById('puzzleTagList');
    if (tagList) {
        if (image.tags && Array.isArray(image.tags) && image.tags.length > 0) {
            // 显示图片所属的标签，只显示标签名
            tagList.innerHTML = image.tags.map(tag => 
                `<span style="background: rgba(255, 255, 255, 0.2); color: white; padding: 4px 12px; border-radius: 16px; font-size: 12px; margin-right: 8px; margin-bottom: 8px; display: inline-block;">${tag}</span>`
            ).join('');
        } else {
            tagList.innerHTML = '<span style="background: rgba(255, 255, 255, 0.2); color: white; padding: 4px 12px; border-radius: 16px; font-size: 12px;">无标签</span>';
        }
    }
}

// 添加CSS样式
function addPuzzleStyles() {
    if (!document.querySelector('#puzzle-styles')) {
        const style = document.createElement('style');
        style.id = 'puzzle-styles';
        style.textContent = `
            /* 拼图样式 */
            .puzzle-piece {
                cursor: grab;
                transition: transform 0.1s ease, box-shadow 0.1s ease;
                transform: translateZ(0); /* 硬件加速 */
            }
            
            .puzzle-piece.dragging {
                z-index: 100;
                cursor: grabbing;
                transform: scale(1.05);
                opacity: 0.8;
                transition: transform 0.1s ease, opacity 0.1s ease;
            }
            
            .puzzle-piece.collision {
                box-shadow: 0 0 0 2px rgba(255, 77, 79, 0.8), 0 0 10px rgba(255, 77, 79, 0.5);
                opacity: 0.8;
            }
            
            /* 拼图板样式 */
            .puzzle-board {
                background: rgba(255, 255, 255, 0.1);
                border-radius: 8px;
                overflow: hidden;
            }
            
            /* 拼图区域样式 */
            .puzzle-area {
                background: rgba(255, 255, 255, 0.05);
                border-radius: 8px;
            }
        `;
        document.head.appendChild(style);
    }
}

// 初始化拼图样式
addPuzzleStyles();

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

        
        await new Promise(resolve => setTimeout(resolve, 2000));
        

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
    
    document.getElementById('export-modal').style.display = 'flex';
}

// 关闭导出弹窗
function closeExportModal() {
    document.getElementById('export-modal').style.display = 'none';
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

        
        if (exportOption === 'all') {
            // 选项2：全部下载为一个 JSON 包
            const jsonData = { levels: currentState.jsonLevels };
            const jsonString = JSON.stringify(jsonData, null, 2);
            const blob = new Blob([jsonString], { type: 'application/json' });
            downloadFile(blob, `${fileName}_all.json`);
        } else {
            // 选项1：按固定数量拆分下载（如：关卡1～1001，1002～2001，2002～3001...）
            const levels = currentState.jsonLevels;
            const splitSize = 1001; // 每个包包含1001个关卡
            const levelNumbers = Object.keys(levels).map(Number).sort((a, b) => a - b);
            
            if (levelNumbers.length === 0) {
                showNotification('没有关卡数据可导出', 'warning');
                return;
            }
            
            let currentIndex = 0;
            let fileIndex = 1;
            
            while (currentIndex < levelNumbers.length) {
                const endIndex = Math.min(currentIndex + splitSize, levelNumbers.length);
                const batchLevels = {};
                
                for (let i = currentIndex; i < endIndex; i++) {
                    const levelNum = levelNumbers[i];
                    batchLevels[levelNum] = levels[levelNum];
                }
                
                const startLevel = levelNumbers[currentIndex];
                const endLevel = levelNumbers[endIndex - 1];
                const jsonData = { levels: batchLevels };
                const jsonString = JSON.stringify(jsonData, null, 2);
                const blob = new Blob([jsonString], { type: 'application/json' });
                downloadFile(blob, `${fileName}_levels_${startLevel}-${endLevel}.json`);
                
                currentIndex = endIndex;
                fileIndex++;
            }
        }
        

    } catch (error) {
        console.error('导出失败:', error);
        showNotification('导出失败', 'error');
    }
    
    closeExportModal();
}

// 辅助函数：下载文件
function downloadFile(blob, filename) {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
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
            top: 20px;
            left: 40%;
            transform: translateX(-50%);
            background: ${type === 'success' ? '#80ba63ff' : type === 'error' ? '#f9696cff' : type === 'warning' ? '#f7c560ff' : '#55a8f6ff'};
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
    
    // 5秒后自动移除（延长显示时间，便于用户阅读）
    setTimeout(() => {
        notification.style.animation = 'slideOut 0.3s ease-in forwards';
        setTimeout(() => {
            if (notification.parentNode) {
                notification.remove();
            }
        }, 300);
    }, 5000);
    
    // 添加CSS动画和拼图样式
    if (!document.querySelector('#notification-styles')) {
        const style = document.createElement('style');
        style.id = 'notification-styles';
        style.textContent = `
            /* 通知动画 */
            @keyframes slideIn {
                from { transform: translateX(100%); opacity: 0; }
                to { transform: translateX(0); opacity: 1; }
            }
            @keyframes slideOut {
                from { transform: translateX(0); opacity: 1; }
                to { transform: translateX(100%); opacity: 0; }
            }
            
            /* 拼图样式 */
            .puzzle-piece.dragging {
                z-index: 100;
                cursor: grabbing;
                transform: scale(1.05);
                opacity: 0.8;
                transition: transform 0.1s ease, opacity 0.1s ease;
            }
            
            .puzzle-piece.collision {
                box-shadow: 0 0 0 2px rgba(255, 77, 79, 0.8), 0 0 10px rgba(255, 77, 79, 0.5);
                opacity: 0.8;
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

// 保存草稿
async function saveDraft() {
    if (!currentState.selectedJson) {
        showNotification('请先选择JSON文件', 'warning');
        return;
    }
    
    if (Object.keys(currentState.jsonLevels).length === 0) {
        showNotification('JSON文件中没有关卡数据', 'warning');
        return;
    }
    
    try {
        const response = await apiCall(`${API_BASE_URL}/save-draft/`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                json_name: currentState.selectedJson.name,
                levels: currentState.jsonLevels,
                level_images: currentState.levelImages
            })
        });
        
        const data = await response.json();
        if (data.success) {

        } else {
            showNotification(`保存失败: ${data.message}`, 'error');
        }
    } catch (error) {
        console.error('保存草稿失败:', error);
        showNotification('保存草稿失败', 'error');
    }
}

// 提交审核
async function submitForReview() {
    if (!currentState.selectedJson) {
        showNotification('请先选择JSON文件', 'warning');
        return;
    }
    
    if (Object.keys(currentState.jsonLevels).length === 0) {
        showNotification('JSON文件中没有关卡数据', 'warning');
        return;
    }
    
    try {
        const response = await apiCall(`${API_BASE_URL}/submit-for-review/`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                json_name: currentState.selectedJson.name,
                levels: currentState.jsonLevels,
                level_images: currentState.levelImages
            })
        });
        
        const data = await response.json();
        if (data.success) {

        } else {
            showNotification(`提交失败: ${data.message}`, 'error');
        }
    } catch (error) {
        console.error('提交审核失败:', error);
        showNotification('提交审核失败', 'error');
    }
}

// 通知列表
if (typeof notifications === 'undefined') {
    var notifications = [];
}

// 切换通知显示
async function toggleNotification(event) {
    let notificationPanel = document.getElementById('notification-panel');
    
    // 找到通知按钮元素 - 处理event可能为undefined的情况
    let notificationBtn = null;
    if (event && event.target) {
        notificationBtn = event.target.closest('button');
    }
    // 如果通过event找不到，尝试通过类名查找
    if (!notificationBtn) {
        notificationBtn = document.querySelector('.btn-warning');
        // 如果还是找不到，尝试通过其他方式查找
        if (!notificationBtn) {
            // 查找包含fa-bell图标的按钮
            notificationBtn = document.querySelector('.fas.fa-bell').closest('button');
        }
    }
    
    if (!notificationPanel) {
        // 创建通知面板
        notificationPanel = createNotificationPanel();
        document.body.appendChild(notificationPanel);
    }
    
    // 切换显示状态
    if (notificationPanel.style.display === 'none' || !notificationPanel.style.display) {
        notificationPanel.style.display = 'block';
        
        // 计算通知按钮的位置
        if (notificationBtn) {
            const rect = notificationBtn.getBoundingClientRect();
            const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
            const scrollLeft = window.pageXOffset || document.documentElement.scrollLeft;
            
            // 设置通知面板的位置在按钮下方
            notificationPanel.style.top = `${rect.bottom + scrollTop + 8}px`;
            notificationPanel.style.left = `${rect.left + scrollLeft - 400}px`;
        }
        
        // 使用适合从下方弹出的动画
        notificationPanel.style.animation = 'slideDown 0.3s ease-out';
    } else {
        notificationPanel.style.animation = 'slideUp 0.3s ease-in forwards';
        setTimeout(() => {
            notificationPanel.style.display = 'none';
        }, 300);
    }
    
    // 根据用户角色加载通知内容
    const isSuperUser = window.isSuperUser || localStorage.getItem('isSuperUser') === 'true';
    const notificationList = document.getElementById('notification-list');
    
    // 显示加载状态
    notificationList.innerHTML = `
        <div class="text-center py-4">
            <div class="spinner-border text-primary" role="status"></div>
            <p class="mt-2">加载中...</p>
        </div>
    `;
    
    try {
        if (isSuperUser) {
            // 超级管理员：获取待审核提交
            await loadPendingSubmissions(notificationList);
        } else {
            // 普通管理员：获取个人提交记录
            await loadUserSubmissions(notificationList);
        }
        
        // 标记通知为已读
        markNotificationsAsRead();
    } catch (error) {
        notificationList.innerHTML = `
            <div class="text-center py-4 text-danger">
                <i class="fas fa-exclamation-circle mb-2"></i>
                <p class="mb-0">加载通知失败</p>
            </div>
        `;
        console.error('加载通知失败:', error);
    }
}

// 创建通知面板
function createNotificationPanel() {
    const panel = document.createElement('div');
    panel.id = 'notification-panel';
    panel.style.cssText = `
        position: fixed;
        background: white;
        border-radius: 12px;
        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.15);
        padding: 16px;
        width: 420px;
        max-height: 500px;
        overflow-y: auto;
        z-index: 1050;
        animation: fadeIn 0.3s ease-out;
        border: 1px solid #e8e8e8;
    `;
    panel.style.display = 'block';
    
    // 添加动画样式
    const style = document.createElement('style');
    style.textContent = `
        @keyframes slideIn {
            from {
                opacity: 0;
                transform: translateY(-10px) translateX(10px);
            }
            to {
                opacity: 1;
                transform: translateY(0) translateX(0);
            }
        }
        @keyframes fadeIn {
            from { opacity: 0; }
            to { opacity: 1; }
        }
        @keyframes fadeOut {
            from { opacity: 1; transform: translateY(0); }
            to { opacity: 0; transform: translateY(-10px); }
        }
        @keyframes slideDown {
            from {
                opacity: 0;
                transform: translateY(-10px);
            }
            to {
                opacity: 1;
                transform: translateY(0);
            }
        }
        @keyframes slideUp {
            from {
                opacity: 1;
                transform: translateY(0);
            }
            to {
                opacity: 0;
                transform: translateY(-10px);
            }
        }
        .notification-item {
            animation: fadeIn 0.3s ease-out;
        }
        .status-badge {
            font-weight: 600;
            font-size: 12px;
            padding: 4px 12px;
            border-radius: 12px;
            box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
        }
        .status-pending {
            background: linear-gradient(135deg, #ffd700 0%, #ffed4e 100%);
            color: #8a6d3b;
        }
        .status-approved {
            background: linear-gradient(135deg, #52c41a 0%, #95de64 100%);
            color: #237804;
        }
        .status-rejected {
            background: linear-gradient(135deg, #ff4d4f 0%, #ff7875 100%);
            color: #cf1322;
        }
        .notification-item {
            transition: all 0.2s ease;
            border: 1px solid #f0f0f0;
        }
        .notification-item:hover {
            transform: translateY(-1px);
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
        }
        .rejection-reason {
            border-left: 4px solid #ff4d4f;
            background: #fff2f0;
        }
        .notification-header {
            background: linear-gradient(135deg, #1890ff 0%, #40a9ff 100%);
            color: white;
            border-radius: 8px 8px 0 0;
            margin: -16px -16px 16px -16px;
            padding: 16px;
        }
        /* 优化筛选下拉框样式 */
        #filterDropdownBtn + .dropdown-menu {
            min-width: auto !important;
            width: max-content !important;
            white-space: nowrap !important;
            border-radius: 8px !important;
            box-shadow: 0 4px 16px rgba(0, 0, 0, 0.15) !important;
            padding: 8px 0 !important;
            left: 0 !important;
            right: auto !important;
        }
        #filterDropdownBtn + .dropdown-menu .dropdown-item {
            padding: 8px 16px !important;
            font-size: 14px !important;
            transition: all 0.2s ease !important;
            display: flex !important;
            align-items: center !important;
            gap: 8px !important;
        }
        #filterDropdownBtn + .dropdown-menu .dropdown-item:hover {
            background-color: #f0f8ff !important;
            color: #1463adff !important;
        }
        #filterDropdownBtn + .dropdown-menu .dropdown-divider {
            margin: 4px 0 !important;
        }
        /* 优化筛选按钮样式 */
        #filterDropdownBtn {
            background: white !important;
            border: 1px solid #d9d9d9 !important;
            border-radius: 6px !important;
            padding: 6px 12px !important;
            font-size: 14px !important;
            transition: all 0.2s ease !important;
            width: auto !important;
            min-width: 80px !important;
        }
        #filterDropdownBtn:hover {
            border-color: #1890ff !important;
            box-shadow: 0 2px 8px rgba(24, 144, 255, 0.15) !important;
        }
    `;
    document.head.appendChild(style);
    
    // 面板标题
    const header = document.createElement('div');
    header.className = 'notification-header';
    header.innerHTML = `
        <div class="d-flex justify-content-between align-items-center">
            <h6 class="mb-0" style="font-weight: 600; font-size: 16px;">通知中心</h6>
            <button class="btn btn-sm btn-light" onclick="clearNotifications()" style="background: rgba(255, 255, 255, 0.2); border: none; color: white; font-size: 12px; padding: 4px 12px;">清空</button>
        </div>
    `;
    panel.appendChild(header);
    
    // 通知列表
    const list = document.createElement('div');
    list.id = 'notification-list';
    list.className = 'notification-list';
    
    // 初始显示加载状态
    list.innerHTML = `
        <div class="text-center py-4">
            <div class="spinner-border text-primary" role="status"></div>
            <p class="mt-2 text-muted">加载中...</p>
        </div>
    `;
    
    panel.appendChild(list);
    
    return panel;
}

// 加载通知
function loadNotifications(container) {
    if (notifications.length === 0) {
        container.innerHTML = `
            <div class="text-center py-4 text-muted">
                <i class="fas fa-bell-slash mb-2"></i>
                <p class="mb-0">暂无通知</p>
            </div>
        `;
        return;
    }
    
    container.innerHTML = notifications.map(notification => `
        <div class="notification-item p-2 rounded-md hover:bg-gray-50 cursor-pointer mb-2 ${notification.read ? 'opacity-70' : 'bg-blue-50'}">
            <div class="d-flex justify-content-between align-items-start">
                <div>
                    <div class="fw-semibold">${notification.title}</div>
                    <div class="text-sm text-muted">${notification.message}</div>
                </div>
                <span class="text-xs text-muted">${notification.time}</span>
            </div>
        </div>
    `).join('');
}

// 加载待审核提交（超级管理员）
async function loadPendingSubmissions(container) {
    try {
        const response = await apiCall(`${API_BASE_URL}/tasks/pending-review/`);
        
        if (response.ok) {
            const data = await response.json();
            
            if (data.length === 0) {
                container.innerHTML = `
                    <div class="text-center py-4 text-muted">
                        <i class="fas fa-check-circle mb-2"></i>
                        <p class="mb-0">暂无待审核提交</p>
                    </div>
                `;
                return;
            }
            
            // 渲染待审核提交列表
            container.innerHTML = data.map(submission => {
                return `
                    <div class="notification-item p-4 rounded-lg mb-3 bg-white border border-gray-100 shadow-sm" onclick="goToReviewCenter()">
                        <div class="d-flex justify-content-between align-items-start mb-3">
                            <div style="flex: 1;">
                                <div class="fw-semibold text-lg" style="color: #262626;">${submission.json_name}</div>
                                <div class="text-sm text-muted mt-1">
                                    <i class="fas fa-user"></i> 提交者: ${submission.created_by}
                                </div>
                                <div class="text-sm text-muted mt-1">
                                    <i class="fas fa-clock"></i> 提交时间: ${new Date(submission.created_at).toLocaleString('zh-CN')}
                                </div>
                            </div>
                            <span class="status-badge status-pending">
                                <i class="fas fa-clock"></i> 待审核
                            </span>
                        </div>
                        <div class="d-flex gap-2 justify-content-end">
                            <button class="btn btn-sm btn-primary" onclick="event.stopPropagation(); goToReviewCenter()" style="background: linear-gradient(135deg, #1890ff 0%, #40a9ff 100%); border: none; font-size: 12px; padding: 6px 16px; border-radius: 16px;">
                                <i class="fas fa-arrow-right"></i> 去审核
                            </button>
                        </div>
                    </div>
                `;
            }).join('');
        } else {
            throw new Error('获取待审核提交失败');
        }
    } catch (error) {
        console.error('加载待审核提交失败:', error);
        container.innerHTML = `
            <div class="text-center py-4 text-danger">
                <i class="fas fa-exclamation-circle mb-2"></i>
                <p class="mb-0">加载待审核提交失败</p>
            </div>
        `;
    }
}

// 加载用户提交记录（普通管理员）
async function loadUserSubmissions(container) {
    try {
        const response = await apiCall(`${API_BASE_URL}/user-submissions/`);
        
        if (response.ok) {
            const data = await response.json();
            const submissions = data.submissions || [];
            
            if (submissions.length === 0) {
                container.innerHTML = `
                    <div class="text-center py-4 text-muted">
                        <i class="fas fa-file-alt mb-2"></i>
                        <p class="mb-0">暂无提交记录</p>
                    </div>
                `;
                return;
            }
            
            // 渲染用户提交记录列表
            container.innerHTML = submissions.map(submission => {
                // 状态样式映射
                const statusConfig = {
                    pending: { text: '待审核', class: 'status-pending', icon: 'fas fa-clock' },
                    rejected: { text: '已退回', class: 'status-rejected', icon: 'fas fa-times-circle' },
                    approved: { text: '已通过', class: 'status-approved', icon: 'fas fa-check-circle' }
                };
                
                const config = statusConfig[submission.status] || statusConfig.pending;
                
                return `
                    <div class="notification-item p-4 rounded-lg mb-3 bg-white border border-gray-100 shadow-sm">
                        <div class="d-flex justify-content-between align-items-start mb-3">
                            <div style="flex: 1;">
                                <div class="fw-semibold text-lg" style="color: #262626;">${submission.json_name}</div>
                                <div class="text-sm text-muted mt-1">
                                    <i class="fas fa-clock"></i> 提交时间: ${new Date(submission.created_at).toLocaleString('zh-CN')}
                                </div>
                            </div>
                            <span class="status-badge ${config.class}">
                                <i class="${config.icon}"></i> ${config.text}
                            </span>
                        </div>
                        ${submission.status === 'rejected' && submission.rejection_reason ? `
                            <div class="rejection-reason p-3 rounded mt-2">
                                <div class="text-sm text-danger fw-semibold mb-1">退回原因:</div>
                                <div class="text-sm text-danger">${submission.rejection_reason}</div>
                            </div>
                        ` : ''}
                    </div>
                `;
            }).join('');
        } else {
            throw new Error('获取提交记录失败');
        }
    } catch (error) {
        console.error('加载提交记录失败:', error);
        container.innerHTML = `
            <div class="text-center py-4 text-danger">
                <i class="fas fa-exclamation-circle mb-2"></i>
                <p class="mb-0">加载提交记录失败</p>
            </div>
        `;
    }
}

// 标记通知为已读
function markNotificationsAsRead() {
    notifications = notifications.map(notification => ({
        ...notification,
        read: true
    }));
    
    // 更新通知数量
    updateNotificationCount();
}

// 批准提交（超级管理员）
async function approveSubmission(taskId) {
    try {
        const response = await apiCall(`${API_BASE_URL}/tasks/${taskId}/approve/`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({})
        });
        
        if (response.ok) {

            // 重新加载通知列表
            const notificationList = document.getElementById('notification-list');
            if (notificationList) {
                await loadPendingSubmissions(notificationList);
            }
        } else {
            throw new Error('批准失败');
        }
    } catch (error) {
        console.error('批准提交失败:', error);
        showNotification('批准失败', 'error');
    }
}

// 拒绝提交（超级管理员）
function rejectSubmission(taskId) {
    // 显示拒绝原因输入框
    const reason = prompt('请输入拒绝原因:');
    if (!reason || reason.trim() === '') {
        showNotification('请输入拒绝原因', 'warning');
        return;
    }
    
    // 发送拒绝请求
    rejectSubmissionWithReason(taskId, reason.trim());
}

// 拒绝提交并添加原因（超级管理员）
async function rejectSubmissionWithReason(taskId, reason) {
    try {
        const response = await apiCall(`${API_BASE_URL}/tasks/${taskId}/reject/`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ reason: reason })
        });
        
        if (response.ok) {

            // 重新加载通知列表
            const notificationList = document.getElementById('notification-list');
            if (notificationList) {
                await loadPendingSubmissions(notificationList);
            }
        } else {
            throw new Error('拒绝失败');
        }
    } catch (error) {
        console.error('拒绝提交失败:', error);
        showNotification('拒绝失败', 'error');
    }
}

// 更新通知数量
async function updateNotificationCount() {
    const countEl = document.getElementById('notification-count');
    if (!countEl) return;
    
    const isSuperUser = window.isSuperUser || localStorage.getItem('isSuperUser') === 'true';
    let unreadCount = 0;
    
    try {
        if (isSuperUser) {
            // 超级管理员：获取待审核提交数量
            const response = await apiCall(`${API_BASE_URL}/tasks/pending-review/`);
            
            if (response && response.ok) {
                const data = await response.json();
                unreadCount = data.length;
            }
        } else {
            // 普通管理员：获取需要关注的提交数量（已更新状态的）
            const response = await apiCall(`${API_BASE_URL}/user-submissions/`);
            
            if (response && response.ok) {
                const data = await response.json();
                const submissions = data.submissions || [];
                // 统计已更新状态的提交数量（已退回或已通过）
                unreadCount = submissions.filter(submission => 
                    submission.status === 'rejected' || submission.status === 'approved'
                ).length;
            }
        }
    } catch (error) {
        console.error('更新通知数量失败:', error);
        return;
    }
    
    if (countEl) {
        if (unreadCount > 0) {
            countEl.textContent = unreadCount;
            countEl.style.display = 'inline-block';
        } else {
            countEl.style.display = 'none';
        }
    }
}

// 清空通知
function clearNotifications() {
    notifications = [];
    updateNotificationCount();
    
    const list = document.getElementById('notification-list');
    if (list) {
        loadNotifications(list);
    }
}

// 周期性检查新通知
function startNotificationCheck() {
    // 初始加载时检查一次
    updateNotificationCount();
    
    // 每5分钟检查一次新通知
    setInterval(() => {
        updateNotificationCount();
    }, 5 * 60 * 1000);
}

// 页面加载完成后启动通知检查
document.addEventListener('DOMContentLoaded', function() {
    // 启动周期性通知检查
   });