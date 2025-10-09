function reloadModel() {
            fetch('/reload_model', { method: 'GET' })
                .then(response => response.json())
                .then(data => {
                    if (data.status === "success") {
                        showToast("模型重新加载完成", 'info')
                    } else {
                        showToast("模型重新加载失败", 'error')
                        console.error("Failed to reload model.");
                    }
                }).catch(error => console.error('Error reloading model:', error))
        };