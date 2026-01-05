import os
import argparse
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager

from app.core.config import get_config
from app.core.logging import get_logger, set_global_log_level
from app.core.exceptions import PaperToolsException
from app.api.routes import router

logger = get_logger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """应用生命周期管理"""
    # 启动时执行
    config = get_config()
    set_global_log_level(config.log_level)
    logger.info("PaperTools application starting up...")
    logger.info(f"Output directory: {config.output_dir}")
    logger.info(f"Max concurrent tasks: {config.max_concurrent_tasks}")
    
    yield
    
    # 关闭时执行
    logger.info("PaperTools application shutting down...")


def create_app() -> FastAPI:
    """创建FastAPI应用"""
    app = FastAPI(
        title="PaperTools - Literature Research Assistant",
        description="A FastAPI-based microservice for literature research assistance",
        version="2.0.0",
        lifespan=lifespan
    )
    
    # 添加CORS中间件
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],  # 在生产环境中应该限制为特定域名
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    
    # 注册路由
    app.include_router(router)
    
    # 全局异常处理器
    @app.exception_handler(PaperToolsException)
    async def paper_tools_exception_handler(request, exc: PaperToolsException):
        logger.error(f"PaperTools exception: {exc.message}")
        return HTTPException(status_code=400, detail=exc.message)
    
    return app


# 创建应用实例
app = create_app()

# 设置环境变量（用于Selenium）
config = get_config()
os.environ['DISPLAY'] = config.vnc.display


if __name__ == "__main__":
    import uvicorn
    
    parser = argparse.ArgumentParser(description="Run the PaperTools FastAPI application.")
    parser.add_argument("--host", type=str, default="0.0.0.0", help="The host to bind to.")
    parser.add_argument("--port", type=int, default=8000, help="The port to bind to.")
    parser.add_argument("--reload", action="store_true", help="Enable auto-reload for development.")
    args = parser.parse_args()
    
    uvicorn.run(
        "app.main:app", 
        host=args.host, 
        port=args.port, 
        reload=args.reload
    )
