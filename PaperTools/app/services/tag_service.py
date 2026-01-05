import json
import os
import base64
import tempfile
from pathlib import Path
from typing import List, Dict, Any, Optional
from datetime import datetime
import aiohttp
import asyncio

try:
    import fitz  # PyMuPDF
except ImportError:
    fitz = None

from app.core.config import get_config
from app.core.exceptions import TaskNotFoundError, ValidationError, PaperToolsException
from app.core.logging import get_logger
from app.models.task import TagSession, TagGenerationStatus
from app.services.task_manager import task_manager

logger = get_logger(__name__)


class TagService:
    """标签生成服务"""
    
    def __init__(self):
        self.config = get_config()
        self.llm_config = self.config.tag_generation_llm
        
    async def generate_tags(self, task_id: str, prompt: str, session_id: Optional[int] = None) -> Dict[str, Any]:
        """
        生成标签的主要方法
        
        Args:
            task_id: 任务ID
            prompt: 用户提示
            session_id: 会话ID，如果不提供则自动生成新的会话ID
            
        Returns:
            包含生成结果的字典
        """
        try:
            # 验证任务存在且爬取已完成
            await self._validate_task(task_id)
            
            # 确定会话ID
            if session_id is None:
                session_id = await self._get_next_session_id(task_id)
            
            # 获取主文章PDF路径
            main_pdf_path = await self._get_main_pdf_path(task_id)
            
            # 读取指定会话的已有标签（如果存在）
            existing_tags = await self._load_session_tags(task_id, session_id)
            
            # 处理PDF内容
            pdf_content = await self._process_pdf(main_pdf_path)
            
            # 调用LLM生成标签
            generated_tags = await self._call_llm_for_tags(pdf_content, prompt, existing_tags)
            
            # 保存标签到文件（覆盖式更新）
            await self._save_tags(task_id, session_id, prompt, generated_tags)
            
            # 更新任务状态
            await self._update_task_status(task_id)
            
            return {
                "task_id": task_id,
                "session_id": session_id,
                "generated_tags": generated_tags,
                "message": "标签生成完成"
            }
            
        except Exception as e:
            logger.error(f"Error generating tags for task {task_id}: {e}", exc_info=True)
            raise PaperToolsException(f"标签生成失败: {str(e)}")
    
    async def get_tags(self, task_id: str) -> Dict[str, Any]:
        """
        获取任务的所有标签信息
        
        Args:
            task_id: 任务ID
            
        Returns:
            标签信息字典
        """
        try:
            await self._validate_task(task_id)
            
            tags_file = task_manager.get_task_dir(task_id) / "tags.json"
            
            if not tags_file.exists():
                return {
                    "task_id": task_id,
                    "article_title": "",
                    "total_sessions": 0,
                    "sessions": []
                }
            
            with open(tags_file, 'r', encoding='utf-8') as f:
                data = json.load(f)
            
            return {
                "task_id": data.get("task_id", task_id),
                "article_title": data.get("article_title", ""),
                "total_sessions": len(data.get("tag_sessions", [])),
                "sessions": data.get("tag_sessions", [])
            }
            
        except Exception as e:
            logger.error(f"Error getting tags for task {task_id}: {e}", exc_info=True)
            raise PaperToolsException(f"获取标签失败: {str(e)}")
    
    async def delete_tag_session(self, task_id: str, session_id: int) -> Dict[str, Any]:
        """
        删除指定的标签会话
        
        Args:
            task_id: 任务ID
            session_id: 会话ID
            
        Returns:
            删除结果
        """
        try:
            await self._validate_task(task_id)
            
            tags_file = task_manager.get_task_dir(task_id) / "tags.json"
            
            if not tags_file.exists():
                raise ValidationError(f"任务 {task_id} 没有标签数据")
            
            with open(tags_file, 'r', encoding='utf-8') as f:
                data = json.load(f)
            
            # 查找并删除指定会话
            sessions = data.get("tag_sessions", [])
            original_count = len(sessions)
            sessions = [s for s in sessions if s.get("session_id") != session_id]
            
            if len(sessions) == original_count:
                raise ValidationError(f"会话 {session_id} 不存在")
            
            data["tag_sessions"] = sessions
            
            with open(tags_file, 'w', encoding='utf-8') as f:
                json.dump(data, f, indent=2, ensure_ascii=False)
            
            # 更新任务状态
            await self._update_task_status(task_id)
            
            return {
                "message": f"会话 {session_id} 已删除",
                "remaining_sessions": len(sessions)
            }
            
        except Exception as e:
            logger.error(f"Error deleting tag session {session_id} for task {task_id}: {e}", exc_info=True)
            raise PaperToolsException(f"删除标签会话失败: {str(e)}")
    
    async def _validate_task(self, task_id: str) -> None:
        """验证任务存在且爬取已完成"""
        if not task_manager.task_exists(task_id):
            raise TaskNotFoundError(f"任务 '{task_id}' 不存在")
        
        task_status = await task_manager.get_task_status(task_id)
        if not task_status or task_status.status != "completed":
            raise ValidationError(f"任务 '{task_id}' 尚未完成爬取，无法生成标签")
    
    async def _get_main_pdf_path(self, task_id: str) -> Path:
        """获取主文章PDF路径"""
        task_dir = task_manager.get_task_dir(task_id)
        pdfs_dir = task_dir / "pdfs"
        
        if not pdfs_dir.exists():
            raise ValidationError(f"任务 '{task_id}' 的PDF目录不存在")
        
        # 查找主文章PDF（通常是第一个或与任务ID同名的PDF）
        pdf_files = list(pdfs_dir.glob("*.pdf"))
        
        if not pdf_files:
            raise ValidationError(f"任务 '{task_id}' 没有找到PDF文件")
        
        # 优先查找与任务ID同名的PDF
        main_pdf = pdfs_dir / f"{task_id}.pdf"
        if main_pdf.exists():
            return main_pdf
        
        # 否则返回错误
        raise ValidationError(f"任务 '{task_id}' 没有找到PDF文件")
    
    async def _get_next_session_id(self, task_id: str) -> int:
        """获取下一个会话ID"""
        tags_file = task_manager.get_task_dir(task_id) / "tags.json"
        
        if not tags_file.exists():
            return 1
        
        try:
            with open(tags_file, 'r', encoding='utf-8') as f:
                data = json.load(f)
            
            existing_session_ids = [s.get("session_id", 0) for s in data.get("tag_sessions", [])]
            return max(existing_session_ids, default=0) + 1
            
        except Exception as e:
            logger.warning(f"Error getting next session ID for task {task_id}: {e}")
            return 1

    async def _load_session_tags(self, task_id: str, session_id: int) -> List[Dict[str, str]]:
        """加载指定会话的已有标签"""
        tags_file = task_manager.get_task_dir(task_id) / "tags.json"
        
        if not tags_file.exists():
            return []
        
        try:
            with open(tags_file, 'r', encoding='utf-8') as f:
                data = json.load(f)
            
            for session in data.get("tag_sessions", []):
                if session.get("session_id") == session_id:
                    return session.get("tags", [])
            
            return []
            
        except Exception as e:
            logger.warning(f"Error loading session tags for task {task_id}, session {session_id}: {e}")
            return []

    async def _load_existing_tags(self, task_id: str) -> List[str]:
        """加载已有标签"""
        tags_file = task_manager.get_task_dir(task_id) / "tags.json"
        
        if not tags_file.exists():
            return []
        
        try:
            with open(tags_file, 'r', encoding='utf-8') as f:
                data = json.load(f)
            
            all_tags = []
            for session in data.get("tag_sessions", []):
                for tag_item in session.get("tags", []):
                    if isinstance(tag_item, dict):
                        all_tags.append(tag_item.get("tag", ""))
                    else:
                        all_tags.append(str(tag_item))
            
            return list(set(filter(None, all_tags)))  # 去重并过滤空值
            
        except Exception as e:
            logger.warning(f"Error loading existing tags for task {task_id}: {e}")
            return []
    
    async def _process_pdf(self, pdf_path: Path) -> Dict[str, Any]:
        """
        处理PDF文件，根据配置选择处理方式
        
        Returns:
            包含PDF内容的字典，格式取决于处理方式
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
    
    async def _call_llm_for_tags(self, pdf_content: Dict[str, Any], prompt: str, existing_tags: List[Dict[str, str]]) -> List[Dict[str, str]]:
        """调用LLM生成标签"""
        if self.llm_config.api_type == "openai_compatible":
            return await self._call_openai_compatible_api(pdf_content, prompt, existing_tags)
        elif self.llm_config.api_type == "gemini_native":
            return await self._call_gemini_native_api(pdf_content, prompt, existing_tags)
        else:
            raise ValidationError(f"不支持的API类型: {self.llm_config.api_type}")
    
    async def _call_openai_compatible_api(self, pdf_content: Dict[str, Any], prompt: str, existing_tags: List[Dict[str, str]]) -> List[Dict[str, str]]:
        """调用OpenAI兼容API"""
        if pdf_content["type"] != "text":
            raise ValidationError("OpenAI兼容API仅支持文本内容，请将PDF处理方式设置为extract_text")
        
        # 构建消息
        system_message = self._build_system_message(existing_tags)
        user_message = f"{prompt}\n\n文章内容：\n{pdf_content['content']}"
        
        messages = [
            {"role": "system", "content": system_message},
            {"role": "user", "content": user_message}
        ]
        
        # 构建请求（OpenAI兼容API暂不支持结构化输出，使用文本解析）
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
                return self._parse_structured_tags_from_response(content)
    
    async def _call_gemini_native_api(self, pdf_content: Dict[str, Any], prompt: str, existing_tags: List[Dict[str, str]]) -> List[Dict[str, str]]:
        """调用Gemini原生API"""
        system_message = self._build_system_message(existing_tags)
        
        # 加载JSON schema
        schema_path = Path(__file__).parent.parent / "schemas" / "tag_generation_schema.json"
        with open(schema_path, 'r', encoding='utf-8') as f:
            response_schema = json.load(f)
        
        # 构建内容部分
        parts = []
        
        if pdf_content["type"] == "text":
            # 文本内容
            parts.append({"text": f"{system_message}\n\n{prompt}\n\n文章内容：\n{pdf_content['content']}"})
            
        elif pdf_content["type"] == "base64":
            # Base64编码的PDF
            parts.append({"text": f"{system_message}\n\n{prompt}"})
            parts.append({
                "inline_data": {
                    "mime_type": pdf_content["mime_type"],
                    "data": pdf_content["data"]
                }
            })
            
        elif pdf_content["type"] == "file_upload":
            # 上传文件
            file_uri = await self._upload_file_to_gemini(pdf_content["file_path"])
            parts.append({"text": f"{system_message}\n\n{prompt}"})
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
                    return self._parse_structured_tags_from_response(content)
    
    async def _upload_file_to_gemini(self, file_path: str) -> str:
        """上传文件到Gemini并返回文件URI"""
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
    
    def _build_system_message(self, existing_tags: List[Dict[str, str]]) -> str:
        """构建系统消息"""
        base_message = """你是一个专业的学术文献标签生成助手。
        请根据用户提供的文章内容和提示，生成英文标签，用于对后续其他文章的分类。标签不应含有否定词，例如应该说Survey而非not Survey。"""
        
        if existing_tags:
            existing_tags_list = [tag.get("tag", "") for tag in existing_tags if isinstance(tag, dict)]
            if existing_tags_list:
                existing_tags_str = ", ".join(existing_tags_list)
                base_message += f"\n\n已有标签：{existing_tags_str}\n请基于这些标签进行修改或补充。"
        
        return base_message
    
    def _parse_structured_tags_from_response(self, response_text: str) -> List[Dict[str, str]]:
        """从LLM响应中解析结构化标签"""
        try:
            # 尝试解析JSON
            if response_text.strip().startswith('['):
                return json.loads(response_text)
            elif response_text.strip().startswith('{'):
                # 如果是单个对象，包装成数组
                return [json.loads(response_text)]
        except json.JSONDecodeError:
            pass
        
        # 如果JSON解析失败，尝试文本解析
        lines = response_text.strip().split('\n')
        tags = []
        
        for line in lines:
            line = line.strip()
            if line and not line.startswith('#'):
                # 尝试解析 "tag: explanation" 格式
                if ':' in line:
                    parts = line.split(':', 1)
                    tag = parts[0].strip().lstrip('0123456789.-• ')
                    explanation = parts[1].strip()
                    if tag and explanation:
                        tags.append({
                            "tag": tag.lower(),
                            "explanation": explanation
                        })
                else:
                    # 简单标签格式
                    tag = line.lstrip('0123456789.-• ')
                    if tag and len(tag) <= 50:
                        tags.append({
                            "tag": tag.lower(),
                            "explanation": f"相关标签: {tag}"
                        })
        
        return tags
    
    def _parse_tags_from_response(self, response_text: str) -> List[str]:
        """从LLM响应中解析标签（向后兼容）"""
        lines = response_text.strip().split('\n')
        tags = []
        
        for line in lines:
            line = line.strip()
            # 移除可能的序号、破折号等前缀
            line = line.lstrip('0123456789.-• ')
            
            if line and not line.startswith('#') and not line.startswith('标签'):
                # 简单验证标签格式
                if len(line) > 0 and len(line) <= 50:
                    tags.append(line.lower())
        
        # 去重并返回
        return list(set(tags))
    
    async def _save_tags(self, task_id: str, session_id: int, prompt: str, tags: List[Dict[str, str]]) -> None:
        """保存标签到文件（覆盖式更新）"""
        tags_file = task_manager.get_task_dir(task_id) / "tags.json"
        
        # 读取现有数据或创建新数据
        if tags_file.exists():
            with open(tags_file, 'r', encoding='utf-8') as f:
                data = json.load(f)
        else:
            # 获取文章标题
            progress_file = task_manager.get_progress_file(task_id)
            article_title = task_id  # 默认值
            
            if progress_file.exists():
                try:
                    with open(progress_file, 'r', encoding='utf-8') as f:
                        progress_data = json.load(f)
                        # 这里可能需要从其他地方获取原始标题
                        article_title = progress_data.get("article_title", task_id)
                except:
                    pass
            
            data = {
                "article_title": article_title,
                "task_id": task_id,
                "tag_sessions": []
            }
        
        # 创建或更新会话（覆盖式）
        new_session = {
            "session_id": session_id,
            "timestamp": datetime.now().isoformat(),
            "prompt": prompt,
            "tags": tags,
            "model_used": self.llm_config.model,
            "status": "completed"
        }
        
        # 查找并替换现有会话，或添加新会话
        sessions = data.get("tag_sessions", [])
        session_found = False
        
        for i, session in enumerate(sessions):
            if session.get("session_id") == session_id:
                sessions[i] = new_session
                session_found = True
                break
        
        if not session_found:
            sessions.append(new_session)
        
        data["tag_sessions"] = sessions
        
        # 保存文件
        with open(tags_file, 'w', encoding='utf-8') as f:
            json.dump(data, f, indent=2, ensure_ascii=False)
        
        logger.info(f"Tags saved for task {task_id}, session {session_id}: {len(tags)} tags")
    
    async def _update_task_status(self, task_id: str) -> None:
        """更新任务状态中的标签生成信息"""
        try:
            tags_data = await self.get_tags(task_id)
            
            # 构建标签生成状态
            tag_generation_status = {
                "total_sessions": tags_data["total_sessions"],
                "sessions": tags_data["sessions"]
            }
            
            # 这里可以扩展task_manager来支持更新tag_generation_status
            # 目前先记录日志
            logger.info(f"Task {task_id} tag generation status updated: {tag_generation_status}")
            
        except Exception as e:
            logger.warning(f"Failed to update task status for {task_id}: {e}")
