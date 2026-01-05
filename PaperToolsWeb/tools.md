# PaperTools - AI驱动的文献调研助理

PaperTools是一系列基于FastAPI构建的微服务工具，旨在利用AI能力，为科研人员提供从文献搜集、核心标签提取到批量化自动标注的全流程自动化解决方案。

## 核心特性
- **AI驱动**: 深度集成大型语言模型（LLM），实现智能化的标签生成与内容标注。
- **模块化设计**: 三大核心服务（爬虫、标签生成、批量标注）各自独立，通过清晰的API接口协同工作。
- **异步任务处理**: 关键的耗时任务（如爬虫、批量标注）均采用异步后台处理，API调用立即返回，用户可通过状态接口实时追踪进度。
- **强大的健壮性**: 内置了API调用重试、错误隔离、任务状态持久化等机制，确保长时间运行的稳定可靠。
- **高度可配置**: 所有关键参数，包括API密钥、模型选择、并发数、代理服务器等，均通过`config.yaml`文件进行统一管理。
- **先进的反爬虫策略**: 爬虫服务集成`selenium-stealth`，模拟真人浏览器行为，并具备验证码自动检测与处理能力。

## 项目架构

```
app/
├── main.py                 # FastAPI应用入口
├── api/
│   └── routes.py           # API路由定义
├── core/
│   ├── config.py           # 配置管理 (config.yaml)
│   ├── logging.py          # 日志系统
│   └── exceptions.py       # 自定义异常
├── models/
│   └── task.py             # 数据模型定义 (Pydantic)
├── prompts/
│   └── batch_tagging_prompt.txt # 批量标注的Prompt模板
├── schemas/
│   ├── tag_generation_schema.json # 标签生成LLM返回的JSON Schema
│   └── batch_tagging_schema.json  # 批量标注LLM返回的JSON Schema
├── services/
│   ├── task_manager.py     # 任务管理与状态跟踪
│   ├── scraper_service.py  # 工具一：文献爬虫服务
│   ├── tag_service.py      # 工具二：核心标签生成服务
│   └── tagging_service.py  # 工具三：批量标注服务
└── utils/
    └── file_utils.py       # 文件工具函数
```

---

## 全局状态查询

**职责:** 提供一个统一的入口，查询任一任务的全面状态，涵盖爬取、标签生成和批量标注的全过程。

**API 端点:** `GET /status/{task_id}`

*   **输入 (URL Parameter):** `task_id`
*   **输出 (JSON Response):** 返回指定任务的聚合状态。
    ```json
    {
      "task_id": "safe_title",
      "status": "completed", // "running", "failed"
      "message": "文献爬取完成。",
      "progress": {
        "total": 100,
        "downloaded": 100
      },
      "error_info": null,
      "tag_generation_status": { // 标签生成状态
        "total_sessions": 1,
        "sessions": [
          {
            "session_id": 1,
            "timestamp": "2024-01-01T10:00:00",
            "prompt": "请生成与机器学习相关的标签",
            "tags": [{"tag": "machine_learning", "explanation": "..."}],
            "status": "completed"
          }
        ]
      },
      "batch_tagging_status": { // 批量标注状态
        "session_1": {
            "status": "completed",
            "progress": {
                "total_articles": 100,
                "processed_articles": 100
            },
            "message": "批量标注完成",
            "results_file": "results_session_1.yaml"
        }
      }
    }
    ```

---

## 工具一：文献爬虫服务 (Crawler Service)

**职责:** 根据指定的文章标题，自动抓取该文章及其所有引用文献的元信息和PDF文件。

**API 端点:**

*   **`POST /tasks`**: 创建一个新的爬虫任务。
*   **`GET /status/{task_id}`**: 查询指定任务的状态。
*   **`GET /tasks`**: 列出所有任务及其状态。
*   **`DELETE /tasks/{task_id}`**: 删除一个已完成或失败的任务。
*   **`GET /health`**: 服务健康检查。

**产出文件结构 (`./output/{task_id}/`):**
```
/output/{task_id}/
├── progress.json          # 任务状态的详细记录
├── metadata.csv           # 爬取到的所有文章的元信息
└── pdfs/
    ├── [主文章安全标题].pdf
    └── [引用文章1安全标题].pdf
    └── ...
```

---

## 工具二：核心标签生成服务 (Tag Generation Service)

**职责:** 基于主文章内容和用户给出的Prompt，利用LLM生成一个结构化的核心标签集合，为后续的批量标注做准备。

**API 端点:**

*   **`POST /tags/generate`**: 为指定任务生成或更新一个标签会话。
*   **`GET /tags/{task_id}`**: 获取一个任务下所有的标签生成会话信息。
*   **`DELETE /tags/{task_id}/{session_id}`**: 删除一个指定的标签会话。

**产出文件 (`./output/{task_id}/tags.json`):**
```json
{
  "article_title": "原始文章标题",
  "task_id": "safe_title",
  "tag_sessions": [
    {
      "session_id": 1,
      "timestamp": "2024-01-01T10:00:00",
      "prompt": "请生成与机器学习相关的标签",
      "tags": [
        {
          "tag": "machine_learning",
          "explanation": "文章第三段明确讨论了机器学习算法的应用..."
        }
      ],
      "model_used": "gemini-1.5-pro-latest",
      "status": "completed"
    }
  ]
}
```

---

## 工具三：批量标注服务 (Batch Tagging Service)

**职责:** 使用工具二生成的指定会话（`session_id`）的核心标签集，为任务中所有已下载的文献PDF进行批量化的智能标注。

**API 端点:**

*   **`POST /tagging/run`**: 启动一个后台批量标注任务。
*   **`GET /tagging/status/{task_id}/{session_id}`**: 查询指定标注任务的实时状态。
*   **`POST /tagging/stop/{task_id}/{session_id}`**: 停止一个正在运行的标注任务。
*   **`GET /tagging/results/{task_id}/{session_id}`**: 下载标注结果文件。

**产出文件 (`./output/{task_id}/results_session_{session_id}.yaml`):**
```yaml
session_info:
  session_id: 1
  task_id: "safe_title"
  tags_used:
    - tag: "machine_learning"
      explanation: "文章第三段明确讨论了机器学习算法的应用..."
  started_at: "2024-01-01T12:00:00"
  completed_at: "2024-01-01T13:30:00"
  total_articles: 100
  processed_articles: 100

results:
  - article_title: "Some Paper Title"
    pdf_file: "some_paper_title.pdf"
    tags:
      - tag: "machine_learning"
        explanation: "文章第三段明确讨论了机器学习算法的应用..."
        confidence_score: 0.95
        relevant_sections: ["第3段", "结论部分"]
    processing_time: 15.2
    model_used: "gemini-1.5-pro-latest"
```

---

## 配置文件 (`config.yaml`)

系统的高度可配置性体现在`config.yaml`中，关键配置项包括：

```yaml
# 应用基础配置
output_dir: "output"
log_level: "INFO"
max_concurrent_tasks: 5 # 最大并发爬虫任务数

# 爬虫配置
scraper:
  chromedriver_path: "/path/to/chromedriver"
  headless: false
  proxy_servers: [10031, 10032, 10033]
  download_strategy: "thread_safe" # 下载策略

# 核心标签生成LLM配置
tag_generation_llm:
  api_type: "gemini_native" # "openai_compatible" 或 "gemini_native"
  api_key: "your-api-key"
  model: "gemini-1.5-pro-latest"
  pdf_processing:
    method: "upload_file" # "extract_text" 或 "upload_file"

# 批量标注LLM配置
batch_tagging_llm:
  api_type: "gemini_native"
  api_key: "your-api-key"
  model: "gemini-1.5-pro-latest"
  pdf_processing:
    method: "upload_file"
  max_retry_attempts: 3 # API调用失败重试次数
```

---

## 运行方式

### 使用uvicorn (推荐)
```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

### 直接运行
```bash
python main.py
```

---

## API使用示例

### 1. 创建爬虫任务
```bash
curl -X POST "http://localhost:8000/tasks" \
  -H "Content-Type: application/json" \
  -d '{"article_title": "Attention Is All You Need"}'
```

### 2. 查询任务状态
```bash
curl "http://localhost:8000/status/attention_is_all_you_need"
```

### 3. 生成核心标签
```bash
curl -X POST "http://localhost:8000/tags/generate" \
  -H "Content-Type: application/json" \
  -d '{
    "task_id": "attention_is_all_you_need",
    "prompt": "请生成与Transformer架构、注意力机制、自然语言处理相关的标签"
  }'
```

### 4. 启动批量标注
```bash
curl -X POST "http://localhost:8000/tagging/run" \
  -H "Content-Type: application/json" \
  -d '{
    "task_id": "attention_is_all_you_need",
    "session_id": 1
  }'
