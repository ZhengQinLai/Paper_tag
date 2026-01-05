import os
import yaml
from typing import Optional
from pathlib import Path
try:
    from pydantic_settings import BaseSettings
    from pydantic import field_validator
except ImportError:
    from pydantic import BaseSettings, validator as field_validator


class VNCConfig(BaseSettings):
    """VNC配置"""
    display: str = ":1"
    vnc_port: int = 5900
    novnc_port: int = 7999
    host: str = "0.0.0.0"


class ServerConfig(BaseSettings):
    """服务器配置"""
    host: str = "0.0.0.0"
    port: int = 8000


class ScraperConfig(BaseSettings):
    """爬虫配置"""
    chromedriver_path: str = "/home/laizhq/project/PaperFinder/chromedriver"
    max_citation_pages: int = 100
    headless: bool = False
    proxy_servers: list = [10031, 10032, 10033, 10034, 10035, 10036, 10037, 10038, 10039, 10040]
    scholar_proxy_index: int = 0
    download_threads: int = 5
    max_retry_attempts: int = 3
    download_timeout: int = 30
    page_load_timeout: int = 10
    download_strategy: str = "thread_safe"  # 下载策略: "cdp", "simple", "thread_safe"

    @field_validator('chromedriver_path')
    @classmethod
    def validate_chromedriver_path(cls, v):
        if not os.path.exists(v):
            raise ValueError(f"ChromeDriver not found at: {v}")
        return v

    @field_validator('proxy_servers')
    @classmethod
    def validate_proxy_servers(cls, v):
        if not v or len(v) == 0:
            raise ValueError("At least one proxy server must be configured")
        return v

    @field_validator('scholar_proxy_index')
    @classmethod
    def validate_scholar_proxy_index(cls, v, info):
        # 注意：在Pydantic v2中，需要通过info.data获取其他字段的值
        proxy_servers = info.data.get('proxy_servers', [])
        if proxy_servers and v >= len(proxy_servers):
            raise ValueError(f"scholar_proxy_index ({v}) must be less than the number of proxy servers ({len(proxy_servers)})")
        return v

    @field_validator('download_strategy')
    @classmethod
    def validate_download_strategy(cls, v):
        valid_strategies = ["cdp", "simple", "thread_safe"]
        if v not in valid_strategies:
            raise ValueError(f"download_strategy must be one of {valid_strategies}, got: {v}")
        return v


class OpenAICompatibleConfig(BaseSettings):
    """OpenAI兼容API配置"""
    base_url: str = "https://generativelanguage.googleapis.com/v1beta/openai"


class GeminiNativeConfig(BaseSettings):
    """Gemini原生API配置"""
    base_url: str = "https://generativelanguage.googleapis.com/v1beta"


class PDFUploadConfig(BaseSettings):
    """PDF上传配置"""
    method: str = "base64"  # "base64" 或 "resumable"
    resumable_threshold: int = 20971520  # 20MB


class PDFProcessingConfig(BaseSettings):
    """PDF处理配置"""
    method: str = "extract_text"  # "extract_text" 或 "upload_file"
    upload: PDFUploadConfig = PDFUploadConfig()


class LLMConfig(BaseSettings):
    """LLM配置"""
    api_key: str
    model: str = "gemini-2.5-pro"
    api_type: str = "gemini_native"  # "openai_compatible" 或 "gemini_native"
    openai_compatible: OpenAICompatibleConfig = OpenAICompatibleConfig()
    gemini_native: GeminiNativeConfig = GeminiNativeConfig()
    pdf_processing: PDFProcessingConfig = PDFProcessingConfig()
    batch_size: int = 20
    max_tokens: int = 4000
    temperature: float = 0.1
    max_retry_attempts: int = 3  # 每个错误的最大重试次数

    @field_validator('api_key')
    @classmethod
    def validate_api_key(cls, v):
        if not v:
            raise ValueError("API key cannot be empty")
        # 暂时允许示例API key，在生产环境中应该更严格
        return v

    @field_validator('api_type')
    @classmethod
    def validate_api_type(cls, v):
        valid_types = ["openai_compatible", "gemini_native"]
        if v not in valid_types:
            raise ValueError(f"api_type must be one of {valid_types}, got: {v}")
        return v

    @field_validator('pdf_processing')
    @classmethod
    def validate_pdf_processing_method(cls, v):
        if hasattr(v, 'method'):
            valid_methods = ["extract_text", "upload_file"]
            if v.method not in valid_methods:
                raise ValueError(f"pdf_processing.method must be one of {valid_methods}, got: {v.method}")
        return v


class AppConfig(BaseSettings):
    """应用配置"""
    output_dir: str = "output"
    log_level: str = "INFO"
    max_concurrent_tasks: int = 5
    task_timeout: int = 3600  # 1小时
    
    # 子配置
    vnc: VNCConfig
    server: ServerConfig
    scraper: ScraperConfig
    tag_generation_llm: LLMConfig  # 工具二：标签生成服务的LLM配置
    batch_tagging_llm: LLMConfig   # 工具三：批量标注服务的LLM配置

    class Config:
        env_file = ".env"
        env_nested_delimiter = "__"

    @classmethod
    def load_from_yaml(cls, config_path: str = "config.yaml") -> "AppConfig":
        """从YAML文件加载配置"""
        if not os.path.exists(config_path):
            raise FileNotFoundError(f"Config file not found: {config_path}")
        
        with open(config_path, 'r', encoding='utf-8') as f:
            config_data = yaml.safe_load(f)
        
        return cls(
            output_dir=config_data.get('output_dir', 'output'),
            log_level=config_data.get('log_level', 'INFO'),
            max_concurrent_tasks=config_data.get('max_concurrent_tasks', 5),
            task_timeout=config_data.get('task_timeout', 3600),
            vnc=VNCConfig(**config_data.get('vnc', {})),
            server=ServerConfig(**config_data.get('server', {})),
            scraper=ScraperConfig(**config_data.get('scraper', {})),
            tag_generation_llm=LLMConfig(**config_data.get('tag_generation_llm', {})),
            batch_tagging_llm=LLMConfig(**config_data.get('batch_tagging_llm', {}))
        )

    def ensure_output_dir(self):
        """确保输出目录存在"""
        Path(self.output_dir).mkdir(parents=True, exist_ok=True)


# 全局配置实例
config: Optional[AppConfig] = None


def get_config() -> AppConfig:
    """获取全局配置实例"""
    global config
    if config is None:
        config = AppConfig.load_from_yaml()
        config.ensure_output_dir()
    return config
