import os
import json
import asyncio
from pathlib import Path
from typing import Optional, Dict, Any
from datetime import datetime

from app.core.config import get_config
from app.core.exceptions import TaskAlreadyExistsError, TaskNotFoundError, TaskError
from app.core.logging import get_logger
from app.models.task import TaskStatus, ProgressData
from app.utils.file_utils import sanitize_filename

logger = get_logger(__name__)


class TaskManager:
    """任务管理器"""
    
    def __init__(self):
        self.config = get_config()
        self.output_dir = Path(self.config.output_dir)
        self.output_dir.mkdir(parents=True, exist_ok=True)
        self._running_tasks: Dict[str, asyncio.Task] = {}

    def create_task_id(self, article_title: str) -> str:
        """根据文章标题创建任务ID"""
        return sanitize_filename(article_title)

    def get_task_dir(self, task_id: str) -> Path:
        """获取任务目录路径"""
        return self.output_dir / task_id

    def get_progress_file(self, task_id: str) -> Path:
        """获取进度文件路径"""
        return self.get_task_dir(task_id) / "progress.json"

    def task_exists(self, task_id: str) -> bool:
        """检查任务是否存在"""
        return self.get_task_dir(task_id).exists()

    def is_task_running(self, task_id: str) -> bool:
        """检查任务是否正在运行"""
        return task_id in self._running_tasks and not self._running_tasks[task_id].done()

    async def create_task(self, task_id: str, article_title: str) -> None:
        """创建新任务"""
        task_dir = self.get_task_dir(task_id)
        progress_file = self.get_progress_file(task_id)

        # 检查任务是否已存在且状态完整
        if self.task_exists(task_id):
            existing_status = await self.get_task_status(task_id)
            if existing_status and existing_status.status == "completed":
                # 进一步检查任务完整性
                from app.services.scraper_service import ScraperService
                scraper_service = ScraperService()
                completeness_result = await scraper_service.check_task_completeness(task_id, article_title)
                
                if completeness_result.get("is_complete", False):
                    raise TaskAlreadyExistsError(
                        f"Task '{task_id}' already completed with complete data. {completeness_result.get('message', '')}"
                    )
                else:
                    logger.info(f"Task '{task_id}' completed but data incomplete. Allowing restart. {completeness_result.get('message', '')}")
            elif existing_status and existing_status.status not in ["failed"]:
                raise TaskAlreadyExistsError(f"Task '{task_id}' already exists and is not in a failed state.")

        # 创建任务目录结构
        task_dir.mkdir(parents=True, exist_ok=True)
        (task_dir / "pdfs").mkdir(parents=True, exist_ok=True)

        # 初始化进度文件
        initial_progress = {
            "task_id": task_id,
            "status": "pending",
            "progress": {
                "total": 0,
                "downloaded": 0
            },
            "message": "Task created and waiting to start.",
            "error_info": None,
            "created_at": datetime.now().isoformat(),
            "updated_at": datetime.now().isoformat()
        }

        with open(progress_file, 'w', encoding='utf-8') as f:
            json.dump(initial_progress, f, indent=2, ensure_ascii=False)

        logger.info(f"Task '{task_id}' created successfully")

    async def get_task_status(self, task_id: str) -> Optional[TaskStatus]:
        """获取任务状态"""
        progress_file = self.get_progress_file(task_id)
        
        if not progress_file.exists():
            return None

        try:
            with open(progress_file, 'r', encoding='utf-8') as f:
                data = json.load(f)
            
            # 获取标签生成状态
            tag_generation_status = await self._get_tag_generation_status(task_id)
            
            # 获取批量标注状态
            batch_tagging_status = await self._get_batch_tagging_status(task_id)
            
            return TaskStatus(
                task_id=data.get("task_id", task_id),
                status=data.get("status", "unknown"),
                progress=ProgressData(
                    total=data.get("progress", {}).get("total", 0),
                    downloaded=data.get("progress", {}).get("downloaded", 0)
                ),
                message=data.get("message", ""),
                error_info=data.get("error_info"),
                tag_generation_status=tag_generation_status,
                batch_tagging_status=batch_tagging_status
            )
        except (json.JSONDecodeError, KeyError) as e:
            logger.error(f"Error reading progress file for task '{task_id}': {e}")
            return None

    async def update_progress(self, task_id: str, status: str = None, message: str = None, 
                            total: int = None, downloaded: int = None, error: str = None) -> None:
        """更新任务进度"""
        progress_file = self.get_progress_file(task_id)
        
        if not progress_file.exists():
            logger.warning(f"Progress file not found for task '{task_id}'. Cannot update.")
            return

        try:
            with open(progress_file, 'r+', encoding='utf-8') as f:
                data = json.load(f)
                
                if status is not None:
                    data['status'] = status
                if message is not None:
                    data['message'] = message
                if total is not None:
                    data['progress']['total'] = total
                if downloaded is not None:
                    data['progress']['downloaded'] = downloaded
                if error is not None:
                    data['error_info'] = error
                
                data['updated_at'] = datetime.now().isoformat()
                
                f.seek(0)
                json.dump(data, f, indent=2, ensure_ascii=False)
                f.truncate()
                
            logger.debug(f"Progress updated for task '{task_id}': {status or 'status unchanged'}")
        except Exception as e:
            logger.error(f"Error updating progress for task '{task_id}': {e}")

    def register_running_task(self, task_id: str, task: asyncio.Task) -> None:
        """注册正在运行的任务"""
        self._running_tasks[task_id] = task
        logger.info(f"Task '{task_id}' registered as running")

    def unregister_task(self, task_id: str) -> None:
        """注销任务"""
        if task_id in self._running_tasks:
            del self._running_tasks[task_id]
            logger.info(f"Task '{task_id}' unregistered")

    async def cleanup_completed_tasks(self) -> None:
        """清理已完成的任务"""
        completed_tasks = []
        for task_id, task in self._running_tasks.items():
            if task.done():
                completed_tasks.append(task_id)
        
        for task_id in completed_tasks:
            self.unregister_task(task_id)

    def get_running_tasks_count(self) -> int:
        """获取正在运行的任务数量"""
        return len([task for task in self._running_tasks.values() if not task.done()])

    async def _get_tag_generation_status(self, task_id: str) -> Optional[Dict[str, Any]]:
        """获取标签生成状态"""
        try:
            tags_file = self.get_task_dir(task_id) / "tags.json"
            
            if not tags_file.exists():
                return None
            
            with open(tags_file, 'r', encoding='utf-8') as f:
                data = json.load(f)
            
            sessions = data.get("tag_sessions", [])
            
            return {
                "total_sessions": len(sessions),
                "sessions": sessions
            }
            
        except Exception as e:
            logger.warning(f"Error getting tag generation status for task {task_id}: {e}")
            return None

    async def _get_batch_tagging_status(self, task_id: str) -> Optional[Dict[str, Any]]:
        """获取批量标注状态"""
        try:
            task_dir = self.get_task_dir(task_id)
            batch_tagging_status = {}
            
            # 查找所有批量标注状态文件
            for status_file in task_dir.glob("tagging_status_session_*.json"):
                try:
                    session_id = status_file.stem.split("_")[-1]
                    
                    with open(status_file, 'r', encoding='utf-8') as f:
                        status_data = json.load(f)
                    
                    batch_tagging_status[f"session_{session_id}"] = status_data
                    
                except Exception as e:
                    logger.warning(f"Error reading batch tagging status file {status_file}: {e}")
                    continue
            
            return batch_tagging_status if batch_tagging_status else None
            
        except Exception as e:
            logger.warning(f"Error getting batch tagging status for task {task_id}: {e}")
            return None


# 全局任务管理器实例
task_manager = TaskManager()
