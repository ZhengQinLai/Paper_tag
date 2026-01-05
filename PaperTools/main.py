#!/usr/bin/env python3
"""
PaperTools - Literature Research Assistant
主入口文件
"""

import sys
import os
from pathlib import Path

# 将项目根目录添加到Python路径
project_root = Path(__file__).parent
sys.path.insert(0, str(project_root))

# 现在可以导入app模块
from app.main import app

if __name__ == "__main__":
    import uvicorn
    import argparse
    from app.core.config import get_config
    
    # 获取配置
    config = get_config()
    
    parser = argparse.ArgumentParser(description="Run the PaperTools FastAPI application.")
    parser.add_argument("--host", type=str, default=config.server.host, help="The host to bind to.")
    parser.add_argument("--port", type=int, default=config.server.port, help="The port to bind to.")
    parser.add_argument("--reload", action="store_true", help="Enable auto-reload for development.")
    args = parser.parse_args()
    
    uvicorn.run(
        "main:app", 
        host=args.host, 
        port=args.port, 
        reload=args.reload
    )
