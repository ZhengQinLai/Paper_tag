import logging
import sys
from pathlib import Path
from typing import Optional
from logging.handlers import RotatingFileHandler


class LoggerManager:
    """日志管理器"""
    
    _instance: Optional['LoggerManager'] = None
    _loggers: dict = {}
    
    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
            cls._instance._initialized = False
        return cls._instance

    def __init__(self):
        if self._initialized:
            return
        self._initialized = True
        self.log_dir = Path("logs")
        self.log_dir.mkdir(parents=True, exist_ok=True)
        self.default_log_level = logging.INFO
        self._setup_root_logger()

    def _setup_root_logger(self):
        """设置根日志器"""
        root_logger = logging.getLogger()
        root_logger.setLevel(self.default_log_level)

        # 控制台处理器
        console_handler = logging.StreamHandler(sys.stdout)
        console_handler.setFormatter(self._get_formatter(console=True))
        root_logger.addHandler(console_handler)

        # 文件处理器
        file_handler = RotatingFileHandler(
            self.log_dir / "app.log",
            maxBytes=10 * 1024 * 1024,  # 10 MB
            backupCount=5,
            encoding="utf-8"
        )
        file_handler.setFormatter(self._get_formatter())
        root_logger.addHandler(file_handler)

    def _get_formatter(self, console: bool = False):
        """获取日志格式器"""
        if console:
            return logging.Formatter(
                "%(levelname)s:     %(message)s"
            )
        else:
            return logging.Formatter(
                "%(asctime)s - %(name)s - %(levelname)s - %(message)s"
            )

    def get_logger(self, name: str) -> logging.Logger:
        """获取指定名称的日志器"""
        if name not in self._loggers:
            logger = logging.getLogger(name)
            logger.setLevel(self.default_log_level)
            # 防止重复添加处理器
            if not logger.handlers:
                # 继承root logger的处理器
                pass 
            self._loggers[name] = logger
        return self._loggers[name]

    def set_log_level(self, level: str):
        """设置所有日志器的日志级别"""
        numeric_level = getattr(logging, level.upper(), None)
        if not isinstance(numeric_level, int):
            raise ValueError(f"Invalid log level: {level}")
        
        self.default_log_level = numeric_level
        logging.getLogger().setLevel(numeric_level) # 设置root logger
        for logger in self._loggers.values():
            logger.setLevel(numeric_level)


# 全局日志管理器实例
logger_manager = LoggerManager()

def get_logger(name: str = __name__) -> logging.Logger:
    """获取日志器"""
    return logger_manager.get_logger(name)

def set_global_log_level(level: str):
    """设置全局日志级别"""
    logger_manager.set_log_level(level)
