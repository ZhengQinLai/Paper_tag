"""
PDF下载器工厂类，根据配置选择不同的下载策略
"""
import os
import time
import asyncio
import threading
from pathlib import Path
from typing import Dict, Any, List, Optional, Tuple, Union
from concurrent.futures import ThreadPoolExecutor, as_completed
from abc import ABC, abstractmethod
import pandas as pd

from selenium import webdriver
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.chrome.options import Options
from selenium_stealth import stealth

from app.core.config import get_config
from app.core.exceptions import DriverError
from app.core.logging import get_logger
from app.utils.file_utils import sanitize_filename, get_file_size_kb

logger = get_logger(__name__)


class BasePDFDownloader(ABC):
    """PDF下载器基类"""
    
    def __init__(self):
        self.config = get_config()
        self.download_threads = self.config.scraper.download_threads
        self.max_retry_attempts = self.config.scraper.max_retry_attempts
        self.download_timeout = self.config.scraper.download_timeout
    
    @abstractmethod
    async def download_pdfs_batch(self, df: pd.DataFrame, pdfs_dir: Path, progress_callback=None) -> Tuple[int, int]:
        """批量下载PDF文件"""
        pass
    
    def check_pdf_exists(self, title: str, pdfs_dir: Path) -> bool:
        """检查PDF是否已存在"""
        sanitized_name = sanitize_filename(title) + ".pdf"
        target_path = pdfs_dir / sanitized_name
        
        if target_path.exists() and get_file_size_kb(target_path) > 10:
            return True
        
        return False
    
    def _create_base_driver(self, proxy_port: int, download_dir: str, user_data_dir: str = None) -> webdriver.Chrome:
        """创建基础WebDriver配置"""
        chrome_options = Options()
        
        # 基础设置
        chrome_options.add_argument("--headless")
        chrome_options.add_argument("--no-sandbox")
        chrome_options.add_argument("--disable-dev-shm-usage")
        chrome_options.add_argument("--disable-gpu")
        chrome_options.add_argument("--disable-web-security")
        
        # 代理设置
        chrome_options.add_argument(f"--proxy-server=127.0.0.1:{proxy_port}")
        
        # 用户数据目录（用于线程隔离）
        if user_data_dir:
            chrome_options.add_argument(f"--user-data-dir={user_data_dir}")
        
        # 下载设置
        abs_download_dir = os.path.abspath(download_dir)
        prefs = {
            "download.default_directory": abs_download_dir,
            "download.prompt_for_download": False,
            "download.directory_upgrade": True,
            "plugins.always_open_pdf_externally": True,
            "profile.default_content_settings.popups": 0,
            "profile.default_content_setting_values.automatic_downloads": 1,
            "safebrowsing.enabled": False,
            "safebrowsing.disable_download_protection": True
        }
        chrome_options.add_experimental_option("prefs", prefs)
        
        # 反检测设置
        chrome_options.add_argument('--disable-blink-features=AutomationControlled')
        chrome_options.add_experimental_option("excludeSwitches", ["enable-automation"])
        chrome_options.add_experimental_option('useAutomationExtension', False)
        
        service = Service(executable_path=self.config.scraper.chromedriver_path)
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
        
        driver.set_page_load_timeout(self.config.scraper.page_load_timeout)
        
        return driver


class CDPDownloadMonitor:
    """Chrome DevTools Protocol下载监控器"""
    
    def __init__(self, driver: webdriver.Chrome):
        self.driver = driver
        self.downloads = {}
        self.download_completed = threading.Event()
        
    def enable_download_monitoring(self):
        """启用下载监控"""
        try:
            self.driver.execute_cdp_cmd('Page.enable', {})
            self.driver.execute_cdp_cmd('Browser.setDownloadBehavior', {
                'behavior': 'allow',
                'downloadPath': ''
            })
            logger.debug("CDP download monitoring enabled")
        except Exception as e:
            logger.warning(f"Failed to enable CDP monitoring: {e}")
    
    def start_download_and_wait(self, url: str, timeout: int = 30) -> Optional[Dict]:
        """开始下载并等待完成"""
        downloads_before = self._get_downloads_info()
        
        # 开始下载
        self.driver.get(url)
        
        # 等待下载完成
        start_time = time.time()
        while time.time() - start_time < timeout:
            try:
                downloads_after = self._get_downloads_info()
                
                # 查找新的下载
                new_downloads = []
                for download in downloads_after:
                    if download not in downloads_before:
                        new_downloads.append(download)
                
                if new_downloads:
                    download_info = new_downloads[-1]
                    if self._is_download_complete(download_info):
                        return download_info
                
                time.sleep(0.5)
                
            except Exception as e:
                logger.warning(f"Error checking download status: {e}")
                time.sleep(1)
        
        return None
    
    def _get_downloads_info(self) -> List[Dict]:
        """获取下载信息"""
        try:
            result = self.driver.execute_cdp_cmd('Page.getDownloadHistory', {})
            return result.get('downloads', [])
        except Exception:
            return []
    
    def _is_download_complete(self, download_info: Dict) -> bool:
        """检查下载是否完成"""
        if not download_info:
            return False
        
        state = download_info.get('state', '').lower()
        return state in ['completed', 'complete']


class SimpleDownloadMonitor:
    """简单文件系统下载监控器"""
    
    def __init__(self, download_dir: Path):
        self.download_dir = Path(download_dir)
        self.download_dir.mkdir(exist_ok=True)
    
    def wait_for_download(self, timeout: int = 30) -> Optional[Path]:
        """等待下载完成并返回下载的文件"""
        start_time = time.time()
        initial_files = set(self.download_dir.glob("*"))
        
        while time.time() - start_time < timeout:
            current_files = set(self.download_dir.glob("*"))
            new_files = current_files - initial_files
            
            if new_files:
                for file_path in new_files:
                    if (not file_path.name.endswith(('.crdownload', '.tmp', '.part')) and
                        file_path.name.lower().endswith('.pdf') and
                        self._is_file_stable(file_path)):
                        return file_path
            
            time.sleep(0.5)
        
        return None
    
    def _is_file_stable(self, file_path: Path, check_duration: float = 2.0) -> bool:
        """检查文件大小是否稳定"""
        if not file_path.exists():
            return False
        
        initial_size = file_path.stat().st_size
        if initial_size == 0:
            return False
        
        time.sleep(check_duration)
        
        if not file_path.exists():
            return False
        
        final_size = file_path.stat().st_size
        return initial_size == final_size and final_size > 0


class ThreadSafeDownloadMonitor:
    """线程安全的下载监控器"""
    
    def __init__(self, thread_id: int, download_dir: Path):
        self.thread_id = thread_id
        self.download_dir = Path(download_dir)
        self.download_dir.mkdir(exist_ok=True)
        
    def wait_for_new_file(self, timeout: int = 30) -> Optional[Path]:
        """等待新文件出现并下载完成"""
        start_time = time.time()
        initial_files = self._get_current_files()
        
        while time.time() - start_time < timeout:
            current_files = self._get_current_files()
            new_files = current_files - initial_files
            
            if new_files:
                for file_path in new_files:
                    if self._is_valid_pdf(file_path) and self._is_download_complete(file_path):
                        return file_path
            
            time.sleep(0.5)
        
        return None
    
    def _get_current_files(self) -> set:
        """获取当前目录中的所有文件"""
        try:
            return set(self.download_dir.glob("*"))
        except Exception:
            return set()
    
    def _is_valid_pdf(self, file_path: Path) -> bool:
        """检查是否是有效的PDF文件"""
        if not file_path.exists():
            return False
        
        if file_path.name.endswith(('.crdownload', '.tmp', '.part', '.download')):
            return False
        
        if not file_path.name.lower().endswith('.pdf'):
            return False
        
        if get_file_size_kb(file_path) <= 10:
            return False
        
        return True
    
    def _is_download_complete(self, file_path: Path, stability_check_duration: float = 2.0) -> bool:
        """检查文件下载是否完成"""
        if not file_path.exists():
            return False
        
        try:
            initial_size = file_path.stat().st_size
            if initial_size == 0:
                return False
            
            time.sleep(stability_check_duration)
            
            if not file_path.exists():
                return False
            
            final_size = file_path.stat().st_size
            return initial_size == final_size and final_size > 0
            
        except Exception:
            return False


class CDPPDFDownloader(BasePDFDownloader):
    """使用CDP监控的PDF下载器"""
    
    def _download_single_pdf(self, title: str, pdf_url: str, pdfs_dir: Path, thread_id: int) -> Tuple[bool, str]:
        """使用CDP监控下载单个PDF"""
        driver = None
        temp_download_dir = None
        
        try:
            temp_download_dir = pdfs_dir / f"temp_cdp_{thread_id}"
            temp_download_dir.mkdir(exist_ok=True)
            
            proxy_servers = self.config.scraper.proxy_servers
            proxy_port = proxy_servers[thread_id % len(proxy_servers)]
            
            driver = self._create_base_driver(proxy_port, str(temp_download_dir))
            
            monitor = CDPDownloadMonitor(driver)
            monitor.enable_download_monitoring()
            
            logger.info(f"Thread {thread_id}: Starting CDP download for '{title}'")
            
            download_info = monitor.start_download_and_wait(pdf_url, self.download_timeout)
            
            if download_info:
                downloaded_files = list(temp_download_dir.glob("*.pdf"))
                
                if downloaded_files:
                    latest_file = max(downloaded_files, key=lambda x: x.stat().st_mtime)
                    
                    if get_file_size_kb(latest_file) > 10:
                        sanitized_name = sanitize_filename(title) + ".pdf"
                        target_path = pdfs_dir / sanitized_name
                        
                        if target_path.exists():
                            target_path.unlink()
                        
                        latest_file.rename(target_path)
                        
                        logger.info(f"Thread {thread_id}: CDP download successful: {sanitized_name}")
                        return True, f"Downloaded as {sanitized_name}"
                    else:
                        return False, "Downloaded file too small"
                else:
                    return False, "No PDF file found"
            else:
                return False, "CDP download timeout"
                
        except Exception as e:
            logger.error(f"Thread {thread_id}: CDP download error: {e}")
            return False, str(e)
        
        finally:
            if driver:
                try:
                    driver.quit()
                except Exception as e:
                    logger.warning(f"Thread {thread_id}: Error quitting driver: {e}")
            
            if temp_download_dir and temp_download_dir.exists():
                try:
                    for file in temp_download_dir.glob("*"):
                        file.unlink()
                    temp_download_dir.rmdir()
                except Exception as e:
                    logger.warning(f"Thread {thread_id}: Error cleaning temp directory: {e}")
    
    async def download_pdfs_batch(self, df: pd.DataFrame, pdfs_dir: Path, progress_callback=None) -> Tuple[int, int]:
        """批量下载PDF文件"""
        pdfs_dir.mkdir(parents=True, exist_ok=True)
        
        download_tasks = []
        for index, row in df.iterrows():
            pdf_url = row.get('pdf_url')
            title = row.get('title')
            
            if pdf_url and pdf_url != 'N/A' and title:
                if not self.check_pdf_exists(title, pdfs_dir):
                    download_tasks.append((index, title, pdf_url))
                else:
                    df.loc[index, 'download'] = True
                    if progress_callback:
                        await progress_callback(f"跳过: {title} (已存在)")
        
        if not download_tasks:
            logger.info("没有需要下载的PDF文件")
            return 0, 0
        
        logger.info(f"开始CDP批量下载 {len(download_tasks)} 个PDF文件")
        
        downloaded_count = 0
        failed_count = 0
        
        with ThreadPoolExecutor(max_workers=self.download_threads) as executor:
            future_to_task = {}
            for i, (index, title, pdf_url) in enumerate(download_tasks):
                thread_id = i
                future = executor.submit(
                    self._download_single_pdf, 
                    title, pdf_url, pdfs_dir, thread_id
                )
                future_to_task[future] = (index, title)
            
            for future in as_completed(future_to_task):
                index, title = future_to_task[future]
                try:
                    success, message = future.result()
                    
                    df.loc[index, 'download'] = success
                    
                    if success:
                        downloaded_count += 1
                        if progress_callback:
                            await progress_callback(f"已下载: {title}")
                    else:
                        failed_count += 1
                        if progress_callback:
                            await progress_callback(f"下载失败: {title} - {message}")
                    
                    await asyncio.sleep(0.5)
                    
                except Exception as e:
                    logger.error(f"处理下载任务时出错 '{title}': {e}")
                    failed_count += 1
                    df.loc[index, 'download'] = False
        
        logger.info(f"CDP批量下载完成: {downloaded_count} 成功, {failed_count} 失败")
        return downloaded_count, failed_count


class SimplePDFDownloader(BasePDFDownloader):
    """使用简单文件系统监控的PDF下载器"""
    
    def _download_single_pdf(self, title: str, pdf_url: str, pdfs_dir: Path, thread_id: int) -> Tuple[bool, str]:
        """使用简单监控下载单个PDF"""
        driver = None
        
        try:
            proxy_servers = self.config.scraper.proxy_servers
            proxy_port = proxy_servers[thread_id % len(proxy_servers)]
            
            driver = self._create_base_driver(proxy_port, str(pdfs_dir))
            
            monitor = SimpleDownloadMonitor(pdfs_dir)
            
            logger.info(f"Thread {thread_id}: Starting simple download for '{title}'")
            
            driver.get(pdf_url)
            
            downloaded_file = monitor.wait_for_download(self.download_timeout)
            
            if downloaded_file:
                sanitized_name = sanitize_filename(title) + ".pdf"
                target_path = pdfs_dir / sanitized_name
                
                if target_path != downloaded_file:
                    if target_path.exists():
                        target_path.unlink()
                    downloaded_file.rename(target_path)
                
                logger.info(f"Thread {thread_id}: Simple download successful: {sanitized_name}")
                return True, f"Downloaded as {sanitized_name}"
            else:
                return False, "Simple download timeout"
                
        except Exception as e:
            logger.error(f"Thread {thread_id}: Simple download error: {e}")
            return False, str(e)
        
        finally:
            if driver:
                try:
                    driver.quit()
                except Exception as e:
                    logger.warning(f"Thread {thread_id}: Error quitting driver: {e}")
    
    async def download_pdfs_batch(self, df: pd.DataFrame, pdfs_dir: Path, progress_callback=None) -> Tuple[int, int]:
        """批量下载PDF文件"""
        pdfs_dir.mkdir(parents=True, exist_ok=True)
        
        download_tasks = []
        for index, row in df.iterrows():
            pdf_url = row.get('pdf_url')
            title = row.get('title')
            
            if pdf_url and pdf_url != 'N/A' and title:
                if not self.check_pdf_exists(title, pdfs_dir):
                    download_tasks.append((index, title, pdf_url))
                else:
                    df.loc[index, 'download'] = True
                    if progress_callback:
                        await progress_callback(f"跳过: {title} (已存在)")
        
        if not download_tasks:
            logger.info("没有需要下载的PDF文件")
            return 0, 0
        
        logger.info(f"开始简单批量下载 {len(download_tasks)} 个PDF文件")
        
        downloaded_count = 0
        failed_count = 0
        
        # 简单方案建议使用较少的并发数
        max_workers = min(self.download_threads, 2)
        
        with ThreadPoolExecutor(max_workers=max_workers) as executor:
            future_to_task = {}
            for i, (index, title, pdf_url) in enumerate(download_tasks):
                thread_id = i
                future = executor.submit(
                    self._download_single_pdf, 
                    title, pdf_url, pdfs_dir, thread_id
                )
                future_to_task[future] = (index, title)
            
            for future in as_completed(future_to_task):
                index, title = future_to_task[future]
                try:
                    success, message = future.result()
                    
                    df.loc[index, 'download'] = success
                    
                    if success:
                        downloaded_count += 1
                        if progress_callback:
                            await progress_callback(f"已下载: {title}")
                    else:
                        failed_count += 1
                        if progress_callback:
                            await progress_callback(f"下载失败: {title} - {message}")
                    
                    await asyncio.sleep(1)  # 简单方案使用更长的延迟
                    
                except Exception as e:
                    logger.error(f"处理下载任务时出错 '{title}': {e}")
                    failed_count += 1
                    df.loc[index, 'download'] = False
        
        logger.info(f"简单批量下载完成: {downloaded_count} 成功, {failed_count} 失败")
        return downloaded_count, failed_count


class ThreadSafePDFDownloader(BasePDFDownloader):
    """使用线程隔离的PDF下载器"""
    
    def _download_single_pdf(self, title: str, pdf_url: str, pdfs_dir: Path, thread_id: int) -> Tuple[bool, str]:
        """在隔离环境中下载单个PDF"""
        driver = None
        temp_download_dir = None
        
        try:
            temp_download_dir = pdfs_dir.parent / f"temp_downloads" / f"thread_{thread_id}_{int(time.time())}"
            temp_download_dir.mkdir(parents=True, exist_ok=True)
            
            monitor = ThreadSafeDownloadMonitor(thread_id, temp_download_dir)
            
            proxy_servers = self.config.scraper.proxy_servers
            proxy_port = proxy_servers[thread_id % len(proxy_servers)]
            
            user_data_dir = str(temp_download_dir / f"chrome_profile_{thread_id}")
            driver = self._create_base_driver(proxy_port, str(temp_download_dir), user_data_dir)
            
            logger.info(f"Thread {thread_id}: Starting thread-safe download for '{title}'")
            
            driver.get(pdf_url)
            
            downloaded_file = monitor.wait_for_new_file(self.download_timeout)
            
            if downloaded_file:
                sanitized_name = sanitize_filename(title) + ".pdf"
                target_path = pdfs_dir / sanitized_name
                
                if target_path.exists():
                    target_path.unlink()
                
                downloaded_file.rename(target_path)
                
                logger.info(f"Thread {thread_id}: Thread-safe download successful: {sanitized_name}")
                return True, f"Downloaded as {sanitized_name}"
            else:
                return False, "Thread-safe download timeout"
                
        except Exception as e:
            logger.error(f"Thread {thread_id}: Thread-safe download error: {e}")
            return False, str(e)
        
        finally:
            if driver:
                try:
                    driver.quit()
                except Exception as e:
                    logger.warning(f"Thread {thread_id}: Error quitting driver: {e}")
            
            if temp_download_dir and temp_download_dir.exists():
                try:
                    for file_path in temp_download_dir.rglob("*"):
                        if file_path.is_file():
                            file_path.unlink()
                    
                    for dir_path in sorted(temp_download_dir.rglob("*"), key=lambda x: len(str(x)), reverse=True):
                        if dir_path.is_dir():
                            dir_path.rmdir()
                    
                    temp_download_dir.rmdir()
                except Exception as e:
                    logger.warning(f"Thread {thread_id}: Error cleaning temp directory: {e}")
    
    async def download_pdfs_batch(self, df: pd.DataFrame, pdfs_dir: Path, progress_callback=None) -> Tuple[int, int]:
        """批量下载PDF文件"""
        pdfs_dir.mkdir(parents=True, exist_ok=True)
        
        download_tasks = []
        for index, row in df.iterrows():
            pdf_url = row.get('pdf_url')
            title = row.get('title')
            
            if pdf_url and pdf_url != 'N/A' and title:
                if not self.check_pdf_exists(title, pdfs_dir):
                    download_tasks.append((index, title, pdf_url))
                else:
                    df.loc[index, 'download'] = True
                    if progress_callback:
                        await progress_callback(f"跳过: {title} (已存在)")
        
        if not download_tasks:
            logger.info("没有需要下载的PDF文件")
            return 0, 0
        
        logger.info(f"开始线程安全批量下载 {len(download_tasks)} 个PDF文件")
        
        downloaded_count = 0
        failed_count = 0
        
        with ThreadPoolExecutor(max_workers=self.download_threads) as executor:
            future_to_task = {}
            for i, (index, title, pdf_url) in enumerate(download_tasks):
                thread_id = i
                future = executor.submit(
                    self._download_single_pdf, 
                    title, pdf_url, pdfs_dir, thread_id
                )
                future_to_task[future] = (index, title)
            
            for future in as_completed(future_to_task):
                index, title = future_to_task[future]
                try:
                    success, message = future.result()
                    
                    df.loc[index, 'download'] = success
                    
                    if success:
                        downloaded_count += 1
                        if progress_callback:
                            await progress_callback(f"已下载: {title}")
                    else:
                        failed_count += 1
                        if progress_callback:
                            await progress_callback(f"下载失败: {title} - {message}")
                    
                    await asyncio.sleep(0.5)
                    
                except Exception as e:
                    logger.error(f"处理下载任务时出错 '{title}': {e}")
                    failed_count += 1
                    df.loc[index, 'download'] = False
        
        logger.info(f"线程安全批量下载完成: {downloaded_count} 成功, {failed_count} 失败")
        return downloaded_count, failed_count


class PDFDownloaderFactory:
    """PDF下载器工厂类"""
    
    @staticmethod
    def create_downloader(strategy: str = None) -> BasePDFDownloader:
        """根据策略创建下载器"""
        config = get_config()
        
        if strategy is None:
            strategy = getattr(config.scraper, 'download_strategy', 'thread_safe')
        
        strategy = strategy.lower()
        
        if strategy == 'cdp':
            logger.info("使用CDP下载策略")
            return CDPPDFDownloader()
        elif strategy == 'simple':
            logger.info("使用简单下载策略")
            return SimplePDFDownloader()
        elif strategy == 'thread_safe':
            logger.info("使用线程安全下载策略")
            return ThreadSafePDFDownloader()
        else:
            logger.warning(f"未知的下载策略: {strategy}，使用默认的线程安全策略")
            return ThreadSafePDFDownloader()
    
    @staticmethod
    def get_available_strategies() -> List[str]:
        """获取可用的下载策略列表"""
        return ['cdp', 'simple', 'thread_safe']
