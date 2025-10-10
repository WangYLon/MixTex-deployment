FROM python:3.12-slim

WORKDIR /app

COPY ./pyproject.toml .
RUN pip install --no-cache-dir -i https://pypi.tuna.tsinghua.edu.cn/simple/ .


# COPY ./directory . 会将directory的内容平铺,丧失原有的目录结构
COPY ./app.py ./mixtex_core.py  ./
COPY ./templates ./templates
COPY ./static ./static
RUN mkdir -p /app/onnx

EXPOSE 8000
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000"]