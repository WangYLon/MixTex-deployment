document.addEventListener("DOMContentLoaded", function() {
        fetch('/track', { method: 'GET' })
            .then(response => response.json())
            .then(data => {
                if (data.status !== "logged") {
                    console.error("Failed to log visit.");
                    showToast("Failed to log visit", "error")
                }
            })
            .catch(error => console.error('Error logging visit:', error));
});
function updateStats() {
            fetch('/stats')
                .then(r => r.json())
                .then(data => {
                    document.getElementById('stats').innerHTML = 
                        `访问量: ${data.pv} | 独立访客: ${data.uv} | 在线: ${data.online}`;
                })
                .catch(error => console.error('Error fetching stats:', error));
        }
// 页面加载时立即调用一次
updateStats();
// 每60秒更新一次统计信息
setInterval(updateStats, 60000);
