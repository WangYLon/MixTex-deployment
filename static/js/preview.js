// static/js/preview.js

// 等待 DOM 和 MathJax 都加载完成
document.addEventListener('DOMContentLoaded', function() {
    // 封装一个安全的 waitMathJax 函数
    function waitMathJax() {
        return new Promise((resolve, reject) => {
            // 检查 MathJax 是否已加载且 promise 可用
            if (typeof MathJax !== 'undefined' && MathJax.startup && typeof MathJax.startup.promise !== 'undefined') {
                resolve(MathJax.startup.promise);
                return;
            }

            // 如果 MathJax 不存在,设置超时
            let timeout = setTimeout(() => {
                reject(new Error('MathJax 加载超时'));
            }, 10000); // 10 秒超时

            // 监听全局 MathJax 对象的变化(适用于延迟加载)
            const checkInterval = setInterval(() => {
                if (typeof MathJax !== 'undefined' && MathJax.startup && typeof MathJax.startup.promise !== 'undefined') {
                    clearTimeout(timeout);
                    clearInterval(checkInterval);
                    resolve(MathJax.startup.promise);
                }
            }, 100);
        });
    }

    // 使用
    waitMathJax()
        .then(() => {
            console.log('MathJax 已就绪,开始渲染');
            updatePreview();
        })
        .catch(err => {
            console.error('MathJax 初始化失败:', err);
            showToast('MathJax 初始化失败', 'error');
        });

});

// 防抖函数
function debounce(func, delay) {
    let timer;
    return function (...args) {
        clearTimeout(timer);
        timer = setTimeout(() => func.apply(this, args), delay);
    };
}

// 包装 updatePreview 函数
const debouncedUpdatePreview = debounce(updatePreview, 300);

// 更新预览函数
function updatePreview(moveCursor = false, pos = null) {
    const latex = document.getElementById('latexText').value.trim();
    const latex_preview = document.getElementById('latexPreview');

    if (latex) {
        latex_preview.style.color = "#000";
        // latex_preview.style.fontSize = '1.2rem';
        syncFontSize();
        latex_preview.innerHTML = latex;
    } else {
        latex_preview.style.fontSize = '5rem';
        latex_preview.style.color = "#9c9c9c4d"
        latex_preview.innerHTML = '$$ \\LaTeX $$';
    }


    if (typeof MathJax !== 'undefined' && MathJax.typesetPromise) {
        MathJax.typesetPromise([latex_preview]).then(() => {
            if (moveCursor && pos !== null) {
                const ta = document.getElementById('latexText');
                ta.setSelectionRange(pos, pos);
                ta.focus();
            }
        }).catch(console.warn);
    } else {
        if (moveCursor && pos !== null) {
            const ta = document.getElementById('latexText');
            ta.setSelectionRange(pos, pos);
            ta.focus();
        }
    }

    // 你把 innerHTML = latex 后,DOM 里只是普通文本;
    // 必须调用 MathJax.typesetPromise() 告诉它:
    // 「我更新完 DOM 了,请你把里面的 $...$ / $$...$$ 扫描一遍,换成 <mjx-container>...」;
    // 如果你删掉这行,MathJax 根本不会去扫描新内容,于是页面里永远只是纯文本,看起来就像「没渲染」.
}

// 清除图片预览
function clearPreview() {
    const previewImage = document.getElementById('previewImage');
    const imagePreview = document.getElementById('imagePreview');
    const uploadPrompt = document.querySelector('.uploadPrompt');
    const btnUpload = document.querySelector('.btnUpload');
    const clearInstructions = document.querySelector('.uploadArea p small');
    const latexText = document.getElementById('latexText');
    window.currentImageBlob = null; // 清空当前图片缓存
    // ✅ 释放 Object URL
    if (previewImage.src.startsWith('blob:')) {
        URL.revokeObjectURL(previewImage.src);
    }
    previewImage.src = '';
    imagePreview.style.display = 'none';
    uploadPrompt.style.display = 'block';
    btnUpload.style.display = 'inline-block';
    clearInstructions.style.display = 'block';
    latexText.value = ''; // 清空LaTeX文本框
    updatePreview();
}



// ===== 可拖拽水平分隔条:支持上下调整区域高度 =====
document.addEventListener('DOMContentLoaded', function () {
    const resizer = document.getElementById('horizontalResizer');
    const uploadArea = document.querySelector('.uploadArea'); // 注意是类名
    const previewPanel = document.querySelector('.previewPanel'); // 外层容器
    let isDragging = false;

    if (!resizer || !uploadArea || !previewPanel) {
        console.warn('分隔条元素未找到,请检查 class 或 id 是否正确');
        return;
    }

    // 鼠标按下开始拖拽
    resizer.addEventListener('mousedown', (e) => {
        isDragging = true;
        previewPanel.style.userSelect = 'none';
        resizer.classList.add('active');
        e.preventDefault(); // 防止拖拽时选中文本
    });

    // 鼠标移动
    document.addEventListener('mousemove', (e) => {
        if (!isDragging) return;

        const rect = previewPanel.getBoundingClientRect();
        const minHeight = 100;        // 上传区最小高度
        const minBottomHeight = 120;  // 预览区最小高度
        const maxHeight = rect.height - minBottomHeight;

        let newHeight = e.clientY - rect.top;

        // 限制范围
        if (newHeight < minHeight) newHeight = minHeight;
        if (newHeight > maxHeight) newHeight = maxHeight;

        uploadArea.style.height = `${newHeight}px`;
    });

    // 鼠标释放
    document.addEventListener('mouseup', () => {
        isDragging = false;
        previewPanel.style.userSelect = '';
        resizer.classList.remove('active');
    });
});

// ===== 可拖拽垂直分隔条:支持拖动调整左右面板宽度 =====
document.addEventListener('DOMContentLoaded', function () {
    const resizer = document.getElementById('verticalResizer');
    const previewPanel = document.querySelector('.previewPanel');
    const editPanel = document.querySelector('.editPanel');
    const container = document.querySelector('.appContainer');

    if (!resizer || !previewPanel || !editPanel || !container) {
        console.warn('左右分隔条元素未找到,请检查 DOM');
        return;
    }

    let isDragging = false;

    resizer.addEventListener('mousedown', (e) => {
        isDragging = true;
        container.style.userSelect = 'none';
        resizer.classList.add('active');
        e.preventDefault();
    });

    document.addEventListener('mousemove', (e) => {
        if (!isDragging) return;

        const containerRect = container.getBoundingClientRect();
        const minWidth = 200;        // 左侧面板最小宽度
        const minRightWidth = 280;   // 右侧面板最小宽度(含 padding)

        // 计算鼠标位置相对于容器的偏移
        let newLeftWidth = e.clientX - containerRect.left;

        // 限制范围
        if (newLeftWidth < minWidth) newLeftWidth = minWidth;
        if (newLeftWidth > containerRect.width - minRightWidth) {
            newLeftWidth = containerRect.width - minRightWidth;
        }

        // 设置左侧面板宽度
        previewPanel.style.width = `${newLeftWidth}px`;
        previewPanel.style.flex = 'none'; // 停止弹性伸缩
    });

    document.addEventListener('mouseup', () => {
        isDragging = false;
        container.style.userSelect = '';
        resizer.classList.remove('active');
    });
});

// 字号控制总函数
// 步进按钮
function stepFontSize(delta) {
    const input = document.getElementById('fzInput');
    let v = Number(input.value) + delta;
    v = Math.max(2, Math.min(50, v)); // 直接限幅
    input.value = v;
    applyFontSize(v);
}

// 真正应用字号
function applyFontSize(px) {
    document.getElementById('latexPreview').style.fontSize = px + 'px';
}

// 输入框:失焦或回车时收紧
function syncFontSize() {
    const input = document.getElementById('fzInput');
    let v = Number(input.value);
    if (isNaN(v)) v = 18;               // 非法值回退
    v = Math.max(2, Math.min(50, v));  // 收紧
    input.value = v;
    applyFontSize(v);
}