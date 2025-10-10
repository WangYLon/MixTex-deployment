- # MixTex 部署版

  ## 简介
  **MixTex-deployment=上传/拖拽/粘贴公式图片+识别得到 LaTeX 源码+编辑实时预渲染+常用功能按钮+一键复制到剪贴板**

  本项目使用[MixTeX-Latex-OCR](https://github.com/RQLuo/MixTeX-Latex-OCR)作为后端识别模型,并使用[MathJax](https://www.mathjax.org/)作为前端渲染引擎.

  > 未对原作者的模型进行改进,仅仅在原模型的基础上套了层网页的壳,提供识别,编辑,渲染,复制一站式服务.
  > > **由于前端渲染LaTex使用的是MathJax,因此只支持数学公式**


  ![网页总览](assets/overview.png)

  ## 项目结构
  ```
  .
  ├── assets/                            # README所需资源
  │   ├── overview.png
  │   ├── ...
  ├── onnx/                              # 后端模型配置&权重目录
  │   ├── added_tokens.json
  │   ├── config.json
  │   ├── decoder_model_merged.onnx
  │   ├── encoder_model.onnx
  │   ├── generation_config.json
  │   ├── merges.txt
  │   ├── preprocessor_config.json
  │   ├── special_tokens_map.json
  │   ├── tokenizer_config.json
  │   ├── tokenizer.json
  │   └── vocab.json
  ├── static/                             # 前端静态资源目录
  │   ├── css/                            ## 前端CSS目录
  │   ├── fonts/                          ## 前端字体目录
  │   ├── img/                            ## 前端图片目录
  │   ├── js/                             ## 前端JavaScript目录
  │   ├── mathjax/                        ## MathJax库目录
  │   └── LICENSE.html                    ## 前端LICENSE文件
  ├── templates/                          # 前端模板目录
  │   ├── index.html                      ## 前端主页模板
  ├── app.py                              # 后端主程序文件
  ├── LICENSE                             # 项目LICENSE文件
  ├── mixtex_core.py                      # 后端核心文件
  ├── pyproject.toml                      # 项目配置文件
  ├── README.md                           # 项目README文件
  ```

  ## 环境要求

  ### 后端
  详见`pyproject.toml`
  - fastapi>=0.118.0,
  - jieba>=0.42.1,
  - jinja2>=3.1.6,
  - numpy==1.26.4,
  - onnxruntime>=1.23.0,
  - pillow==10.4.0,
  - python-multipart>=0.0.20,
  - regex==2024.7.24,
  - requests==2.32.3,
  - sympy==1.13.1,
  - tokenizers==0.19.1,
  - transformers==4.43.2,
  - urllib3==2.2.2,
  - uvicorn>=0.37.0,
  - sqllite3(用于统计访问量,在线人数等)
  ### 前端

  - CSS
  - HTML
  - JavaScript
  - MathJax

  ## 安装
  ### 源码
  #### 1. 克隆项目
  ```
  git clone <URL>
  cd <项目工作目录>
  ```
  #### 2. 安装依赖
  ```
  # uv
  uv sync
  # pip
  pip install -r pyproject.toml
  ```
  #### 3. 准备模型文件

  下载 https://github.com/RQLuo/MixTeX-Latex-OCR/releases/download/MixTex-B/MixTeX-B.zip

  将其中的`onnx`文件夹放至项目根目录即可

  #### 4. 启动服务

  使用`uvicorn`启动ASGI服务器;

  更多参数详见`uvicorn --help`
  ```
  uvicorn app:app --port 8000(可改) --host 0.0.0.0(可改) --workers 2
  ```
  > uvicorn参数`--reload`与`--workers`不能共存


  #### 5. 将服务注册到Linux系统服务(需sudo权限,此处以Ubuntu系统为例) **(可选)**


  将服务注册到系统服务后,可随系统自启,也可使用`systemctl`命令管理服务,如:
  ```
  sudo systemctl start mixtex
  sudo systemctl stop mixtex
  sudo systemctl restart mixtex
  ```

  1. `sudo vim /etc/systemd/system/<服务名称>.service`  新建服务配置文件
  2. 写入以下内容:
  ```
  [Unit]
  Description=Deployed version of the open source project MixTex
  After=network.target
  
  [Service]
  User=<用户名>
  WorkingDirectory=<项目根目录>
  ExecStart=<uvicorn可执行文件地址> app:app --host 0.0.0.0(可改) --port 8000(可改) --workers 2(可改)
  Restart=always
  RestartSec=5
  Environment="PYTHONUNBUFFERED=1"
  
  [Install]
  WantedBy=multi-user.target
  ```
  3.  `sudo systemctl daemon-reload`  重新加载systemctl配置
     
  4. `sudo systemctl start <服务名称>` 启动服务

  5. `sudo systemctl enalble <服务名称>`  设置自启(可选)
     
  6. `sudo systemctl status <服务名称>` 查看服务状态

  

  #### 6. 打开浏览器访问即可

  ```
  <IP>:8000
  ```

  ### Docker

  #### 1. 下载`mixtex_deployment`镜像

  https://github.com/WangYLon/MixTex-deployment/releases/download/v0.1.1/mixtex_deployment_image.tar

  #### 2. 加载镜像
  ```
  docker load -i mixtex_deployment_image.tar
  ```

  #### 3. 启动容器
  ```
  docker run -d --name <容器名称> -p <端口>:8000 -v "<onnx在宿主机的路径:/app/onnx/" mixtex_deployment
  ```

  > 未把模型权重文件放入镜像,需要挂载到宿主机的目录
  > > Dockerfile设置的容器暴露8000端口,此端口与宿主机无关;可以通过`-p <宿主机端口>:<容器端口>`来映射端口

  eg:`sudo docker run -d --name mixtex1 -p 8000:8000 -v "/home/xxx/source_code/mixtex-deployment/onnx/:/app/onnx/" mixtex_deployment`

  #### 4. 打开浏览器访问即可

  ```
  <IP>:<端口>
  ```

  ## 使用
  **需要注意的是: 编辑区的内容需被`$...$` 或者 `$$...$$`包裹,才会被MathJax渲染**

  `常用符号`与`环境&定界`按钮均可选中文本再点击,会自行包裹
  ![选中文本点击按钮](assets/select_text_and_click.gif)

  `环境&定界`按钮若无选中文本,默认对编辑区内容两端包裹

  ![无选中文本点击按钮](assets/no_select_and_click.gif)

  ## 演示
  ### 上传识别
  ![上传识别](assets/upload_recognize.gif)
  ### 粘贴识别
  ![粘贴识别](assets/paste_recognize.gif)
  ### 拖拽识别 & 改变布局大小
  ![拖拽识别](assets/drop_recognize_and_drop_change_layout_size.gif)
  ### 编辑
  ![编辑公式](assets/edit_equation.gif)
  ## API接口说明
  1. `/`:根网页
  2. `predict`:预测图片后端
  3. `track`:加载根网页时自动请求,并把uid,ip等信息写入sqllite数据库
  4. `stats`:返回sqllite数据库中uid,ip等信息,并统计访问量,独立访客,在线人数等,将其反映到网页底部
  5. `reload_model`:重新加载后端识别模型

  ## 致谢
  - [MathJax](https://www.mathjax.org/) - 用于 LaTeX 渲染
  - [MixTeX-Latex-OCR](https://github.com/RQLuo/MixTeX-Latex-OCR) - 后端识别模型
  - [MapleMono](https://github.com/subframe7536/maple-font) - 字体