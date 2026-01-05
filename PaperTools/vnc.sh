#!/bin/bash

# --- 从配置文件读取配置 ---
CONFIG_FILE="config.yaml"

# 检查配置文件是否存在
if [ ! -f "$CONFIG_FILE" ]; then
    echo "Error: Configuration file $CONFIG_FILE not found!"
    exit 1
fi

# 使用Python读取YAML配置
read_config() {
    python3 -c "
import yaml
with open('$CONFIG_FILE', 'r') as f:
    config = yaml.safe_load(f)
    vnc_config = config.get('vnc', {})
    print(f\"{vnc_config.get('display', ':1')} {vnc_config.get('vnc_port', 5900)} {vnc_config.get('novnc_port', 7999)} {vnc_config.get('host', '0.0.0.0')}\")
"
}

# 读取配置
CONFIG_VALUES=$(read_config)
if [ $? -ne 0 ]; then
    echo "Error: Failed to read configuration from $CONFIG_FILE"
    exit 1
fi

# 解析配置值
XVFB_DISPLAY=$(echo $CONFIG_VALUES | cut -d' ' -f1)
VNC_PORT=$(echo $CONFIG_VALUES | cut -d' ' -f2)
NOVNC_PORT=$(echo $CONFIG_VALUES | cut -d' ' -f3)
VNC_HOST=$(echo $CONFIG_VALUES | cut -d' ' -f4)

echo "Configuration loaded from $CONFIG_FILE:"
echo "  Display: $XVFB_DISPLAY"
echo "  VNC Port: $VNC_PORT"
echo "  noVNC Port: $NOVNC_PORT"
echo "  Host: $VNC_HOST"

# --- 启动服务 ---

echo "Starting VNC and noVNC services..."

# 1. 启动虚拟显示器 Xvfb
#    -screen 0 1280x800x24: 创建一个 1280x800 分辨率，24位色深的屏幕
#    在后台运行 (&)
Xvfb ${XVFB_DISPLAY} -screen 0 1280x800x24 &
XVFB_PID=$!
echo "Xvfb started with PID: ${XVFB_PID} on display ${XVFB_DISPLAY}"

# 2. 启动 VNC 服务器，并连接到 Xvfb
#    -display ${XVFB_DISPLAY}: 指定要捕获的显示器
#    -forever: 即使客户端断开也保持运行
#    -usepw: 使用密码保护 (建议，会提示你设置密码)
#    -rfbport ${VNC_PORT}: 指定 VNC 端口
x11vnc -display ${XVFB_DISPLAY} -forever -rfbport ${VNC_PORT} &
VNC_PID=$!
echo "x11vnc started with PID: ${VNC_PID} on port ${VNC_PORT}"

# 3. 启动 noVNC 的 WebSocket 代理
#    --web /opt/noVNC/: 指定 noVNC 客户端文件所在目录
#    ${NOVNC_PORT}: 外部访问的 Web 端口
#    localhost:${VNC_PORT}: 代理的目标 VNC 服务地址和端口
/opt/noVNC/utils/novnc_proxy --vnc localhost:${VNC_PORT} --listen ${NOVNC_PORT} &
NOVNC_PID=$!
echo "noVNC proxy started with PID: ${NOVNC_PID} on port ${NOVNC_PORT}"
echo "--------------------------------------------------------"
echo "  Access the remote browser at: http://<你的服务器IP>:${NOVNC_PORT}/vnc.html"
echo "--------------------------------------------------------"

# (可选) 优雅地关闭所有进程的函数
cleanup() {
    echo "Shutting down services..."
    kill $NOVNC_PID
    kill $VNC_PID
    kill $XVFB_PID
}

# 捕获 Ctrl+C 信号，并执行 cleanup 函数
trap cleanup SIGINT
wait
