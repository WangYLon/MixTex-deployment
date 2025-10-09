// static/js/wrapper.js

/**
 * 包裹选中的文本
 * @param {string} prefix 前缀,如 '\frac{'
 * @param {string} suffix 后缀,如 '}'
 */
function wrapSelection(prefix, suffix) {

    const textarea = document.getElementById('latexText');
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = textarea.value;
    const selected = text.substring(start, end);

    let wrapped = prefix + selected + suffix;


    textarea.value = text.substring(0, start) + wrapped + text.substring(end);
    textarea.focus();
    
    // 光标定位到合适位置
    textarea.selectionStart = textarea.selectionEnd = start + prefix.length + selected.length;

    // 更新预览
    updatePreview();
}

// 工具函数:清理公式
function cleanFormula(formula) {
    return formula.split(' ').filter(Boolean).join(' ').trim();
}

// 1. $...$ 行内公式
function wrapInline(formula) {
    const cleaned = cleanFormula(formula);
    return `$\n ${cleaned} \n$`;
}

// 2. $$...$$ 单行块公式(带换行便于阅读)
function wrapDoubleDollar(formula) {
    const cleaned = cleanFormula(formula);
    return `$$\n${cleaned}\n$$`;
}

// 3. equation* 环境
function wrapEquation(formula, noNumber = true) {
    const env = noNumber ? 'equation*' : 'equation'; // ★ 加星号
    const cleaned = cleanFormula(formula);
    return `\\begin{${env}}\n${cleaned}\n\\end{${env}}`;
}

// 4. align 环境(自动补 \\\\,末尾去 \\)
function wrapAlign(formula, noNumber = true) {
    const env = noNumber ? 'align*' : 'align';   // ★ 这里决定有无星号
    const lines = formula
        .split('\n')
        .map(l => l.trim())
        .filter(l => l.length > 0);

    // ★ 空公式时塞一个空行,保证环境存在
    if (lines.length === 0) lines.push('');

    const formatted = lines.map((line, i) => {
        // 非最后一行:缺 \\ 就补
        if (i < lines.length - 1) {
            return line.endsWith('\\\\') ? line : line + '\\\\';
        }
        // 最后一行:去掉末尾的 \\(可能有多余空格)
        return line.replace(/\\\\\s*$/, '');
    });

    return `\\begin{${env}}\n${formatted.join('\n')}\n\\end{${env}}`;
}

function applyWrap(type) {
    const ta = document.getElementById('latexText');
    const text = ta.value;
    let start = ta.selectionStart;
    let end = ta.selectionEnd;
    let selected = text.substring(start, end);

    // 🟩 根据 type 调用对应的封装函数
    function getWrapped(content) {
        switch (type) {
            case 'inline':
                return wrapInline(content);
            case 'double':
                return wrapDoubleDollar(content);
            case 'equation':
                return wrapEquation(content, true); // true → 使用 *
            case 'align':
                return wrapAlign(content, true);   // true → 使用 *
            default:
                console.error(`Unknown wrap type: ${type}`);
                showToast(`未知的包裹类型: ${type}`, 'error');
                return content;
        }
    }

    let finalText, cursorPos;

    // ✅ 情况 1: 整个文本为空 → 插入“空包裹”
    if (!text) {
        const wrapped = getWrapped(''); // 传空字符串，让 wrapXxx 处理
        finalText = wrapped;
        cursorPos = wrapped.indexOf('\n') + 1 || wrapped.length - 1; // 跳过第一行（如 $$\n...\n$$）
    }
    // ✅ 情况 2: 有文本但未选中任何内容 → 包裹全文
    else if (start === end) {
        const wrapped = getWrapped(text);
        finalText = wrapped;
        cursorPos = wrapped.indexOf('\n') + 1 || 0; // 光标移到第一行内容开始处
    }
    // ✅ 情况 3: 有选中内容 → 只包裹选中部分
    else {
        const wrappedSelected = getWrapped(selected);
        finalText = text.substring(0, start) + wrappedSelected + text.substring(end);
        cursorPos = start + wrappedSelected.indexOf('\n') + 1 || start + wrappedSelected.length;
    }

    // 📝 更新文本
    ta.value = finalText;

    // 💡 设置光标位置
    ta.focus();
    ta.setSelectionRange(cursorPos, cursorPos);

    // 🚀 触发预览和提示
    updatePreview(true, cursorPos);
    showToast(`已应用 ${type} 格式`, 'info');
}