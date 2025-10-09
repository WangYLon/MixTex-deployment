import re

import numpy as np
import onnxruntime as ort
from PIL import Image
from transformers import AutoImageProcessor, AutoTokenizer

# os.environ["LD_LIBRARY_PATH"] = (
#     "/usr/local/cuda-12.2/targets/x86_64-linux/lib" + ":" + os.environ.get("LD_LIBRARY_PATH", "")
# )


def create_session(model_path):
    # 设置优化选项
    sess_options = ort.SessionOptions()
    sess_options.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
    sess_options.intra_op_num_threads = 4  # 可选:限制线程数
    # sess_options.log_severity_level = 3  # 减少日志输出

    # 使用 CPU 或 GPU 执行器
    providers = [
        "CPUExecutionProvider",  # CPU 备用
    ]

    return ort.InferenceSession(model_path, sess_options, providers=providers)


def load_model(model_dir: str):
    """从model_dir加载模型

    Args:
        model_dir (str): 模型目录

    Returns:
        tuple: (tokenizer, feature_extractor, encoder_sess, decoder_sess)
    """
    tokenizer = AutoTokenizer.from_pretrained(model_dir)
    feature_extractor = AutoImageProcessor.from_pretrained(model_dir)
    encoder_sess = create_session(f"{model_dir}/encoder_model.onnx")
    decoder_sess = create_session(f"{model_dir}/decoder_model_merged.onnx")
    # 返回分词器,特征提取器,编码器,解码器 模型
    return tokenizer, feature_extractor, encoder_sess, decoder_sess


def pad_image(img: Image.Image, out_size: tuple[int, int] = (448, 448)) -> Image.Image:
    """
    将任意尺寸 PIL 图像等比缩放并居中粘贴到固定画布,不足区域用白色填充.

    Args:
        img (Image.Image): 输入图像(支持 RGB/RGBA).
        out_size (tuple[int, int], optional): 目标画布宽高.默认为 (448, 448).

    Returns:
        Image.Image: 已完成白边填充的 RGB 图像,尺寸严格等于 out_size.
    """
    out_width, out_height = out_size
    bg = Image.new("RGB", (out_width, out_height), (255, 255, 255))  # 新建out_size的白色画布
    input_width, input_height = img.size  # 宽高
    # 如果输入图像宽高小于输出画布宽高,则直接粘贴到画布中心
    if input_width < out_width and input_height < out_height:
        x = (out_width - input_width) // 2
        y = (out_height - input_height) // 2
        bg.paste(img, (x, y))
    # 如果输入图像宽高大于输出画布宽高,则等比缩放后粘贴到画布中心
    else:
        scale = min(out_width / input_width, out_height / input_height)
        nw, nh = int(input_width * scale), int(input_height * scale)
        img_resized = img.resize((nw, nh), Image.LANCZOS)
        x = (out_width - nw) // 2
        y = (out_height - nh) // 2
        bg.paste(img_resized, (x, y))
    return bg


def check_repetition(s: str, repeats: int = 12) -> bool:
    """
    检测字符串中是否存在连续重复子串至少指定次数.
    Args:
        s (str): 待检测的输入字符串.
        repeats (int, optional): 要求子串连续出现的最小次数.默认为 12.

    Returns:
        bool: 若存在连续出现至少 repeats 次的同一子串返回 True,否则返回 False.
    """
    for pattern_length in range(1, len(s) // repeats + 1):
        for start in range(len(s) - repeats * pattern_length + 1):
            pattern = s[start : start + pattern_length]
            if s[start : start + repeats * pattern_length] == pattern * repeats:
                return True
    return False


def strip_latex_tags(text: str) -> str:
    r"""
    去除 LaTeX 中的\[和\]标签,仅保留文本内容.
    修复:只移除精确匹配的\[和\],不影响其他带反斜杠的内容
    """
    # 使用正则精确匹配首尾的\[和\],避免误删其他反斜杠
    cleaned = re.sub(r"^\\\[", "", text.strip())  # 移除开头的\[
    cleaned = re.sub(r"\\\]$", "", cleaned)  # 移除结尾的\]

    cleaned = re.sub(r"^\\\(", "", cleaned)
    cleaned = re.sub(r"\\\)$", "", cleaned)
    return cleaned.strip()


def strip_latex_env_tag(latex_text):
    """去除LaTeX中的环境标记(如\begin{tabular}...\\end{tabular})"""
    # 正则模式:匹配任意\begin{环境名}...\end{环境名}结构
    pattern = r"\\begin\{(\w+)\}(?:\{.*?\})?([\s\S]*?)\\end\{\1\}"

    # 替换整个环境为内部内容,使用DOTALL确保匹配换行
    cleaned = re.sub(pattern, r"\2", latex_text, flags=re.DOTALL)

    # 清理空白并过滤空行
    formulas = [line.strip() for line in cleaned.strip().split("\n") if line.strip()]
    return "\n".join(formulas)


def wrap_inline_formula(pure_formula: str) -> str:
    """1. 用$xxx$包裹(行内公式):需去除换行符,避免格式错乱"""
    # 行内公式不能有换行,先删除\\和\n,合并为单行
    cleaned = pure_formula.replace(r"\\", " ").replace("\n", " ").strip()
    # 合并多余空格(避免删除换行后出现多个空格)
    cleaned = " ".join(cleaned.split())
    return f"${cleaned}$"


def wrap_double_dollar(pure_formula: str) -> str:
    """2. 用$$xxx$$包裹(单行块公式):保留单行,删除多余换行"""
    # 单行块公式建议单行显示,先清理换行
    cleaned = pure_formula.replace(r"\\", " ").replace("\n", " ").strip()
    cleaned = " ".join(cleaned.split())
    return f"$$\n{cleaned}\n$$"  # 加换行让代码更易读(渲染不影响)


def wrap_equation(pure_formula: str, no_number: bool = True) -> str:
    """3. 用equation环境包裹(LaTeX单行块公式):支持取消编号"""
    # no_number=True 时用equation*(无编号,符合你"暂不考虑编号"的需求)
    env_name = "equation*" if no_number else "equation"
    # 清理换行,确保单行
    cleaned = pure_formula.replace(r"\\", " ").replace("\n", " ").strip()
    cleaned = " ".join(cleaned.split())
    return f"\\begin{{{env_name}}}\n{cleaned}\n\\end{{{env_name}}}"


def wrap_align(pure_formula: str, no_number: bool = True) -> str:
    """4. 用align环境包裹(LaTeX多行对齐公式):保留换行和&"""
    # no_number=True 时用align*(无编号)
    env_name = "align*" if no_number else "align"
    # 确保每行结尾有\\(最后一行可省略,避免多余空行)
    lines = [line.strip() for line in pure_formula.split("\n") if line.strip()]
    if not lines:
        return ""
    # 处理每行结尾的\\:除最后一行外,无\\则补,有则保留
    formatted_lines = []
    for i, line in enumerate(lines):
        if i < len(lines) - 1:  # 非最后一行
            if not line.endswith(r"\\"):
                formatted_lines.append(line + r"\\")
            else:
                formatted_lines.append(line)
        else:  # 最后一行
            formatted_lines.append(line.rstrip(r"\\"))  # 去掉多余的\\
    # 包裹环境
    return f"\\begin{{{env_name}}}\n" + "\n".join(formatted_lines) + f"\n\\end{{{env_name}}}"


def stream_inference(
    image: Image.Image,
    model: tuple[AutoTokenizer, AutoImageProcessor, ort.InferenceSession, ort.InferenceSession],
    max_length: int = 512,
    num_layers: int = 6,
    hidden_size: int = 768,
    heads: int = 12,
    batch_size: int = 1,
):
    """
    视觉-语言模型流式解码生成文本.
    先以视觉编码器将图像转为隐藏状态,再以自回归方式运行解码器,逐 token 产出结果并即时返回;
    内置重复检测与 EOS 终止逻辑,可无缝接入前端实时展示.

    Args:
        image (PIL.Image.Image): 输入图像,将被预处理为 (1, 3, 448, 448).
        model (tuple): (tokenizer, feature_extractor, enc_session, dec_session) 四元组,均为已加载实例.
        max_length (int, optional): 最大生成长度(token 数).默认 512.
        num_layers (int, optional): 解码器层数,用于构造 past_key_values 形状.默认 6.
        hidden_size (int, optional): 隐藏维度.默认 768.
        heads (int, optional): 注意力头数.默认 12.
        batch_size (int, optional): 推理 batch 大小,固定为 1 即可.默认 1.

    Yields:
        str: 每个 step 生成的 token 文本,可实时打印或推向前端.

    Note:
        - 函数内部维护完整的 past_key_values 缓存,避免重复计算.
        - 当连续 21 次重复或遇到 EOS 时自动结束.
        - 输出不含特殊 token,可直接拼接待续文本.
    """  # noqa: E501
    # 解压模型组件
    tokenizer, feature_extractor, enc_session, dec_session = model
    head_size = hidden_size // heads  # 每个注意力头的维度

    # === 1. 图像编码 ===
    # 预处理图像并提取像素值,形状 (1, 3, 448, 448)
    inputs = feature_extractor(image, return_tensors="np").pixel_values
    # 使用 ONNX 编码器得到图像隐藏状态,形状 (1, 196, 768)
    enc_out = enc_session.run(None, {"pixel_values": inputs})[0]

    # === 2. 初始解码器输入 ===
    # 起始 token <s> 的 ID,形状 (1, 1)
    start_ids = tokenizer("<s>", return_tensors="np").input_ids.astype(np.int64)
    dec_in = {
        "input_ids": start_ids,  # 当前输入 token
        "encoder_hidden_states": enc_out,  # 图像特征
        "use_cache_branch": np.array([True], dtype=bool),  # 使用 KV 缓存分支
        # 为每层创建空的 KV 缓存,形状 (batch_size, heads, 0, head_size)
        **{
            f"past_key_values.{i}.{t}": np.zeros(
                (batch_size, heads, 0, head_size), dtype=np.float32
            )
            for i in range(num_layers)
            for t in ["key", "value"]
        },
    }

    generated = ""  # 累积已生成文本,用于重复检测

    # === 3. 自回归生成循环 ===
    for _ in range(max_length):
        # 运行解码器,返回 logits 及更新后的 KV 缓存
        outs = dec_session.run(None, dec_in)
        # 取最后一个位置的 logits 并贪心选择 ID,形状 (1,)
        next_id = np.argmax(outs[0][:, -1, :], axis=-1)
        # 将 ID 解码为字符串
        token_text = tokenizer.decode(next_id, skip_special_tokens=True)
        yield token_text  # 流式输出
        generated += token_text

        # 终止条件:重复 21 次或遇到 EOS
        if check_repetition(generated, 21) or next_id == tokenizer.eos_token_id:
            break

        # === 4. 更新解码器输入,复用 KV 缓存 ===
        dec_in.update(
            {
                "input_ids": next_id[:, None],  # 仅输入最新 token
                # 替换每层的 KV 缓存,形状 (batch_size, heads, seq_len, head_size)
                **{
                    f"past_key_values.{i}.{t}": outs[i * 2 + 1 + j]
                    for i in range(num_layers)
                    for j, t in enumerate(["key", "value"])
                },
            }
        )
