import re
import os
from pathlib import Path

def sanitize_filename(name: str) -> str:
    """
    Sanitizes a string to be a valid filename.
    """
    # 移除或替换非法字符
    s = re.sub(r'[\\/*?:"<>|]', "", name)
    # 替换多个空格为单个下划线
    s = re.sub(r'\s+', '_', s)
    # 移除开头和结尾的下划线
    s = s.strip('_')
    # 限制文件名长度（Windows限制为255字符，我们保守一些）
    if len(s) > 200:
        s = s[:200]
    return s

def find_similar_pdf_files(title: str, pdfs_dir, min_size_kb: float = 10) -> list:
    """
    查找与给定标题相似的PDF文件
    """
    from pathlib import Path
    
    if not Path(pdfs_dir).exists():
        return []
    
    sanitized_name = sanitize_filename(title)
    similar_files = []
    
    # 查找所有PDF文件
    for pdf_file in Path(pdfs_dir).glob("*.pdf"):
        file_size = get_file_size_kb(pdf_file)
        if file_size <= min_size_kb:
            continue
            
        file_stem = pdf_file.stem  # 不包含扩展名的文件名
        
        # 检查是否是完全匹配
        if file_stem == sanitized_name:
            similar_files.append(pdf_file)
            continue
        
        # 检查是否是Chrome重复下载的文件（带有 (1), (2) 等后缀）
        if re.match(rf'^{re.escape(sanitized_name)}\s*\(\d+\)$', file_stem) or re.match(rf'^{re.escape(sanitized_name)}\s*（\d+）$', file_stem):
            similar_files.append(pdf_file)
            continue
        
        # 检查是否是截断的文件名（前缀匹配）
        if len(sanitized_name) > 50 and file_stem.startswith(sanitized_name[:50]):
            similar_files.append(pdf_file)
            continue
    
    return similar_files

def ensure_dir_exists(path: Path):
    """确保目录存在"""
    path.mkdir(parents=True, exist_ok=True)

def get_file_size_kb(file_path: Path) -> float:
    """获取文件大小（KB）"""
    if not file_path.exists():
        return 0.0
    return os.path.getsize(file_path) / 1024.0
