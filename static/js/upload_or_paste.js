// 上传前压缩:比如限制最大宽高为 1200px
function compressImage(file, maxWidth = 1200, maxHeight = 1200) {
    return new Promise((resolve) => {
        const img = new Image();
        img.src = URL.createObjectURL(file);
        img.onload = () => {
            let { width, height } = img;

            // 如果图片太大,等比缩放
            if (width > maxWidth || height > maxHeight) {
                const ratio = Math.min(maxWidth / width, maxHeight / height);
                width *= ratio;
                height *= ratio;
            }

            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, width, height);

            canvas.toBlob(resolve, 'image/jpeg', 1); // 转为 JPEG,质量 100%
        };
    });
}

// 等待 DOM 加载完成
document.addEventListener('DOMContentLoaded', function() {
    const imageUpload = document.getElementById('imageUpload');
    const previewImage = document.getElementById('previewImage');
    const imagePreview = document.getElementById('imagePreview');
    const uploadPrompt = document.querySelector('.uploadPrompt');
    const btnUpload = document.querySelector('.btnUpload');
    const clearInstructions = document.querySelector('.uploadArea p small');
    const latexText = document.getElementById('latexText');
    
    window.currentImageBlob = null; // 保存当前上传(选择/拖拽/粘贴)的图片文件

    const API_URL = "/predict";

    // ========== 1. 处理文件上传 ==========
    imageUpload.addEventListener('change', async (e) =>{
        const file = e.target.files[0];
        if (!file) return;
        const compressedFile = await compressImage(file, 1000, 1000);

        if (file && file.type.startsWith('image/')) {
            handleImage(file);
            imageUpload.value = ''; // 清空上传框
        }
    });

    // ========== 2. 处理粘贴图片 (Ctrl+V) ==========
    document.addEventListener('paste', function(e) {
        const items = e.clipboardData?.items;
        if (!items) return;

        for (let item of items) {
            if (item.type.startsWith('image/')) {
                const blob = item.getAsFile();
                handleImage(blob);
                break; // 只处理第一张
            }
        }
    });

    // 支持拖拽上传
    const dropArea = document.querySelector('.uploadArea');
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
        dropArea.addEventListener(eventName, preventDefaults, false);
    });

    function preventDefaults(e) {
        e.preventDefault();
        e.stopPropagation();
    }
    dropArea.addEventListener('dragenter', () => dropArea.classList.add('dragover'));
    dropArea.addEventListener('dragleave', () => dropArea.classList.remove('dragover'));
    dropArea.addEventListener('drop',     () => dropArea.classList.remove('dragover'));


    dropArea.addEventListener('drop', handleDrop);

    function handleDrop(e) {
        let dt = e.dataTransfer;
        let files = dt.files;

        handleFiles(files);
    }

    function handleFiles(files) {
        ([...files]).forEach(handleImage);
    }

    // 统一处理图片:预览 + 发送到后端
    function handleImage(file) {
        // 1. 图片预览
        const reader = new FileReader();
        reader.onload = function(event) {
            previewImage.src = event.target.result;
            showImagePreview(); // 显示预览区并隐藏上传提示
        };
        reader.readAsDataURL(file);

        // 2. 发送到后端识别
        sendToBackend(file);
        // 3. 保存当前上传的图片文件
        currentImageBlob = file;
    }


    let isRecognizing = false; // 识别中标志位
    async function sendToBackend(file) {
        if (isRecognizing){
            showToast('识别中,请勿重复提交', 'warning');
            return;
        }
        isRecognizing = true;
        latexText.value = '🌀 识别中...';  // latexText是textarea元素,应该用value属性来设置值
        updatePreview();


        try {
            const formData = new FormData();
            formData.append('image', file, 'uploaded.png');
            const response = await fetch(API_URL, {
                method: 'POST',
                body: formData,
                headers:{}
            });
    
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: : ${await response.text()}`);
            }
    
            const data = await response.json();
            const latex = data.latex.trim();
            if (!latex) {
                showToast('未识别到LaTex公式', 'error');
                latexText.value = '❌ 识别失败';
                updatePreview();
                return;
            }
    
            // 显示 LaTeX 源码
            latexText.value = latex;
            updatePreview();

        } catch (error) {
            latexText.value = '❌ 识别失败'
        } finally {
            isRecognizing = false;
        }
    }

    // 显示图片预览并隐藏上传提示
    function showImagePreview() {
        imagePreview.style.display = 'block';
        uploadPrompt.style.display = 'none';
        btnUpload.style.display = 'none';
        clearInstructions.style.display = 'none';
    }

    // 重新识别功能:
    document.getElementById('btnReRecognize').addEventListener('click', function() {
        
        if (currentImageBlob) {
            handleImage(currentImageBlob);
        } else {
            showToast('没有可重新识别的图片', 'warning');
        }
    });    
});