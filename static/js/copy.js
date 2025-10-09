async function copyToClipboard() {
    const text = document.getElementById('latexText').value.trim();
    if (!text) {
        showToast('没有内容需要复制', 'warning');
        return;
    }
    
    // 现代路径
    if (navigator.clipboard?.writeText) {
        try {
        await navigator.clipboard.writeText(text);
        showToast('已复制到剪贴板', 'info');
        return;
        } catch (e) {
        console.error(e);
        }
    }

    // 安全上下文不满足时的兜底（可选）
    const t = document.createElement('textarea');
    t.value = text;
    t.style.position = 'fixed'; t.style.opacity = 0;
    document.body.appendChild(t); t.select();
    try {
        document.execCommand('copy');
        showToast('已复制到剪贴板', 'info');
    } catch (err) {
        showToast('复制失败', 'error');
    } finally {
        document.body.removeChild(t);
    }
}

// 显示 Toast 提示
function showToast(message, level = 'info') {
    const toast = document.getElementById('toast');
    toast.textContent = message;

    // 移除旧色类
    toast.classList.remove('toast-info', 'toast-warning', 'toast-error');
    // 加新色类
    toast.classList.add(`toast-${level}`);

    toast.classList.add('show');

    setTimeout(() => {
        toast.classList.remove('show');
        // 动画结束后再清色类，避免下次闪现
        setTimeout(() => toast.classList.remove(`toast-${level}`), 300);
    }, 2000);
}