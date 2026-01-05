import json
import os
import csv
import yaml
import asyncio
import time
from pathlib import Path
from typing import List, Dict, Any, Optional
from datetime import datetime
import aiohttp

try:
    import fitz  # PyMuPDF
except ImportError:
    fitz = None

from app.core.config import get_config
from app.core.exceptions import TaskNotFoundError, ValidationError, PaperToolsException
from app.core.logging import get_logger
from app.models.task import BatchTagResult, ArticleTaggingResult, BatchTaggingStatus
from app.services.task_manager import task_manager

logger = get_logger(__name__)


class TaggingService:
    """批量标注服务"""
    
    def __init__(self):
        self.config = get_config()
        self.llm_config = self.config.batch_tagging_llm
        self.running_tasks = {}  # 存储正在运行的批量标注任务
        
    async def run_batch_tagging(self, task_id: str, session_id: int, batch_size: int = 1) -> Dict[str, Any]:
        """
        启动批量标注任务
        
        Args:
            task_id: 任务ID
            session_id: 标签生成会话ID
            batch_size: 批处理大小（目前固定为1）
            
        Returns:
            包含启动结果的字典
        """
        try:
            # 验证任务存在且爬取已完成
            await self._validate_task(task_id)
            
            # 验证指定的标签生成会话存在
            core_tags = await self._validate_and_get_session_tags(task_id, session_id)
            
            # 检查该session_id的标注任务是否已经启动或完成
            await self._validate_tagging_not_started(task_id, session_id)
            
            # 获取所有文章列表
            articles = await self._get_articles_list(task_id)
            
            if not articles:
                raise ValidationError(f"任务 '{task_id}' 没有找到可标注的文章")
            
            # 初始化批量标注状态
            await self._initialize_tagging_status(task_id, session_id, len(articles))
            
            # 启动后台批处理任务
            task_key = f"{task_id}_{session_id}"
            background_task = asyncio.create_task(
                self._run_batch_tagging_background(task_id, session_id, core_tags, articles)
            )
            self.running_tasks[task_key] = background_task
            
            results_file = f"results_session_{session_id}.yaml"
            
            return {
                "task_id": task_id,
                "session_id": session_id,
                "message": f"批量标注任务已启动，结果将写入 {results_file}。可通过全局状态接口查询进度。",
                "status_endpoint": f"/status/{task_id}"
            }
            
        except Exception as e:
            logger.error(f"Error starting batch tagging for task {task_id}, session {session_id}: {e}", exc_info=True)
            raise PaperToolsException(f"批量标注启动失败: {str(e)}")
    
    async def get_tagging_status(self, task_id: str, session_id: int) -> BatchTaggingStatus:
        """
        获取指定会话的批量标注状态
        
        Args:
            task_id: 任务ID
            session_id: 会话ID
            
        Returns:
            批量标注状态
        """
        try:
            await self._validate_task(task_id)
            
            status_file = task_manager.get_task_dir(task_id) / f"tagging_status_session_{session_id}.json"
            
            if not status_file.exists():
                return BatchTaggingStatus(
                    status="not_started",
                    message="批量标注尚未开始"
                )
            
            with open(status_file, 'r', encoding='utf-8') as f:
                status_data = json.load(f)
            
            return BatchTaggingStatus(**status_data)
            
        except Exception as e:
            logger.error(f"Error getting tagging status for task {task_id}, session {session_id}: {e}", exc_info=True)
            raise PaperToolsException(f"获取批量标注状态失败: {str(e)}")
    
    async def stop_batch_tagging(self, task_id: str, session_id: int) -> Dict[str, Any]:
        """
        停止正在运行的批量标注任务
        
        Args:
            task_id: 任务ID
            session_id: 会话ID
            
        Returns:
            停止结果
        """
        try:
            task_key = f"{task_id}_{session_id}"
            
            if task_key not in self.running_tasks:
                raise ValidationError(f"任务 {task_id} 会话 {session_id} 的批量标注任务未在运行")
            
            # 取消后台任务
            background_task = self.running_tasks[task_key]
            background_task.cancel()
            
            try:
                await background_task
            except asyncio.CancelledError:
                pass
            
            # 清理运行任务记录
            del self.running_tasks[task_key]
            
            # 更新状态为已停止
            await self._update_tagging_status(task_id, session_id, {
                "status": "stopped",
                "message": "批量标注任务已被用户停止",
                "completed_at": datetime.now().isoformat()
            })
            
            return {
                "message": f"批量标注任务已停止",
                "task_id": task_id,
                "session_id": session_id
            }
            
        except Exception as e:
            logger.error(f"Error stopping batch tagging for task {task_id}, session {session_id}: {e}", exc_info=True)
            raise PaperToolsException(f"停止批量标注失败: {str(e)}")
    
    async def _validate_task(self, task_id: str) -> None:
        """验证任务存在且爬取已完成"""
        if not task_manager.task_exists(task_id):
            raise TaskNotFoundError(f"任务 '{task_id}' 不存在")
        
        task_status = await task_manager.get_task_status(task_id)
        if not task_status or task_status.status != "completed":
            raise ValidationError(f"任务 '{task_id}' 尚未完成爬取，无法进行批量标注")
    
    async def _validate_and_get_session_tags(self, task_id: str, session_id: int) -> List[Dict[str, str]]:
        """验证指定的标签生成会话存在并返回完整标签信息（包括explanation）"""
        tags_file = task_manager.get_task_dir(task_id) / "tags.json"
        
        if not tags_file.exists():
            raise ValidationError(f"任务 '{task_id}' 没有标签数据，请先生成标签")
        
        with open(tags_file, 'r', encoding='utf-8') as f:
            data = json.load(f)
        
        # 查找指定会话
        for session in data.get("tag_sessions", []):
            if session.get("session_id") == session_id:
                tags = session.get("tags", [])
                # 提取完整标签信息
                core_tags = []
                for tag_item in tags:
                    if isinstance(tag_item, dict):
                        tag_name = tag_item.get("tag", "").strip()
                        explanation = tag_item.get("explanation", "").strip()
                        if tag_name:
                            core_tags.append({
                                "tag": tag_name,
                                "explanation": explanation
                            })
                    else:
                        # 兼容旧格式（只有标签名称的情况）
                        tag_name = str(tag_item).strip()
                        if tag_name:
                            core_tags.append({
                                "tag": tag_name,
                                "explanation": ""
                            })
                
                if not core_tags:
                    raise ValidationError(f"会话 {session_id} 没有有效的标签")
                
                return core_tags
        
        raise ValidationError(f"会话 {session_id} 不存在")
    
    async def _validate_tagging_not_started(self, task_id: str, session_id: int) -> None:
        """检查该session_id的标注任务是否已经启动或完成"""
        status_file = task_manager.get_task_dir(task_id) / f"tagging_status_session_{session_id}.json"
        
        if status_file.exists():
            with open(status_file, 'r', encoding='utf-8') as f:
                status_data = json.load(f)
            
            status = status_data.get("status", "not_started")
            if status in ["running", "completed"]:
                raise ValidationError(f"会话 {session_id} 的批量标注任务已经{status}，无法重复执行")
    
    async def _get_articles_list(self, task_id: str) -> List[Dict[str, str]]:
        """从metadata.csv读取所有文章列表"""
        task_dir = task_manager.get_task_dir(task_id)
        metadata_file = task_dir / "metadata.csv"
        pdfs_dir = task_dir / "pdfs"
        
        if not metadata_file.exists():
            raise ValidationError(f"任务 '{task_id}' 的metadata.csv文件不存在")
        
        if not pdfs_dir.exists():
            raise ValidationError(f"任务 '{task_id}' 的PDF目录不存在")
        
        articles = []
        
        try:
            with open(metadata_file, 'r', encoding='utf-8') as f:
                reader = csv.DictReader(f)
                for row in reader:
                    title = row.get('title', '').strip()
                    download = row.get('download', '').strip()
                    
                    # 只处理成功下载的文章
                    if title and download.lower() == 'true':
                        # 生成安全标题（将空格替换为下划线，并进行其他安全化处理）
                        safe_title = self._generate_safe_title(title)
                        pdf_file = f"{safe_title}.pdf"
                        pdf_path = pdfs_dir / pdf_file
                        
                        # 只包含存在PDF文件的文章
                        if pdf_path.exists():
                            articles.append({
                                "title": title,
                                "safe_title": safe_title,
                                "pdf_file": pdf_file,
                                "pdf_path": str(pdf_path)
                            })
        
        except Exception as e:
            raise ValidationError(f"读取metadata.csv失败: {str(e)}")
        
        return articles
    
    def _generate_safe_title(self, title: str) -> str:
        """生成安全的文件名"""
        # 导入文件工具函数
        from app.utils.file_utils import sanitize_filename
        return sanitize_filename(title)
    
    async def _initialize_tagging_status(self, task_id: str, session_id: int, total_articles: int) -> None:
        """初始化批量标注状态"""
        status_data = {
            "status": "running",
            "progress": {
                "total_articles": total_articles,
                "processed_articles": 0
            },
            "message": "批量标注进行中",
            "results_file": f"results_session_{session_id}.yaml",
            "started_at": datetime.now().isoformat(),
            "completed_at": None,
            "error_info": None
        }
        
        status_file = task_manager.get_task_dir(task_id) / f"tagging_status_session_{session_id}.json"
        
        with open(status_file, 'w', encoding='utf-8') as f:
            json.dump(status_data, f, indent=2, ensure_ascii=False)
    
    async def _update_tagging_status(self, task_id: str, session_id: int, updates: Dict[str, Any]) -> None:
        """更新批量标注状态"""
        status_file = task_manager.get_task_dir(task_id) / f"tagging_status_session_{session_id}.json"
        
        if status_file.exists():
            with open(status_file, 'r', encoding='utf-8') as f:
                status_data = json.load(f)
        else:
            status_data = {}
        
        # 更新数据
        for key, value in updates.items():
            if key == "progress" and isinstance(value, dict):
                if "progress" not in status_data:
                    status_data["progress"] = {}
                status_data["progress"].update(value)
            else:
                status_data[key] = value
        
        with open(status_file, 'w', encoding='utf-8') as f:
            json.dump(status_data, f, indent=2, ensure_ascii=False)
    
    async def _run_batch_tagging_background(self, task_id: str, session_id: int, core_tags: List[Dict[str, str]], articles: List[Dict[str, str]]) -> None:
        """后台批处理任务"""
        task_key = f"{task_id}_{session_id}"
        results_file = task_manager.get_task_dir(task_id) / f"results_session_{session_id}.yaml"
        
        try:
            logger.info(f"Starting batch tagging for task {task_id}, session {session_id}, {len(articles)} articles")
            
            # 初始化结果文件
            session_info = {
                "session_id": session_id,
                "task_id": task_id,
                "tags_used": core_tags,
                "started_at": datetime.now().isoformat(),
                "completed_at": None,
                "total_articles": len(articles),
                "processed_articles": 0
            }
            
            results_data = {
                "session_info": session_info,
                "results": []
            }
            
            # 写入初始结果文件
            with open(results_file, 'w', encoding='utf-8') as f:
                yaml.dump(results_data, f, default_flow_style=False, allow_unicode=True)
            
            processed_count = 0
            
            # 逐个处理文章
            for article in articles:
                try:
                    # 检查任务是否被取消
                    if task_key not in self.running_tasks:
                        logger.info(f"Batch tagging task {task_key} was cancelled")
                        break
                    
                    start_time = time.time()
                    
                    # 处理单篇文章
                    article_result = await self._process_single_article(
                        article, core_tags
                    )
                    
                    processing_time = time.time() - start_time
                    article_result["processing_time"] = round(processing_time, 2)
                    article_result["model_used"] = self.llm_config.model
                    
                    # 更新结果文件
                    results_data["results"].append(article_result)
                    processed_count += 1
                    results_data["session_info"]["processed_articles"] = processed_count
                    
                    with open(results_file, 'w', encoding='utf-8') as f:
                        yaml.dump(results_data, f, default_flow_style=False, allow_unicode=True)
                    
                    # 更新状态
                    await self._update_tagging_status(task_id, session_id, {
                        "progress": {"processed_articles": processed_count},
                        "message": f"已处理 {processed_count}/{len(articles)} 篇文章"
                    })
                    
                    logger.info(f"Processed article {processed_count}/{len(articles)}: {article['title'][:50]}...")
                    
                except Exception as e:
                    logger.error(f"Error processing article {article['title']}: {e}", exc_info=True)
                    
                    # 记录错误但继续处理其他文章
                    error_result = {
                        "article_title": article["title"],
                        "pdf_file": article["pdf_file"],
                        "tags": [],
                        "processing_time": 0,
                        "model_used": self.llm_config.model,
                        "error": str(e)
                    }
                    
                    results_data["results"].append(error_result)
                    processed_count += 1
                    results_data["session_info"]["processed_articles"] = processed_count
                    
                    with open(results_file, 'w', encoding='utf-8') as f:
                        yaml.dump(results_data, f, default_flow_style=False, allow_unicode=True)
            
            # 完成处理
            completed_at = datetime.now().isoformat()
            results_data["session_info"]["completed_at"] = completed_at
            
            with open(results_file, 'w', encoding='utf-8') as f:
                yaml.dump(results_data, f, default_flow_style=False, allow_unicode=True)
            
            # 更新最终状态
            await self._update_tagging_status(task_id, session_id, {
                "status": "completed",
                "message": "批量标注完成",
                "completed_at": completed_at
            })
            
            logger.info(f"Batch tagging completed for task {task_id}, session {session_id}")
            
        except asyncio.CancelledError:
            logger.info(f"Batch tagging task {task_key} was cancelled")
            await self._update_tagging_status(task_id, session_id, {
                "status": "cancelled",
                "message": "批量标注任务被取消",
                "completed_at": datetime.now().isoformat()
            })
            raise
            
        except Exception as e:
            logger.error(f"Error in batch tagging background task: {e}", exc_info=True)
            await self._update_tagging_status(task_id, session_id, {
                "status": "failed",
                "message": f"批量标注失败: {str(e)}",
                "error_info": str(e),
                "completed_at": datetime.now().isoformat()
            })
            
        finally:
            # 清理运行任务记录
            if task_key in self.running_tasks:
                del self.running_tasks[task_key]
    
    async def _process_single_article(self, article: Dict[str, str], core_tags: List[Dict[str, str]]) -> Dict[str, Any]:
        """处理单篇文章"""
        # 处理PDF内容
        pdf_content = await self._process_pdf(Path(article["pdf_path"]))
        
        # 调用LLM进行标注
        tags = await self._call_llm_for_tagging(pdf_content, core_tags)
        
        return {
            "article_title": article["title"],
            "pdf_file": article["pdf_file"],
            "tags": tags
        }
    
    async def _process_pdf(self, pdf_path: Path) -> Dict[str, Any]:
        """
        处理PDF文件，根据配置选择处理方式
        """
        pdf_processing_config = self.llm_config.pdf_processing
        
        if pdf_processing_config.method == "extract_text":
            return await self._extract_text_from_pdf(pdf_path)
        elif pdf_processing_config.method == "upload_file":
            return await self._prepare_pdf_for_upload(pdf_path)
        else:
            raise ValidationError(f"不支持的PDF处理方式: {pdf_processing_config.method}")
    
    async def _extract_text_from_pdf(self, pdf_path: Path) -> Dict[str, Any]:
        """使用PyMuPDF提取PDF文字"""
        if fitz is None:
            raise PaperToolsException("PyMuPDF未安装，无法提取PDF文字。请安装: pip install PyMuPDF")
        
        try:
            doc = fitz.open(str(pdf_path))
            text_content = ""
            
            for page_num in range(len(doc)):
                page = doc.load_page(page_num)
                text_content += page.get_text()
                text_content += "\n\n"
            
            doc.close()
            
            return {
                "type": "text",
                "content": text_content.strip(),
                "file_path": str(pdf_path)
            }
            
        except Exception as e:
            raise PaperToolsException(f"PDF文字提取失败: {str(e)}")
    
    async def _prepare_pdf_for_upload(self, pdf_path: Path) -> Dict[str, Any]:
        """准备PDF文件用于上传"""
        import base64
        
        file_size = pdf_path.stat().st_size
        upload_config = self.llm_config.pdf_processing.upload
        
        # 根据文件大小决定上传方式
        if file_size >= upload_config.resumable_threshold:
            upload_method = "resumable"
        else:
            upload_method = upload_config.method
        
        if upload_method == "base64":
            # Base64编码
            with open(pdf_path, 'rb') as f:
                pdf_data = f.read()
            encoded_data = base64.b64encode(pdf_data).decode('utf-8')
            
            return {
                "type": "base64",
                "data": encoded_data,
                "mime_type": "application/pdf",
                "file_path": str(pdf_path),
                "file_size": file_size
            }
        else:
            # 文件上传
            return {
                "type": "file_upload",
                "file_path": str(pdf_path),
                "file_size": file_size,
                "mime_type": "application/pdf"
            }
    
    async def _call_llm_for_tagging(self, pdf_content: Dict[str, Any], core_tags: List[Dict[str, str]]) -> List[Dict[str, Any]]:
        """调用LLM进行标注，带重试机制"""
        max_retries = getattr(self.llm_config, 'max_retry_attempts', 3)
        
        for attempt in range(max_retries + 1):
            try:
                if self.llm_config.api_type == "openai_compatible":
                    return await self._call_openai_compatible_api(pdf_content, core_tags)
                elif self.llm_config.api_type == "gemini_native":
                    return await self._call_gemini_native_api(pdf_content, core_tags)
                else:
                    raise ValidationError(f"不支持的API类型: {self.llm_config.api_type}")
                    
            except Exception as e:
                if attempt < max_retries:
                    wait_time = 2 ** attempt  # 指数退避：1s, 2s, 4s
                    logger.warning(f"LLM调用失败 (尝试 {attempt + 1}/{max_retries + 1}): {e}，{wait_time}秒后重试...")
                    await asyncio.sleep(wait_time)
                    continue
                else:
                    logger.error(f"LLM调用失败，已达到最大重试次数 ({max_retries + 1}): {e}")
                    raise
    
    async def _call_openai_compatible_api(self, pdf_content: Dict[str, Any], core_tags: List[Dict[str, str]]) -> List[Dict[str, Any]]:
        """调用OpenAI兼容API"""
        if pdf_content["type"] != "text":
            raise ValidationError("OpenAI兼容API仅支持文本内容，请将PDF处理方式设置为extract_text")
        
        # 构建prompt
        prompt = await self._build_tagging_prompt(core_tags, pdf_content["content"])
        
        messages = [
            {"role": "user", "content": prompt}
        ]
        
        # 构建请求
        request_data = {
            "model": self.llm_config.model,
            "messages": messages,
            "max_tokens": self.llm_config.max_tokens,
            "temperature": self.llm_config.temperature
        }
        
        # 发送请求
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {self.llm_config.api_key}"
        }
        
        url = f"{self.llm_config.openai_compatible.base_url}/chat/completions"
        
        async with aiohttp.ClientSession() as session:
            async with session.post(url, json=request_data, headers=headers) as response:
                if response.status != 200:
                    error_text = await response.text()
                    raise PaperToolsException(f"API调用失败 (状态码: {response.status}): {error_text}")
                
                result = await response.json()
                
                # 解析响应
                content = result["choices"][0]["message"]["content"]
                return self._parse_tagging_response(content)
    
    async def _call_gemini_native_api(self, pdf_content: Dict[str, Any], core_tags: List[Dict[str, str]]) -> List[Dict[str, Any]]:
        """调用Gemini原生API"""
        # 加载JSON schema
        schema_path = Path(__file__).parent.parent / "schemas" / "batch_tagging_schema.json"
        with open(schema_path, 'r', encoding='utf-8') as f:
            response_schema = json.load(f)
        
        # 构建内容部分
        parts = []
        
        if pdf_content["type"] == "text":
            # 文本内容
            prompt = await self._build_tagging_prompt(core_tags, pdf_content["content"])
            parts.append({"text": prompt})
            
        elif pdf_content["type"] == "base64":
            # Base64编码的PDF
            prompt = await self._build_tagging_prompt(core_tags, None)
            parts.append({"text": prompt})
            parts.append({
                "inline_data": {
                    "mime_type": pdf_content["mime_type"],
                    "data": pdf_content["data"]
                }
            })
            
        elif pdf_content["type"] == "file_upload":
            # 上传文件
            file_uri = await self._upload_file_to_gemini(pdf_content["file_path"])
            prompt = await self._build_tagging_prompt(core_tags, None)
            parts.append({"text": prompt})
            parts.append({
                "file_data": {
                    "mime_type": pdf_content["mime_type"],
                    "file_uri": file_uri
                }
            })
        
        # 构建请求（使用结构化输出）
        request_data = {
            "contents": [{
                "parts": parts
            }],
            "generationConfig": {
                "maxOutputTokens": self.llm_config.max_tokens,
                "temperature": self.llm_config.temperature,
                "responseMimeType": "application/json",
                "responseSchema": response_schema
            }
        }
        
        # 发送请求
        headers = {
            "Content-Type": "application/json",
            "x-goog-api-key": self.llm_config.api_key
        }
        
        url = f"{self.llm_config.gemini_native.base_url}/v1beta/models/{self.llm_config.model}:generateContent"
        
        async with aiohttp.ClientSession() as session:
            async with session.post(url, json=request_data, headers=headers) as response:
                if response.status != 200:
                    error_text = await response.text()
                    raise PaperToolsException(f"Gemini API调用失败 (状态码: {response.status}): {error_text}")
                
                result = await response.json()
                
                # 解析响应
                if "candidates" not in result or not result["candidates"]:
                    raise PaperToolsException("Gemini API返回空结果")
                
                content = result["candidates"][0]["content"]["parts"][0]["text"]
                
                # 解析JSON结构化输出
                try:
                    structured_tags = json.loads(content)
                    return structured_tags
                except json.JSONDecodeError as e:
                    logger.warning(f"Failed to parse structured output, falling back to text parsing: {e}")
                    return self._parse_tagging_response(content)
    
    async def _upload_file_to_gemini(self, file_path: str) -> str:
        """上传文件到Gemini并返回文件URI，带重试机制"""
        max_retries = getattr(self.llm_config, 'max_retry_attempts', 3)
        
        for attempt in range(max_retries + 1):
            try:
                return await self._upload_file_to_gemini_once(file_path)
            except Exception as e:
                if attempt < max_retries:
                    wait_time = 2 ** attempt  # 指数退避：1s, 2s, 4s
                    logger.warning(f"文件上传失败 (尝试 {attempt + 1}/{max_retries + 1}): {e}，{wait_time}秒后重试...")
                    await asyncio.sleep(wait_time)
                    continue
                else:
                    logger.error(f"文件上传失败，已达到最大重试次数 ({max_retries + 1}): {e}")
                    raise
    
    async def _upload_file_to_gemini_once(self, file_path: str) -> str:
        """单次上传文件到Gemini"""
        file_size = os.path.getsize(file_path)
        
        # 第一步：初始化可恢复上传
        headers = {
            "X-Goog-Upload-Protocol": "resumable",
            "X-Goog-Upload-Command": "start",
            "X-Goog-Upload-Header-Content-Length": str(file_size),
            "X-Goog-Upload-Header-Content-Type": "application/pdf",
            "Content-Type": "application/json"
        }
        
        metadata = {
            "file": {
                "display_name": Path(file_path).stem
            }
        }
        
        url = f"{self.llm_config.gemini_native.base_url}/upload/v1beta/files?key={self.llm_config.api_key}"
        
        async with aiohttp.ClientSession() as session:
            # 获取上传URL
            async with session.post(url, json=metadata, headers=headers) as response:
                if response.status != 200:
                    error_text = await response.text()
                    raise PaperToolsException(f"初始化文件上传失败: {error_text}")
                
                upload_url = response.headers.get("X-Goog-Upload-URL")
                if not upload_url:
                    raise PaperToolsException("未获取到上传URL")
            
            # 上传文件内容
            upload_headers = {
                "Content-Length": str(file_size),
                "X-Goog-Upload-Offset": "0",
                "X-Goog-Upload-Command": "upload, finalize"
            }
            
            with open(file_path, 'rb') as f:
                file_data = f.read()
            
            async with session.post(upload_url, data=file_data, headers=upload_headers) as response:
                if response.status != 200:
                    error_text = await response.text()
                    raise PaperToolsException(f"文件上传失败: {error_text}")
                
                result = await response.json()
                return result["file"]["uri"]
    
    async def _build_tagging_prompt(self, core_tags: List[Dict[str, str]], document_text: Optional[str]) -> str:
        """构建批量标注的prompt"""
        # 读取prompt模板
        prompt_file = Path(__file__).parent.parent / "prompts" / "batch_tagging_prompt.txt"
        
        with open(prompt_file, 'r', encoding='utf-8') as f:
            prompt_template = f.read()
        
        # 替换标签集合，包含explanation信息
        core_tag_set_lines = []
        for tag_info in core_tags:
            tag_name = tag_info.get("tag", "")
            explanation = tag_info.get("explanation", "")
            
            if explanation:
                # 如果有explanation，格式化为：标签名 - 解释
                core_tag_set_lines.append(f"- {tag_name} - {explanation}")
            else:
                # 如果没有explanation，只显示标签名
                core_tag_set_lines.append(f"- {tag_name}")
        
        core_tag_set = "\n".join(core_tag_set_lines)
        prompt = prompt_template.replace("[CORE_TAG_SET_HERE]", core_tag_set)
        
        # 替换文档文本（如果提供）
        if document_text:
            prompt = prompt.replace("[DOCUMENT_TEXT_HERE]", document_text)
        else:
            # 如果没有文档文本（文件上传模式），移除文档文本部分
            prompt = prompt.replace("**Document Text to Analyze:**\n```\n[DOCUMENT_TEXT_HERE]\n```\n\n---", "")
        
        return prompt
    
    def _parse_tagging_response(self, response_text: str) -> List[Dict[str, Any]]:
        """从LLM响应中解析批量标注结果"""
        try:
            # 尝试解析JSON
            if response_text.strip().startswith('['):
                return json.loads(response_text)
            elif response_text.strip().startswith('{'):
                # 如果是单个对象，包装成数组
                return [json.loads(response_text)]
        except json.JSONDecodeError:
            pass
        
        # 如果JSON解析失败，返回空列表
        logger.warning(f"Failed to parse tagging response: {response_text[:200]}...")
        return []
