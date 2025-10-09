# ruff: noqa: F401
from contextlib import asynccontextmanager  # noqa: I001
import uuid
import sqlite3
from fastapi import Response
from datetime import datetime

from fastapi import FastAPI, Request, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from PIL import Image
import io
import sys
from mixtex_core import (
    load_model,
    pad_image,
    stream_inference,
    strip_latex_env_tag,
    strip_latex_tags,
)
from time import time
import logging

# 相关日志命名空间:
# 1. 'uvicorn.error':专门处理 Uvicorn 运行过程中的错误和警告信息,属于uvicorn日志器的子模块.
# 2. 'uvicorn':Uvicorn 服务器的核心日志器,负责输出服务器启动,配置加载,进程管理等基础运行信息.
# 3. 'uvicorn.access':记录所有 HTTP 请求的访问日志,类似 Nginx 的 access log,聚焦请求细节.
# 4. 'fastapi':FastAPI 框架自身的日志器,用于输出框架层面的业务相关日志.

fastapi_logger = logging.getLogger("fastapi")
fastapi_logger.setLevel(2)
fastapi_logger.propagate = False  # 防止fastapi日志器重复输出到控制台


console_hdlr = logging.StreamHandler(sys.stdout)
console_hdlr.setLevel(2)
console_hdlr.setFormatter(logging.Formatter(
        '%(asctime)s - "%(filename)s:%(lineno)d" - %(funcName)s - %(levelname)s - %(message)s',
        "%Y-%m-%d %H:%M:%S",
    ))
fastapi_logger.handlers = [console_hdlr]

# 全局加载模型
model = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    global model
    fastapi_logger.info("Loading onnx model...")
    try:
        end = time()
        model = load_model("onnx")
    except Exception as e:
        fastapi_logger.error(f"Failed to load onnx model: {e}")
        raise e
    fastapi_logger.info(f"Onnx model loaded, time cost:{time() - end:.2f} s")
    yield
    fastapi_logger.info("App shutdown exiting...")


app = FastAPI(title="MixTex-Deployment", lifespan=lifespan)

# 挂载静态文件(CSS, JS, 图片等),把本地"./static"目录挂载到/static下
# 访问url/static,即映射到my_project_dir/static下
app.mount("/static", StaticFiles(directory="./static"), name="static")


# 允许前端跨域请求(重要!)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # 生产环境应改为具体域名
    allow_methods=["POST"],
    allow_headers=["*"],
)


# 使用 Jinja2 模板
templates = Jinja2Templates(directory="templates")


@app.get("/", response_class=HTMLResponse)
async def home(request: Request):
    init_db()
    return templates.TemplateResponse("index.html", {"request": request})


@app.post("/predict")
async def predict_latex_from_img(image: UploadFile = File(...)):
    # !!!此处参数名称得与提交表单的键完全一致,大概在static/js/upload_or_paste.js的53行
    # formData.append('image', file, 'uploaded.png');
    fastapi_logger.info(f"Received image file: {image.filename}")
    # 这里不要看img是UploadFile类型
    # UploadFile是FastAPI对multipart/form-data请求中文件字段的封装,
    # 他不关心文件来源,只关系是不是从前端通过form-data发送了一个文件
    # 1. 读取图片
    image = await image.read()
    image = Image.open(io.BytesIO(image)).convert("RGB")
    fastapi_logger.info(f"Load Image Done, Image shape: {image.size}")

    # 2. 预处理
    img_paded = pad_image(image)
    fastapi_logger.info(f"Pad Image Done, Image shape: {img_paded.size}")

    # 3. 流式推理
    partial_result = [piece for piece in stream_inference(img_paded, model)]
    fastapi_logger.info(f"Inference Done, Partial Result: {partial_result}")

    # 4. 后处理
    # 4.1 去除每行两边的空字符
    lines = [line.strip() for line in "".join(partial_result).splitlines() if line.strip()]
    result_text = "\n".join(lines)  # 此时保留多行结构
    fastapi_logger.info(f"Strip Null character Done, Result Text: {result_text}")

    # 4.2 去\[ \]标签
    result_text = strip_latex_tags(result_text)
    fastapi_logger.info(f"Strip Latex Tags Done, Result Text: {result_text}")
    # 4.3 去环境标记
    result_text = strip_latex_env_tag(result_text)
    fastapi_logger.info(f"Strip Latex Env Tag Done, Result Text: {result_text}")

    return {"latex": result_text}


def init_db():
    conn = sqlite3.connect("visits.db")
    conn.execute("""CREATE TABLE IF NOT EXISTS visits
                    (id INTEGER PRIMARY KEY,
                        uid TEXT,
                        ip TEXT,
                        user_agent TEXT,
                        timestamp TEXT)""")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_ts ON visits(timestamp)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_uid ON visits(uid)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_ip ON visits(ip)")
    conn.close()


@app.get("/track")
def track_visit(request: Request, response: Response):
    uid = request.cookies.get("site_uid")
    if uid is None:
        uid = str(uuid.uuid4())
        response.set_cookie("site_uid", uid, max_age=300)  # 5 分钟

    conn = sqlite3.connect("visits.db")
    # 5 分钟内同一 UID 不再插
    exists = conn.execute(
        "SELECT 1 FROM visits WHERE uid=? AND timestamp>datetime('now','-5 minutes')", (uid,)
    ).fetchone()
    if not exists:
        conn.execute(
            "INSERT INTO visits (uid, ip, user_agent, timestamp) VALUES (?,?,?,?)",
            (uid, request.client.host, request.headers.get("User-Agent"), datetime.now()),
        )
        conn.commit()
    conn.close()
    return {"status": "logged"}


@app.get("/stats")
def get_stats():
    conn = sqlite3.connect("visits.db")
    pv = conn.execute("SELECT COUNT(*) FROM visits").fetchone()[0]
    uv = conn.execute(
        "SELECT COUNT(DISTINCT ip) FROM visits WHERE date(timestamp) = date('now')"
    ).fetchone()[0]  # noqa:E501
    online = conn.execute(
        "SELECT COUNT(DISTINCT ip) FROM visits WHERE timestamp > datetime('now', '-5 minutes')"
    ).fetchone()[0]  # noqa:E501
    conn.close()
    return {"pv": pv, "uv": uv, "online": online}

@app.get("/reload_model")
def reload_model():
    global model
    fastapi_logger.info("Reloading onnx model...")
    try:
        end = time()
        model = load_model("onnx")
    except Exception as e:
        fastapi_logger.error(f"Failed to load onnx model: {e}")
        raise e
    fastapi_logger.info(f"Onnx model loaded, time cost:{time() - end:.2f} s")
    return {"status": "success"}

# uvicorn app:app --host 0.0.0.0 --port 8000 --reload (--workers 2)
