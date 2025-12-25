// 登录页面JavaScript逻辑

document.addEventListener('DOMContentLoaded', function() {
    var loginForm = document.getElementById('login-form');
    var messageDiv = document.getElementById('message');
    var usernameInput = document.getElementById('username');
    var rememberCheckbox = document.getElementById('remember');

    // 页面加载时，检查是否有保存的用户名
    var savedUsername = localStorage.getItem('savedUsername');
    if (savedUsername) {
        usernameInput.value = savedUsername;
        rememberCheckbox.checked = true;
    }

    // 登录表单提交 - 添加null检查
    if (loginForm) {
        loginForm.addEventListener('submit', function(event) {
            event.preventDefault();
            
            // 清除之前的消息
            if (messageDiv) {
                messageDiv.textContent = '';
                messageDiv.className = '';
            }

            var username = document.getElementById('username') ? document.getElementById('username').value : '';
            var password = document.getElementById('password') ? document.getElementById('password').value : '';
            var rememberMe = rememberCheckbox ? rememberCheckbox.checked : false;

            // 调用登录API
            fetch('/api/auth/login/', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ email: username, password })
            })
            .then(function(response) {
                return response.json().then(function(data) {
                    return { response: response, data: data };
                });
            })
            .then(function(result) {
                var response = result.response;
                var data = result.data;
                
                if (response.ok) {
                    // 登录成功，保存用户信息和token到localStorage
                    if (data.access && data.refresh && data.user) {
                        localStorage.setItem('accessToken', data.access);
                        localStorage.setItem('refreshToken', data.refresh);
                        localStorage.setItem('username', data.user.username || data.user.email);
                        
                        // 确保is_superuser是布尔值
                        var isSuperUser = typeof data.user.is_superuser === 'boolean' ? data.user.is_superuser : false;
                        localStorage.setItem('userRole', isSuperUser ? 'super_admin' : 'tool_admin');
                        localStorage.setItem('isSuperUser', String(isSuperUser));
                    
                        // 清除之前选中的JSON文件，确保用户每次登录后需要重新选择
                        localStorage.removeItem('selectedJson');
                    
                        // 如果勾选了"记住我"，保存用户名
                        if (rememberMe) {
                            localStorage.setItem('savedUsername', username);
                        } else {
                            localStorage.removeItem('savedUsername');
                        }
                        
                        // 所有用户登录后都跳转到仪表盘页面
                        window.location.href = '/dashboard/';
                    } else {
                        // 响应格式不正确
                        if (messageDiv) {
                            messageDiv.textContent = '登录失败，服务器响应格式不正确';
                            messageDiv.className = 'error-message';
                        }
                    }
                } else {
                    // 登录失败，显示错误信息
                    if (messageDiv) {
                        var errorMessage = data.detail || data.error || '登录失败，请检查用户名和密码';
                        messageDiv.textContent = errorMessage;
                        messageDiv.className = 'error-message';
                    }
                }
            })
            .catch(function(error) {
                // 处理网络错误
                if (messageDiv) {
                    messageDiv.textContent = '登录失败，请检查网络连接';
                    messageDiv.className = 'error-message';
                }
                console.error('Login error:', error);
            });
        });
    }
});