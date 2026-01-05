from pydantic import BaseModel, Field
from typing import Optional, Dict, Any, List
from datetime import datetime


class TaskRequest(BaseModel):
    """
    Represents the request body for creating a new scraping task.
    """
    article_title: str = Field(..., description="The title of the article to scrape.")


class TaskResponse(BaseModel):
    """
    Represents the response after a task has been successfully created.
    """
    task_id: str = Field(..., description="A unique identifier for the created task.")
    status_endpoint: str = Field(..., description="The API endpoint to check the task status.")


class ProgressData(BaseModel):
    """
    Represents the progress details of a scraping task.
    """
    total: int = 0
    downloaded: int = 0


class TaskStatus(BaseModel):
    """
    Represents the overall status of a scraping task.
    """
    task_id: str
    status: str = Field(..., description="Current status of the task (e.g., 'pending', 'running', 'completed', 'failed').")
    progress: ProgressData = Field(default_factory=ProgressData)
    message: str = Field(..., description="A human-readable message describing the current state.")
    error_info: Optional[str] = Field(None, description="Details about any error that occurred.")
    
    # For future extensions (Tool 2 & 3)
    tag_generation_status: Optional[Dict[str, Any]] = None
    batch_tagging_status: Optional[Dict[str, Any]] = None


# 工具二：标签生成相关模型
class TagWithExplanation(BaseModel):
    """
    带解释的标签模型
    """
    tag: str = Field(..., description="标签名称")
    explanation: str = Field(..., description="标签解释")


class TagGenerationRequest(BaseModel):
    """
    标签生成请求模型
    """
    task_id: str = Field(..., description="要处理的任务ID")
    prompt: str = Field(..., description="用户的引导提示")
    session_id: Optional[int] = Field(None, description="会话ID，如果不提供则自动生成新的会话ID")


class TagGenerationResponse(BaseModel):
    """
    标签生成响应模型
    """
    task_id: str = Field(..., description="任务ID")
    session_id: int = Field(..., description="会话ID")
    generated_tags: List[TagWithExplanation] = Field(..., description="生成的标签列表")
    message: str = Field(..., description="响应消息")


class TagSession(BaseModel):
    """
    标签生成会话模型
    """
    session_id: int
    timestamp: str
    prompt: str
    tags: List[TagWithExplanation]
    model_used: str
    status: str = "completed"


class TagGenerationStatus(BaseModel):
    """
    标签生成状态模型
    """
    article_title: str
    task_id: str
    tag_sessions: List[TagSession] = Field(default_factory=list)


class TagsListResponse(BaseModel):
    """
    标签列表响应模型
    """
    task_id: str
    article_title: str
    total_sessions: int
    sessions: List[TagSession]


# 工具三：批量标注相关模型
class BatchTagResult(BaseModel):
    """
    批量标注结果中的单个标签模型
    """
    tag: str = Field(..., description="标签名称")
    explanation: str = Field(..., description="标签解释")
    confidence_score: float = Field(..., description="置信度分数 (0.0-1.0)")
    relevant_sections: List[str] = Field(..., description="相关章节列表")


class ArticleTaggingResult(BaseModel):
    """
    单篇文章的标注结果模型
    """
    article_title: str = Field(..., description="文章标题")
    pdf_file: str = Field(..., description="PDF文件名")
    tags: List[BatchTagResult] = Field(..., description="标注的标签列表")
    processing_time: float = Field(..., description="处理时间（秒）")
    model_used: str = Field(..., description="使用的模型")


class BatchTaggingRequest(BaseModel):
    """
    批量标注请求模型
    """
    task_id: str = Field(..., description="要处理的任务ID")
    session_id: int = Field(..., description="标签生成会话ID")
    batch_size: int = Field(default=1, description="批处理大小，目前固定为1")


class BatchTaggingResponse(BaseModel):
    """
    批量标注响应模型
    """
    task_id: str = Field(..., description="任务ID")
    session_id: int = Field(..., description="会话ID")
    message: str = Field(..., description="响应消息")
    status_endpoint: str = Field(..., description="状态查询端点")


class BatchTaggingStatus(BaseModel):
    """
    批量标注状态模型
    """
    status: str = Field(..., description="状态：not_started, running, completed, failed")
    progress: Dict[str, int] = Field(default_factory=dict, description="进度信息")
    message: str = Field(default="", description="状态消息")
    results_file: Optional[str] = Field(None, description="结果文件名")
    started_at: Optional[str] = Field(None, description="开始时间")
    completed_at: Optional[str] = Field(None, description="完成时间")
    error_info: Optional[str] = Field(None, description="错误信息")


class BatchTaggingStatusResponse(BaseModel):
    """
    批量标注状态响应模型
    """
    task_id: str
    session_id: int
    status: BatchTaggingStatus
