import os
import time
import random
import asyncio
import threading
from pathlib import Path
from typing import Dict, Any, List, Optional, Tuple
from concurrent.futures import ThreadPoolExecutor, as_completed
from queue import Queue
import pandas as pd

from selenium import webdriver
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.chrome.options import Options
from selenium_stealth import stealth

from app.core.config import get_config
from app.core.exceptions import DriverError
from app.core.logging import get_logger
from app.utils.file_utils import sanitize_filename, get_file_size_kb, find_similar_pdf_files

logger = get_logger(__name__)


class ProxyRotator:
    """代理轮换器"""
    
    def __init__(self, proxy_servers: List[int]):
        self.proxy_servers = proxy_servers
        self.current_index = 0
        self.lock = threading.Lock()
    
    def get_next_proxy(self) -> int:
        """获取下一个代理服务器端口"""
        with self.lock:
            proxy = self.proxy_servers[self.current_index]
            self.current_index = (self.current_index + 1) % len(self.proxy_servers)
            return proxy
    
    def get_proxy_for_thread(self, thread_id: int) -> int:
        """为指定线程获取固定的代理服务器"""
        return self.proxy_servers[thread_id % len(self.proxy_servers)]


class ThreadSafeWebDriverManager:
    """线程安全的WebDriver管理器"""
    
    def __init__(self, config):
        self.config = config
        self.driver_path = config.scraper.chromedriver_path
        self.proxy_rotator = ProxyRotator(config.scraper.proxy_servers)
    
    def _get_chrome_options(self, proxy_port: int, download_dir: str) -> Options:
        """获取Chrome选项"""
        chrome_options = Options()
        
        # 基础设置
        chrome_options.add_argument("--headless")
        chrome_options.add_argument("--no-sandbox")
        chrome_options.add_argument("--disable-dev-shm-usage")
        chrome_options.add_argument("--disable-gpu")
        chrome_options.add_argument("--disable-web-security")
        chrome_options.add_argument("--disable-features=VizDisplayCompositor")
        
        # 代理设置
        chrome_options.add_argument(f"--proxy-server=127.0.0.1:{proxy_port}")
        
        # 用户代理
        user_agents = [
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:90.0) Gecko/20100101 Firefox/90.0',
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
        ]
        chrome_options.add_argument(f'user-agent={random.choice(user_agents)}')
        
        # 反检测设置
        chrome_options.add_argument('--disable-blink-features=AutomationControlled')
        chrome_options.add_experimental_option("excludeSwitches", ["enable-automation"])
        chrome_options.add_experimental_option('useAutomationExtension', False)
        
        # 下载设置
        prefs = {
            "download.default_directory": os.path.abspath(download_dir),
            "download.prompt_for_download": False,
            "download.directory_upgrade": True,
            "plugins.always_open_pdf_externally": True,
            "profile.default_content_settings.popups": 0,
            "profile.default_content_setting_values.automatic_downloads": 1
        }
        chrome_options.add_experimental_option("prefs", prefs)
        
        return chrome_options
    
    def create_driver(self, thread_id: int, download_dir: str) -> webdriver.Chrome:
        """为指定线程创建WebDriver实例"""
        if not os.path.exists(self.driver_path):
            raise DriverError(f"ChromeDriver not found at: {self.driver_path}")
        
        # 为每个线程分配固定的代理
        proxy_port = self.proxy_rotator.get_proxy_for_thread(thread_id)
        chrome_options = self._get_chrome_options(proxy_port, download_dir)
        service = Service(executable_path=self.driver_path)
        
        try:
            driver = webdriver.Chrome(service=service, options=chrome_options)
            
            # 应用stealth设置
            stealth(driver,
                    languages=["zh-CN", "zh"],
                    vendor="Google Inc.",
                    platform="Win32",
                    webgl_vendor="Intel Inc.",
                    renderer="Intel Iris OpenGL Engine",
                    fix_hairline=True)
            
            # 反检测脚本
            driver.execute_cdp_cmd('Page.addScriptToEvaluateOnNewDocument', {
                'source': "Object.defineProperty(navigator, 'webdriver', {get: () => undefined})"
            })
            
            # 设置超时
            driver.set_page_load_timeout(self.config.scraper.page_load_timeout)
            
            logger.info(f"Thread {thread_id}: Created WebDriver with proxy 127.0.0.1:{proxy_port}")
            return driver
        except Exception as e:
            raise DriverError(f"Thread {thread_id}: Failed to create WebDriver: {e}")


class DownloadTask:
    """下载任务"""
    
    def __init__(self, index: int, title: str, pdf_url: str, pdfs_dir: Path):
        self.index = index
        self.title = title
        self.pdf_url = pdf_url
        self.pdfs_dir = pdfs_dir
        self.retry_count = 0
        self.success = False
        self.error_message = None


class MultiThreadPDFDownloader:
    """多线程PDF下载器"""
    
    def __init__(self):
        self.config = get_config()
        self.driver_manager = ThreadSafeWebDriverManager(self.config)
        self.download_threads = self.config.scraper.download_threads
        self.max_retry_attempts = self.config.scraper.max_retry_attempts
        self.download_timeout = self.config.scraper.download_timeout
        
    def check_pdf_exists(self, title: str, pdfs_dir: Path, min_size_kb: float = 10) -> Tuple[bool, Path]:
        """检查PDF是否已存在且有效"""
        # 首先检查标准文件名
        sanitized_name = sanitize_filename(title) + ".pdf"
        file_path = pdfs_dir / sanitized_name
        
        if file_path.exists():
            file_size = get_file_size_kb(file_path)
            if file_size > min_size_kb:
                return True, file_path
            else:
                logger.warning(f"PDF file '{sanitized_name}' exists but size is abnormal ({file_size:.1f} KB), will re-download")
        
        # 查找相似的文件（包括Chrome重复下载的文件）
        similar_files = find_similar_pdf_files(title, pdfs_dir, min_size_kb)
        if similar_files:
            # 选择最大的文件（通常是最完整的）
            best_file = max(similar_files, key=lambda f: get_file_size_kb(f))
            logger.info(f"Found similar PDF file for '{title}': {best_file.name}")
            
            # 如果找到的文件不是标准文件名，重命名它
            if best_file.name != sanitized_name:
                try:
                    # 删除可能存在的目标文件
                    if file_path.exists():
                        file_path.unlink()
                    
                    # 重命名为标准文件名
                    best_file.rename(file_path)
                    logger.info(f"Renamed '{best_file.name}' to '{sanitized_name}'")
                    
                    # 清理其他重复文件
                    for similar_file in similar_files:
                        if similar_file != best_file and similar_file.exists():
                            try:
                                similar_file.unlink()
                                logger.info(f"Cleaned up duplicate file: {similar_file.name}")
                            except Exception as e:
                                logger.warning(f"Failed to clean up duplicate file {similar_file.name}: {e}")
                                
                except Exception as e:
                    logger.error(f"Failed to rename file {best_file.name} to {sanitized_name}: {e}")
                    return True, best_file  # 即使重命名失败，文件仍然存在
            
            return True, file_path
        
        return False, file_path
    
    def _download_single_pdf(self, task: DownloadTask, thread_id: int, proxy_rotator: ProxyRotator) -> DownloadTask:
        """在单个线程中下载PDF"""
        driver = None
        current_proxy = None
        
        try:
            for attempt in range(self.max_retry_attempts):
                try:
                    # 如果是重试，使用新的代理
                    if attempt > 0:
                        current_proxy = proxy_rotator.get_next_proxy()
                        logger.info(f"Thread {thread_id}: Retry {attempt} for '{task.title}' using new proxy 127.0.0.1:{current_proxy}")
                    
                    # 创建或重新创建WebDriver
                    if driver:
                        driver.quit()
                    
                    driver = self.driver_manager.create_driver(thread_id, str(task.pdfs_dir))
                    
                    logger.info(f"Thread {thread_id}: Attempting to download PDF for '{task.title}' from {task.pdf_url}")
                    
                    # 访问PDF URL
                    driver.get(task.pdf_url)
                    
                    # 等待下载完成
                    time.sleep(random.uniform(3, 8))
                    
                    # 检查是否有新文件下载
                    files_before = set(task.pdfs_dir.glob("*"))
                    time.sleep(2)  # 再等待一下确保下载完成
                    files_after = set(task.pdfs_dir.glob("*"))
                    
                    new_files = files_after - files_before
                    if new_files:
                        # 找到最新的文件
                        latest_file = max(new_files, key=lambda x: x.stat().st_mtime)
                        
                        # 检查文件大小
                        if get_file_size_kb(latest_file) > 10:  # 大于10KB
                            # 重命名文件
                            sanitized_name = sanitize_filename(task.title) + ".pdf"
                            new_path = task.pdfs_dir / sanitized_name
                            
                            # 如果目标文件已存在，先删除
                            if new_path.exists():
                                new_path.unlink()
                            
                            latest_file.rename(new_path)
                            logger.info(f"Thread {thread_id}: Successfully downloaded and renamed to {sanitized_name}")
                            task.success = True
                            break
                        else:
                            logger.warning(f"Thread {thread_id}: Downloaded file too small for '{task.title}'")
                    else:
                        # 检查是否有最近修改的文件
                        recent_files = []
                        current_time = time.time()
                        for file_path in task.pdfs_dir.glob("*.pdf"):
                            if current_time - file_path.stat().st_mtime < 60:  # 1分钟内修改的文件
                                recent_files.append(file_path)
                        
                        if recent_files:
                            # 选择最新的文件
                            latest_file = max(recent_files, key=lambda x: x.stat().st_mtime)
                            if get_file_size_kb(latest_file) > 10:
                                sanitized_name = sanitize_filename(task.title) + ".pdf"
                                new_path = task.pdfs_dir / sanitized_name
                                
                                if new_path != latest_file:
                                    if new_path.exists():
                                        new_path.unlink()
                                    latest_file.rename(new_path)
                                
                                logger.info(f"Thread {thread_id}: Found recent file and renamed to {sanitized_name}")
                                task.success = True
                                break
                        
                        logger.warning(f"Thread {thread_id}: No new file detected for '{task.title}'")
                
                except Exception as e:
                    logger.error(f"Thread {thread_id}: Error downloading '{task.title}' (attempt {attempt + 1}): {e}")
                    task.error_message = str(e)
                    
                    # 短暂等待后重试
                    if attempt < self.max_retry_attempts - 1:
                        time.sleep(random.uniform(2, 5))
            
            if not task.success:
                logger.error(f"Thread {thread_id}: Failed to download '{task.title}' after {self.max_retry_attempts} attempts")
        
        except Exception as e:
            logger.error(f"Thread {thread_id}: Critical error downloading '{task.title}': {e}")
            task.error_message = str(e)
        
        finally:
            if driver:
                try:
                    driver.quit()
                except Exception as e:
                    logger.warning(f"Thread {thread_id}: Error quitting driver: {e}")
        
        return task
    
    async def download_pdfs_batch(self, df: pd.DataFrame, pdfs_dir: Path, progress_callback=None) -> Tuple[int, int]:
        """批量下载PDF文件"""
        # 准备下载任务
        download_tasks = []
        for index, row in df.iterrows():
            pdf_url = row.get('pdf_url')
            title = row.get('title')
            
            if pdf_url and pdf_url != 'N/A' and title:
                # 检查PDF是否已存在
                pdf_exists, _ = self.check_pdf_exists(title, pdfs_dir)
                if not pdf_exists:
                    task = DownloadTask(index, title, pdf_url, pdfs_dir)
                    download_tasks.append(task)
                else:
                    # 标记为已下载
                    df.loc[index, 'download'] = True
                    if progress_callback:
                        await progress_callback(f"Skipped PDF for: {title} (already exists)")
        
        if not download_tasks:
            logger.info("No PDFs need to be downloaded")
            return 0, 0
        
        logger.info(f"Starting batch download of {len(download_tasks)} PDFs using {self.download_threads} threads")
        
        # 创建代理轮换器
        proxy_rotator = ProxyRotator(self.config.scraper.proxy_servers)
        
        # 使用线程池执行下载
        downloaded_count = 0
        failed_count = 0
        
        with ThreadPoolExecutor(max_workers=self.download_threads) as executor:
            # 提交所有任务
            future_to_task = {}
            for i, task in enumerate(download_tasks):
                thread_id = i % self.download_threads
                future = executor.submit(self._download_single_pdf, task, thread_id, proxy_rotator)
                future_to_task[future] = task
            
            # 处理完成的任务
            for future in as_completed(future_to_task):
                task = future_to_task[future]
                try:
                    completed_task = future.result()
                    
                    # 更新DataFrame
                    df.loc[completed_task.index, 'download'] = completed_task.success
                    
                    if completed_task.success:
                        downloaded_count += 1
                        if progress_callback:
                            await progress_callback(f"Downloaded PDF for: {completed_task.title}")
                    else:
                        failed_count += 1
                        if progress_callback:
                            await progress_callback(f"Failed to download PDF for: {completed_task.title}")
                    
                    # 添加随机延迟以避免过于频繁的请求
                    await asyncio.sleep(random.uniform(0.5, 2))
                    
                except Exception as e:
                    logger.error(f"Error processing download task for '{task.title}': {e}")
                    failed_count += 1
                    df.loc[task.index, 'download'] = False
        
        logger.info(f"Batch download completed: {downloaded_count} successful, {failed_count} failed")
        return downloaded_count, failed_count
