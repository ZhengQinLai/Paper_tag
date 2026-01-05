import asyncio
from fastapi import APIRouter, HTTPException, BackgroundTasks
from typing import Optional

from app.core.config import get_config
from app.core.exceptions import TaskAlreadyExistsError, TaskNotFoundError, ValidationError, PaperToolsException
from app.core.logging import get_logger
from app.models.task import (
    TaskRequest, TaskResponse, TaskStatus,
    TagGenerationRequest, TagGenerationResponse, TagsListResponse,
    BatchTaggingRequest, BatchTaggingResponse, BatchTaggingStatusResponse
)
from app.services.task_manager import task_manager
from app.services.scraper_service import ScraperService
from app.services.tag_service import TagService
from app.services.tagging_service import TaggingService

logger = get_logger(__name__)
router = APIRouter()

# 全局服务实例
scraper_service = ScraperService()
tag_service = TagService()
tagging_service = TaggingService()


@router.post("/tasks", response_model=TaskResponse)
async def create_task(task_request: TaskRequest, background_tasks: BackgroundTasks):
    """
    创建新的爬虫任务
    """
    try:
        # 验证输入
        if not task_request.article_title.strip():
            raise ValidationError("Article title cannot be empty")
        
        # 创建任务ID
        task_id = task_manager.create_task_id(task_request.article_title)
        logger.info(f"Creating task '{task_id}' for article: {task_request.article_title}")
        
        # 检查并发任务限制
        config = get_config()
        if task_manager.get_running_tasks_count() >= config.max_concurrent_tasks:
            raise HTTPException(
                status_code=429, 
                detail=f"Maximum concurrent tasks ({config.max_concurrent_tasks}) reached. Please wait for existing tasks to complete."
            )
        
        # 创建任务
        await task_manager.create_task(task_id, task_request.article_title)
        
        # 启动后台任务
        async def run_scraping_task_wrapper():
            try:
                await scraper_service.run_scraping_task(task_id, task_request.article_title)
            finally:
                task_manager.unregister_task(task_id)
        
        # 创建并注册后台任务
        background_task = asyncio.create_task(run_scraping_task_wrapper())
        task_manager.register_running_task(task_id, background_task)
        
        return TaskResponse(
            task_id=task_id,
            status_endpoint=f"/status/{task_id}"
        )
    
    except TaskAlreadyExistsError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except ValidationError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:
        logger.error(f"Unexpected error creating task: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Internal server error occurred while creating task")


@router.get("/status/{task_id}", response_model=TaskStatus)
async def get_task_status(task_id: str):
    """
    获取任务状态
    """
    try:
        # 清理已完成的任务
        await task_manager.cleanup_completed_tasks()
        
        # 获取任务状态
        status = await task_manager.get_task_status(task_id)
        if status is None:
            raise TaskNotFoundError(f"Task '{task_id}' not found")
        
        return status
    
    except TaskNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        logger.error(f"Unexpected error getting task status: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Internal server error occurred while getting task status")


@router.get("/tasks")
async def list_tasks():
    """
    列出所有任务（可选功能）
    """
    try:
        # 清理已完成的任务
        await task_manager.cleanup_completed_tasks()
        
        # 获取所有任务目录
        tasks = []
        for task_dir in task_manager.output_dir.iterdir():
            if task_dir.is_dir():
                status = await task_manager.get_task_status(task_dir.name)
                if status:
                    tasks.append({
                        "task_id": status.task_id,
                        "status": status.status,
                        "message": status.message,
                        "progress": {
                            "total": status.progress.total,
                            "downloaded": status.progress.downloaded
                        }
                    })
        
        return {
            "tasks": tasks,
            "running_tasks_count": task_manager.get_running_tasks_count()
        }
    
    except Exception as e:
        logger.error(f"Unexpected error listing tasks: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Internal server error occurred while listing tasks")


@router.delete("/tasks/{task_id}")
async def delete_task(task_id: str):
    """
    删除任务（可选功能）
    """
    try:
        # 检查任务是否存在
        if not task_manager.task_exists(task_id):
            raise TaskNotFoundError(f"Task '{task_id}' not found")
        
        # 检查任务是否正在运行
        if task_manager.is_task_running(task_id):
            raise HTTPException(status_code=400, detail=f"Cannot delete running task '{task_id}'")
        
        # 删除任务目录
        import shutil
        task_dir = task_manager.get_task_dir(task_id)
        shutil.rmtree(task_dir)
        
        logger.info(f"Task '{task_id}' deleted successfully")
        return {"message": f"Task '{task_id}' deleted successfully"}
    
    except TaskNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        logger.error(f"Unexpected error deleting task: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Internal server error occurred while deleting task")


@router.get("/health")
async def health_check():
    """
    健康检查端点
    """
    return {
        "status": "healthy",
        "running_tasks": task_manager.get_running_tasks_count(),
        "max_concurrent_tasks": get_config().max_concurrent_tasks
    }


# ==================== 工具二：标签生成服务 API ====================

@router.post("/tags/generate", response_model=TagGenerationResponse)
async def generate_tags(tag_request: TagGenerationRequest):
    """
    生成标签
    """
    try:
        # 验证输入
        if not tag_request.task_id.strip():
            raise ValidationError("Task ID cannot be empty")
        
        if not tag_request.prompt.strip():
            raise ValidationError("Prompt cannot be empty")
        
        session_info = f", session_id: {tag_request.session_id}" if tag_request.session_id else ""
        logger.info(f"Generating tags for task '{tag_request.task_id}'{session_info} with prompt: {tag_request.prompt[:100]}...")
        
        # 调用标签生成服务
        result = await tag_service.generate_tags(tag_request.task_id, tag_request.prompt, tag_request.session_id)
        
        return TagGenerationResponse(
            task_id=result["task_id"],
            session_id=result["session_id"],
            generated_tags=result["generated_tags"],
            message=result["message"]
        )
    
    except TaskNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValidationError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except PaperToolsException as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Unexpected error generating tags: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Internal server error occurred while generating tags")


@router.get("/tags/{task_id}", response_model=TagsListResponse)
async def get_tags(task_id: str):
    """
    获取任务的所有标签信息
    """
    try:
        logger.info(f"Getting tags for task '{task_id}'")
        
        # 调用标签服务
        result = await tag_service.get_tags(task_id)
        
        return TagsListResponse(
            task_id=result["task_id"],
            article_title=result["article_title"],
            total_sessions=result["total_sessions"],
            sessions=result["sessions"]
        )
    
    except TaskNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except PaperToolsException as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Unexpected error getting tags: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Internal server error occurred while getting tags")


@router.delete("/tags/{task_id}/{session_id}")
async def delete_tag_session(task_id: str, session_id: int):
    """
    删除指定的标签会话
    """
    try:
        logger.info(f"Deleting tag session {session_id} for task '{task_id}'")
        
        # 调用标签服务
        result = await tag_service.delete_tag_session(task_id, session_id)
        
        return result
    
    except TaskNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValidationError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except PaperToolsException as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Unexpected error deleting tag session: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Internal server error occurred while deleting tag session")


# ==================== 工具三：批量标注服务 API ====================

@router.post("/tagging/run", response_model=BatchTaggingResponse)
async def run_batch_tagging(tagging_request: BatchTaggingRequest):
    """
    启动批量标注任务
    """
    try:
        # 验证输入
        if not tagging_request.task_id.strip():
            raise ValidationError("Task ID cannot be empty")
        
        if tagging_request.session_id <= 0:
            raise ValidationError("Session ID must be positive")
        
        logger.info(f"Starting batch tagging for task '{tagging_request.task_id}', session {tagging_request.session_id}")
        
        # 调用批量标注服务
        result = await tagging_service.run_batch_tagging(
            tagging_request.task_id, 
            tagging_request.session_id, 
            tagging_request.batch_size
        )
        
        return BatchTaggingResponse(
            task_id=result["task_id"],
            session_id=result["session_id"],
            message=result["message"],
            status_endpoint=result["status_endpoint"]
        )
    
    except TaskNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValidationError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except PaperToolsException as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Unexpected error starting batch tagging: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Internal server error occurred while starting batch tagging")


@router.get("/tagging/status/{task_id}/{session_id}", response_model=BatchTaggingStatusResponse)
async def get_tagging_status(task_id: str, session_id: int):
    """
    获取指定会话的批量标注状态
    """
    try:
        logger.info(f"Getting batch tagging status for task '{task_id}', session {session_id}")
        
        # 调用批量标注服务
        status = await tagging_service.get_tagging_status(task_id, session_id)
        
        return BatchTaggingStatusResponse(
            task_id=task_id,
            session_id=session_id,
            status=status
        )
    
    except TaskNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except PaperToolsException as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Unexpected error getting batch tagging status: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Internal server error occurred while getting batch tagging status")


@router.post("/tagging/stop/{task_id}/{session_id}")
async def stop_batch_tagging(task_id: str, session_id: int):
    """
    停止正在运行的批量标注任务
    """
    try:
        logger.info(f"Stopping batch tagging for task '{task_id}', session {session_id}")
        
        # 调用批量标注服务
        result = await tagging_service.stop_batch_tagging(task_id, session_id)
        
        return result
    
    except TaskNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValidationError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except PaperToolsException as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Unexpected error stopping batch tagging: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Internal server error occurred while stopping batch tagging")


@router.get("/tagging/results/{task_id}/{session_id}")
async def get_tagging_results(task_id: str, session_id: int):
    """
    下载标注结果文件
    """
    try:
        from fastapi.responses import FileResponse
        import os
        
        # 验证任务存在
        if not task_manager.task_exists(task_id):
            raise TaskNotFoundError(f"Task '{task_id}' not found")
        
        # 构建结果文件路径
        results_file = task_manager.get_task_dir(task_id) / f"results_session_{session_id}.yaml"
        
        if not results_file.exists():
            raise HTTPException(status_code=404, detail=f"Results file for session {session_id} not found")
        
        logger.info(f"Downloading results file for task '{task_id}', session {session_id}")
        
        return FileResponse(
            path=str(results_file),
            filename=f"results_{task_id}_session_{session_id}.yaml",
            media_type="application/x-yaml"
        )
    
    except TaskNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        logger.error(f"Unexpected error downloading results: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Internal server error occurred while downloading results")
