import os
import time
import random
import asyncio
import pandas as pd
from pathlib import Path
from typing import Dict, Any, List, Callable, Optional, Tuple
from contextlib import contextmanager

from selenium import webdriver
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.common.by import By
from selenium.webdriver.chrome.options import Options
from selenium.common.exceptions import NoSuchElementException, TimeoutException
from selenium_stealth import stealth

from app.core.config import get_config
from app.core.exceptions import ScrapingError, CaptchaError, DriverError
from app.core.logging import get_logger
from app.services.task_manager import task_manager
from app.utils.file_utils import sanitize_filename, get_file_size_kb, find_similar_pdf_files

logger = get_logger(__name__)


class WebDriverManager:
    """WebDriver管理器"""
    
    def __init__(self, config):
        self.config = config
        self.driver_path = config.scraper.chromedriver_path
    
    def _get_chrome_options(self, headless: bool = False, download_dir: str = None, proxy_port: int = None) -> Options:
        """获取Chrome选项"""
        chrome_options = Options()
        
        # 基础设置
        if headless:
            chrome_options.add_argument("--headless")
        chrome_options.add_argument("--no-sandbox")
        chrome_options.add_argument("--disable-dev-shm-usage")
        
        # 代理设置
        if proxy_port is None:
            # 默认使用学术爬虫的代理
            proxy_port = self.config.scraper.proxy_servers[self.config.scraper.scholar_proxy_index]
        chrome_options.add_argument(f"--proxy-server=127.0.0.1:{proxy_port}")
        logger.info(f"Using proxy: 127.0.0.1:{proxy_port}")
        
        # 用户代理
        user_agents = [
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:90.0) Gecko/20100101 Firefox/90.0',
        ]
        chrome_options.add_argument(f'user-agent={random.choice(user_agents)}')
        
        # 反检测设置
        chrome_options.add_argument('--disable-blink-features=AutomationControlled')
        chrome_options.add_experimental_option("excludeSwitches", ["enable-automation"])
        chrome_options.add_experimental_option('useAutomationExtension', False)
        
        # 下载设置
        if download_dir:
            prefs = {
                "download.default_directory": os.path.abspath(download_dir),
                "download.prompt_for_download": False,
                "download.directory_upgrade": True,
                "plugins.always_open_pdf_externally": True
            }
            chrome_options.add_experimental_option("prefs", prefs)
        
        return chrome_options
    
    def create_driver(self, headless: bool = False, download_dir: str = None) -> webdriver.Chrome:
        """创建WebDriver实例"""
        if not os.path.exists(self.driver_path):
            raise DriverError(f"ChromeDriver not found at: {self.driver_path}")
        
        chrome_options = self._get_chrome_options(headless, download_dir)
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
            
            return driver
        except Exception as e:
            raise DriverError(f"Failed to create WebDriver: {e}")


class CaptchaHandler:
    """验证码处理器"""
    
    @staticmethod
    def is_captcha_page(driver: webdriver.Chrome) -> bool:
        """检查是否为验证码页面"""
        try:
            driver.find_element(By.ID, 'gs_captcha_f')
            logger.warning("CAPTCHA page detected by element ID 'gs_captcha_f'.")
            return True
        except NoSuchElementException:
            try:
                driver.find_element(By.CLASS_NAME, 'g-recaptcha')
                logger.warning("CAPTCHA page detected by class name 'g-recaptcha'.")
                return True
            except NoSuchElementException:
                title = driver.title.lower()
                if "please show you're not a robot" in title or "unusual traffic" in title:
                    logger.warning(f"CAPTCHA page detected by title: '{driver.title}'.")
                    return True
        return False
    
    def handle_captcha(self, driver: webdriver.Chrome, url: str, driver_manager: WebDriverManager, headless: bool) -> Tuple[webdriver.Chrome, bool]:
        """处理验证码"""
        driver.get(url)
        
        while self.is_captcha_page(driver):
            if headless:
                logger.info("Headless mode: CAPTCHA detected. Restarting driver in headed mode for manual intervention.")
                driver.quit()
                driver = driver_manager.create_driver(headless=False)
                headless = False
                driver.get(url)
            else:
                logger.info("Headed mode: CAPTCHA detected. Please solve the CAPTCHA manually. Checking again in 20 seconds.")
                time.sleep(20)
                try:
                    _ = driver.title  # 检查浏览器是否还活着
                except Exception:
                    raise CaptchaError("Browser window was closed during manual CAPTCHA solving.")
        
        return driver, headless


class ScholarScraper:
    """Google Scholar爬虫"""
    
    def __init__(self):
        self.config = get_config()
        self.driver_manager = WebDriverManager(self.config)
        self.captcha_handler = CaptchaHandler()
    
    def find_citation_page_url(self, driver: webdriver.Chrome, article_title: str, headless: bool) -> Tuple[webdriver.Chrome, str, bool, Dict[str, str]]:
        """查找引用页面URL并提取主论文信息"""
        import urllib.parse
        
        search_url = f"https://scholar.google.com/scholar?q={urllib.parse.quote(article_title)}"
        logger.info(f"Searching for article: '{article_title}' at URL: {search_url}")
        
        driver, headless = self.captcha_handler.handle_captcha(driver, search_url, self.driver_manager, headless)
        
        time.sleep(random.uniform(3, 6))
        
        # 调试：记录页面标题和URL
        logger.info(f"Current page title: {driver.title}")
        logger.info(f"Current page URL: {driver.current_url}")
        
        # 检查页面是否加载成功
        if "scholar.google.com" not in driver.current_url:
            raise ScrapingError(f"Failed to load Google Scholar page. Current URL: {driver.current_url}")
        
        # 尝试多种CSS选择器来查找搜索结果
        result_selectors = [
            'div.gs_r.gs_scl',  # 原始选择器
            'div.gs_r',         # 更通用的选择器
            '[data-lid]',       # 基于data属性的选择器
            '.gs_rt'            # 标题选择器
        ]
        
        first_result = None
        for selector in result_selectors:
            try:
                results = driver.find_elements(By.CSS_SELECTOR, selector)
                if results:
                    first_result = results[0]
                    logger.info(f"Found {len(results)} results using selector: {selector}")
                    break
            except Exception as e:
                logger.debug(f"Selector {selector} failed: {e}")
                continue
        
        if not first_result:
            # 保存页面源码用于调试
            page_source = driver.page_source
            logger.error(f"No search results found. Page source length: {len(page_source)}")
            
            # 检查是否有"No results found"或类似的消息
            if "did not match any articles" in page_source.lower() or "no results" in page_source.lower():
                raise ScrapingError(f"No search results found for article: '{article_title}'. The article may not exist in Google Scholar.")
            
            # 检查是否被阻止
            if "blocked" in page_source.lower() or "unusual traffic" in page_source.lower():
                raise ScrapingError("Google Scholar has blocked this request due to unusual traffic.")
            
            raise ScrapingError(f"Could not find any search results for article: '{article_title}'. Page title: {driver.title}")
        
        # 提取主论文信息
        main_paper_info = {'title': article_title, 'url': 'N/A', 'pdf_url': 'N/A'}
        
        try:
            # 提取主论文的标题和链接
            ri_container = first_result.find_element(By.CSS_SELECTOR, 'div.gs_ri')
            title_element = ri_container.find_element(By.CSS_SELECTOR, 'h3.gs_rt a')
            main_paper_info['title'] = title_element.text
            main_paper_info['url'] = title_element.get_attribute('href')
            logger.info(f"Found main paper: {main_paper_info['title']}")
        except NoSuchElementException:
            logger.warning("Could not extract main paper title and URL")
        
        try:
            # 提取主论文的PDF链接
            ggs_container = first_result.find_element(By.CSS_SELECTOR, 'div.gs_ggs')
            pdf_element = ggs_container.find_element(By.CSS_SELECTOR, 'a')
            main_paper_info['pdf_url'] = pdf_element.get_attribute('href')
            logger.info(f"Found main paper PDF: {main_paper_info['pdf_url']}")
        except NoSuchElementException:
            logger.info("No PDF link found for main paper")
        
        # 查找"Cited by"链接
        citation_selectors = [
            'a[href*="cites="]',  # 基于href属性
            'a:contains("Cited by")',  # 包含文本
            '.gs_fl a'  # 在footer links中查找
        ]
        
        citation_link_element = None
        for selector in citation_selectors:
            try:
                if selector == 'a:contains("Cited by")':
                    # 使用XPath查找包含"Cited by"文本的链接
                    citation_elements = driver.find_elements(By.XPATH, "//a[contains(text(), 'Cited by')]")
                    if citation_elements:
                        citation_link_element = citation_elements[0]
                        break
                else:
                    citation_elements = first_result.find_elements(By.CSS_SELECTOR, selector)
                    for elem in citation_elements:
                        if "cited by" in elem.text.lower() or "cites=" in elem.get_attribute('href'):
                            citation_link_element = elem
                            break
                    if citation_link_element:
                        break
            except Exception as e:
                logger.debug(f"Citation selector {selector} failed: {e}")
                continue
        
        if not citation_link_element:
            # 尝试在整个页面中查找
            try:
                citation_link_element = driver.find_element(By.PARTIAL_LINK_TEXT, 'Cited by')
            except NoSuchElementException:
                # 最后的尝试：使用XPath
                try:
                    citation_link_element = driver.find_element(By.XPATH, "//a[contains(@href, 'cites=')]")
                except NoSuchElementException:
                    raise ScrapingError(f"Could not find the 'Cited by' link for article: '{article_title}'. The article may not have any citations yet.")
        
        citations_url = citation_link_element.get_attribute('href')
        logger.info(f"Found citations link: {citations_url}")
        return driver, citations_url, headless, main_paper_info
    
    def scrape_citation_page(self, driver: webdriver.Chrome, page_url: str, headless: bool, callback: Callable) -> Tuple[webdriver.Chrome, bool, int]:
        """爬取单个引用页面"""
        driver, headless = self.captcha_handler.handle_captcha(driver, page_url, self.driver_manager, headless)
        time.sleep(random.uniform(2, 5))
        
        results = driver.find_elements(By.CSS_SELECTOR, 'div.gs_r.gs_scl')
        if not results:
            return driver, headless, 0
        
        page_papers_count = 0
        for result in results:
            paper_data = {'title': 'N/A', 'url': 'N/A', 'pdf_url': 'N/A'}
            
            try:
                ri_container = result.find_element(By.CSS_SELECTOR, 'div.gs_ri')
                title_element = ri_container.find_element(By.CSS_SELECTOR, 'h3.gs_rt a')
                paper_data['title'] = title_element.text
                paper_data['url'] = title_element.get_attribute('href')
            except NoSuchElementException:
                continue
            
            try:
                ggs_container = result.find_element(By.CSS_SELECTOR, 'div.gs_ggs')
                pdf_element = ggs_container.find_element(By.CSS_SELECTOR, 'a')
                paper_data['pdf_url'] = pdf_element.get_attribute('href')
            except NoSuchElementException:
                pass
            
            callback(paper_data)
            page_papers_count += 1
        
        return driver, headless, page_papers_count
    
    def get_citation_links(self, driver: webdriver.Chrome, base_url: str, headless: bool, callback: Callable) -> Tuple[webdriver.Chrome, bool]:
        """获取所有引用链接"""
        start_index = 0
        
        while True:
            paginated_url = f"{base_url}&start={start_index}"
            logger.info(f"Scraping page: {paginated_url}")
            
            driver, headless, page_papers_count = self.scrape_citation_page(driver, paginated_url, headless, callback)
            
            if page_papers_count == 0:
                logger.info("No more results found. Ending scrape.")
                break
            
            if page_papers_count < 10:
                logger.info("Fewer than 10 results on this page, assuming it's the last one.")
                break
            
            start_index += 10
        
        return driver, headless


class PDFDownloader:
    """PDF下载器"""
    
    def __init__(self):
        self.config = get_config()
        self.driver_manager = WebDriverManager(self.config)
    
    def check_pdf_exists(self, title: str, pdfs_dir: Path, min_size_kb: float = 10) -> Tuple[bool, Path]:
        """检查PDF是否已存在且有效"""
        sanitized_name = sanitize_filename(title) + ".pdf"
        file_path = pdfs_dir / sanitized_name
        
        if file_path.exists():
            file_size = get_file_size_kb(file_path)
            if file_size > min_size_kb:
                return True, file_path
            else:
                logger.warning(f"PDF file '{sanitized_name}' exists but size is abnormal ({file_size:.1f} KB), will re-download")
                return False, file_path
        
        return False, file_path
    
    def download_pdf(self, driver: webdriver.Chrome, pdf_url: str, title: str, pdfs_dir: Path) -> bool:
        """下载单个PDF"""
        try:
            logger.info(f"Attempting to download PDF for '{title}' from {pdf_url}")
            driver.get(pdf_url)
            time.sleep(random.uniform(5, 10))
            
            # 检查是否有新文件下载
            files = sorted([f for f in pdfs_dir.glob("*")], key=lambda x: x.stat().st_mtime)
            if files:
                latest_file = files[-1]
                # 检查文件是否是最近创建的
                if time.time() - latest_file.stat().st_mtime < 30:
                    # 重命名文件
                    sanitized_name = sanitize_filename(title) + ".pdf"
                    new_path = pdfs_dir / sanitized_name
                    latest_file.rename(new_path)
                    logger.info(f"Successfully downloaded and renamed to {sanitized_name}")
                    return True
                else:
                    logger.warning(f"Download failed for '{title}': No new file detected.")
                    return False
            else:
                logger.warning(f"Download failed for '{title}': No files in directory.")
                return False
        
        except Exception as e:
            logger.error(f"An error occurred during PDF download for '{title}': {e}")
            return False


class ScraperService:
    """爬虫服务"""
    
    def __init__(self):
        self.config = get_config()
        self.driver_manager = WebDriverManager(self.config)
        self.scholar_scraper = ScholarScraper()
        self.pdf_downloader = PDFDownloader()
    
    async def check_task_completeness(self, task_id: str, article_title: str) -> Dict[str, Any]:
        """检查任务完整性"""
        task_dir = task_manager.get_task_dir(task_id)
        metadata_file = task_dir / "metadata.csv"
        pdfs_dir = task_dir / "pdfs"
        
        driver = None
        try:
            driver = self.driver_manager.create_driver(headless=self.config.scraper.headless)
            
            # 查找引用页面URL
            driver, citations_url, headless, _ = self.scholar_scraper.find_citation_page_url(
                driver, article_title, self.config.scraper.headless
            )
            
            # 检查元数据完整性
            metadata_result = await self._check_metadata_completeness(metadata_file, driver, citations_url, headless)
            
            # 检查PDF下载完整性
            existing_pdf_count = self._get_existing_pdf_count(pdfs_dir)
            
            if metadata_result['is_complete']:
                if metadata_file.exists():
                    df = pd.read_csv(metadata_file)
                    available_pdfs = len(df[df['pdf_url'] != 'N/A'])
                    pdf_completeness_ratio = existing_pdf_count / available_pdfs if available_pdfs > 0 else 1.0
                    
                    if pdf_completeness_ratio >= 0.8:  # 80%的PDF下载完成即认为完整
                        return {
                            'is_complete': True,
                            'message': f"任务完整：元数据 {metadata_result['existing_count']}/{metadata_result['estimated_total']}, PDF {existing_pdf_count}/{available_pdfs}"
                        }
                    else:
                        return {
                            'is_complete': False,
                            'message': f"PDF下载不完整：{existing_pdf_count}/{available_pdfs} ({pdf_completeness_ratio:.1%})"
                        }
            
            return {
                'is_complete': False,
                'message': metadata_result['message']
            }
        
        except Exception as e:
            return {
                'is_complete': False,
                'message': f"检查任务完整性时出错: {e}"
            }
        finally:
            if driver:
                try:
                    driver.quit()
                except:
                    pass
    
    async def _check_metadata_completeness(self, metadata_file: Path, driver: webdriver.Chrome, 
                                         citations_url: str, headless: bool, tolerance: float = 0.9) -> Dict[str, Any]:
        """检查元数据完整性"""
        result = {
            'is_complete': False,
            'existing_count': 0,
            'estimated_total': 0,
            'message': ''
        }
        
        if not metadata_file.exists():
            result['message'] = "元数据文件不存在，需要重新爬取"
            return result
        
        try:
            df = pd.read_csv(metadata_file)
            existing_count = len(df)
            result['existing_count'] = existing_count
            
            # 估算总引用数
            estimated_total = await self._estimate_total_citations(driver, citations_url, headless)
            result['estimated_total'] = estimated_total
            
            if estimated_total == 0:
                result['message'] = "无法估算总引用数，将重新爬取"
                return result
            
            completeness_ratio = existing_count / estimated_total
            if completeness_ratio >= tolerance:
                result['is_complete'] = True
                result['message'] = f"元数据已完整 ({existing_count}/{estimated_total}, {completeness_ratio:.1%})"
            else:
                result['message'] = f"元数据不完整 ({existing_count}/{estimated_total}, {completeness_ratio:.1%})，需要重新爬取"
            
            return result
        
        except Exception as e:
            result['message'] = f"检查元数据完整性时出错: {e}"
            return result
    
    async def _estimate_total_citations(self, driver: webdriver.Chrome, citations_url: str, headless: bool) -> int:
        """估算总引用数"""
        try:
            driver, headless = self.scholar_scraper.captcha_handler.handle_captcha(
                driver, citations_url, self.driver_manager, headless
            )
            time.sleep(random.uniform(2, 5))
            
            # 尝试找到结果统计信息
            try:
                stats_element = driver.find_element(By.ID, 'gs_ab_md')
                stats_text = stats_element.text
                logger.info(f"Found statistics: {stats_text}")
                
                import re
                numbers = re.findall(r'(\d+(?:,\d+)*)', stats_text)
                if numbers:
                    estimated_total = max([int(num.replace(',', '')) for num in numbers])
                    logger.info(f"Estimated total citations: {estimated_total}")
                    return estimated_total
            except NoSuchElementException:
                pass
            
            # 通过分页估算
            try:
                pagination_links = driver.find_elements(By.CSS_SELECTOR, 'a[href*="start="]')
                if pagination_links:
                    max_start = 0
                    for link in pagination_links:
                        href = link.get_attribute('href')
                        import re
                        start_match = re.search(r'start=(\d+)', href)
                        if start_match:
                            start_value = int(start_match.group(1))
                            max_start = max(max_start, start_value)
                    
                    current_results = len(driver.find_elements(By.CSS_SELECTOR, 'div.gs_r.gs_scl'))
                    estimated_total = max_start + current_results
                    logger.info(f"Estimated total citations via pagination: {estimated_total}")
                    return estimated_total
            except Exception as e:
                logger.warning(f"Error estimating via pagination: {e}")
            
            # 返回当前页面结果数作为最小估算
            current_results = len(driver.find_elements(By.CSS_SELECTOR, 'div.gs_r.gs_scl'))
            logger.info(f"Using current page results as estimate: {current_results}")
            return current_results
        
        except Exception as e:
            logger.error(f"Error estimating total citations: {e}")
            return 0
    
    def _get_existing_pdf_count(self, pdfs_dir: Path) -> int:
        """获取已存在的有效PDF文件数量"""
        if not pdfs_dir.exists():
            return 0
        
        valid_pdf_count = 0
        for pdf_file in pdfs_dir.glob("*.pdf"):
            if get_file_size_kb(pdf_file) > 10:  # 大于10KB
                valid_pdf_count += 1
        
        return valid_pdf_count
    
    async def run_scraping_task(self, task_id: str, article_title: str) -> None:
        """运行爬虫任务"""
        logger.info(f"Starting scraper for task '{task_id}' with title '{article_title}'")
        
        task_dir = task_manager.get_task_dir(task_id)
        metadata_file = task_dir / "metadata.csv"
        pdfs_dir = task_dir / "pdfs"
        
        driver = None
        try:
            await task_manager.update_progress(task_id, "running", "Scraper task started.")
            
            # 创建WebDriver
            headless = self.config.scraper.headless
            driver = self.driver_manager.create_driver(headless=headless)
            
            # 1. 查找引用页面URL并获取主论文信息
            await task_manager.update_progress(task_id, "running", f"Searching for main article: {article_title}")
            driver, citations_url, headless, main_paper_info = self.scholar_scraper.find_citation_page_url(driver, article_title, headless)
            
            # 2. 检查元数据完整性
            await task_manager.update_progress(task_id, "running", "Checking existing metadata completeness.")
            metadata_check_result = await self._check_metadata_completeness(metadata_file, driver, citations_url, headless)
            
            if metadata_check_result['is_complete']:
                logger.info(f"Metadata is already complete: {metadata_check_result['message']}")
                await task_manager.update_progress(
                    task_id, "running", 
                    f"Metadata already complete. {metadata_check_result['message']} Proceeding to PDF downloads."
                )
                df = pd.read_csv(metadata_file)
                total_papers = len(df)
                await task_manager.update_progress(task_id, "running", f"Using existing metadata with {total_papers} citations.", total=total_papers)
            else:
                logger.info(f"Metadata incomplete or missing: {metadata_check_result['message']}")
                await task_manager.update_progress(
                    task_id, "running", 
                    f"Metadata incomplete: {metadata_check_result['message']} Starting fresh scrape."
                )
                
                # 3. 爬取引用链接
                await task_manager.update_progress(task_id, "running", "Scraping citation list.")
                
                collected_papers = []
                
                # 首先添加主论文信息
                logger.info(f"Adding main paper to metadata: {main_paper_info['title']}")
                collected_papers.append(main_paper_info)
                
                def citation_callback(paper_data):
                    collected_papers.append(paper_data)
                    logger.debug(f"Collected citation: {paper_data['title']}")
                
                driver, headless = self.scholar_scraper.get_citation_links(driver, citations_url, headless, citation_callback)
                
                # 检查是否只有主论文（没有引用文章）
                citation_count = len(collected_papers) - 1  # 减去主论文
                if citation_count == 0:
                    logger.info("No citations found for the article, but main paper info will be saved.")
                    await task_manager.update_progress(task_id, "running", f"No citations found, but main paper info saved. Total: 1 paper (main paper only).")
                else:
                    logger.info(f"Found {citation_count} citations plus main paper.")
                
                total_papers = len(collected_papers)
                await task_manager.update_progress(task_id, "running", f"Found {total_papers} papers total (1 main + {citation_count} citations). Saving metadata.", total=total_papers)
                
                # 4. 保存元数据
                df = pd.DataFrame(collected_papers)
                df['download'] = False
                df.to_csv(metadata_file, index=False)
                logger.info(f"Metadata saved to {metadata_file}")
            
            # 5. 下载PDF（使用配置的下载策略）
            strategy = getattr(self.config.scraper, 'download_strategy', 'thread_safe')
            await task_manager.update_progress(task_id, "running", f"元数据收集完成。开始使用 {strategy} 策略下载PDF。", downloaded=0)
            
            pdfs_dir.mkdir(parents=True, exist_ok=True)
            
            # 使用新的PDF下载器工厂
            from app.services.pdf_downloader_factory import PDFDownloaderFactory
            downloader = PDFDownloaderFactory.create_downloader()
            
            # 创建进度回调函数
            downloaded_count = 0
            async def progress_callback(message: str):
                nonlocal downloaded_count
                # 兼容新旧两种消息格式
                if ("Downloaded PDF for:" in message or 
                    "已下载:" in message or
                    "Skipped PDF for:" in message or 
                    "跳过:" in message):
                    downloaded_count += 1
                
                await task_manager.update_progress(
                    task_id, "running", 
                    message, 
                    downloaded=downloaded_count
                )
            
            # 执行批量下载
            try:
                successful_downloads, failed_downloads = await downloader.download_pdfs_batch(
                    df, pdfs_dir, progress_callback
                )
                
                # 保存更新后的元数据
                df.to_csv(metadata_file, index=False)
                
                available_pdfs = len(df[df['pdf_url'] != 'N/A'])
                total_attempted = successful_downloads + failed_downloads
                
                await task_manager.update_progress(
                    task_id, "completed", 
                    f"PDF下载完成。已下载 {successful_downloads}/{available_pdfs} 个可用PDF。"
                    f"({failed_downloads} 失败, {available_pdfs - total_attempted} 跳过)", 
                    downloaded=downloaded_count
                )
                
            except Exception as e:
                logger.error(f"Error during PDF download: {e}")
                await task_manager.update_progress(
                    task_id, "failed", 
                    f"PDF下载失败: {e}", 
                    error=str(e)
                )
                return
            
            logger.info(f"Scraper task '{task_id}' finished.")
        
        except Exception as e:
            error_message = f"An unexpected error occurred: {type(e).__name__}: {e}"
            logger.error(f"Error during scraping task '{task_id}': {error_message}", exc_info=True)
            try:
                await task_manager.update_progress(task_id, "failed", "An error occurred during scraping.", error=error_message)
            except Exception as update_e:
                logger.critical(f"Critical error: Failed to update progress file for task '{task_id}'. Reason: {update_e}")
        
        finally:
            if driver:
                try:
                    driver.quit()
                except Exception as quit_e:
                    logger.warning(f"Error quitting driver for task '{task_id}': {quit_e}")
