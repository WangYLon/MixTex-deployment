// 定义配对符号
const pairs = {
    '(': ')',
    '[': ']',
    '{': '}',
    '"': '"',
    "'": "'",
    '`': '`'
};

// 等待 DOM 加载完成
document.addEventListener('DOMContentLoaded', function() {
    const latexText = document.getElementById('latexText');
    if (!latexText) return;

    latexText.addEventListener('keydown', function(e) {
        const char = e.key;
        const start = this.selectionStart;
        const end = this.selectionEnd;
        const value = this.value;

        // 只处理单字符
        if (char.length !== 1) return;

        // 检查是否是左括号
        if (pairs[char]) {
            e.preventDefault(); // 阻止默认输入

            const before = value.substring(0, start);
            const selected = value.substring(start, end);
            const after = value.substring(end);

            let inserted;
            let newCaretPos;

            if (start === end) {
                // 情况1:无选中 → 自动补全 ()
                inserted = char + pairs[char];
                this.value = before + inserted + after;
                newCaretPos = start + 1; // 光标在中间
            } else {
                // 情况2:有选中 → 用括号包裹选中文字
                inserted = char + selected + pairs[char];
                this.value = before + inserted + after;
                newCaretPos = end + 2; // 光标移到右括号后
            }

            // 设置光标位置
            this.setSelectionRange(newCaretPos, newCaretPos);

            // 触发 input 事件(用于更新预览等)
            this.dispatchEvent(new Event('input', { bubbles: true }));
        }
    });
});