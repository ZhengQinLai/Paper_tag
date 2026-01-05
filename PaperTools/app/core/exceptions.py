"""自定义异常类"""


class PaperToolsException(Exception):
    """基础异常类"""
    def __init__(self, message: str, error_code: str = None):
        self.message = message
        self.error_code = error_code
        super().__init__(self.message)


class ConfigurationError(PaperToolsException):
    """配置错误"""
    pass


class ScrapingError(PaperToolsException):
    """爬虫错误"""
    pass


class TaskError(PaperToolsException):
    """任务错误"""
    pass


class ValidationError(PaperToolsException):
    """验证错误"""
    pass


class ResourceError(PaperToolsException):
    """资源错误"""
    pass


class CaptchaError(ScrapingError):
    """验证码错误"""
    pass


class DriverError(ScrapingError):
    """WebDriver错误"""
    pass


class TaskAlreadyExistsError(TaskError):
    """任务已存在错误"""
    pass


class TaskNotFoundError(TaskError):
    """任务未找到错误"""
    pass
