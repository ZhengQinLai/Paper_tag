import type {
  TaskRequest,
  TaskResponse,
  TaskStatus,
  TagGenerationRequest,
  TagGenerationResponse,
  TagsListResponse,
  BatchTaggingRequest,
  BatchTaggingResponse,
  BatchTaggingStatusResponse,
  APIError as APIErrorType,
} from './types';

class APIClient {
  private baseURL: string;
  private timeout: number;
  private retryAttempts: number;
  private retryDelay: number;

  constructor() {
    this.baseURL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';
    this.timeout = 30000; // 30 seconds
    this.retryAttempts = 3;
    this.retryDelay = 1000; // 1 second
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const url = `${this.baseURL}${endpoint}`;
    const config: RequestInit = {
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
      ...options,
    };

    let lastError: Error;

    for (let attempt = 0; attempt <= this.retryAttempts; attempt++) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), this.timeout);

        const response = await fetch(url, {
          ...config,
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new APIError(
            response.status.toString(),
            errorData.message || `HTTP ${response.status}: ${response.statusText}`,
            errorData,
            new Date().toISOString()
          );
        }

        const data = await response.json();
        return data;
      } catch (error) {
        lastError = error as Error;

        // 不重试客户端错误 (4xx)
        if (error instanceof APIError && error.code.startsWith('4')) {
          throw error;
        }

        // 最后一次尝试，抛出错误
        if (attempt === this.retryAttempts) {
          throw error;
        }

        // 等待后重试
        await this.delay(this.retryDelay * Math.pow(2, attempt));
      }
    }

    throw lastError!;
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // 任务管理 API
  async createTask(request: TaskRequest): Promise<TaskResponse> {
    return this.request<TaskResponse>('/tasks', {
      method: 'POST',
      body: JSON.stringify(request),
    });
  }

  async getTaskStatus(taskId: string): Promise<TaskStatus> {
    return this.request<TaskStatus>(`/status/${taskId}`);
  }

  async listTasks(): Promise<any> {
    return this.request<any>('/tasks');
  }

  async deleteTask(taskId: string): Promise<any> {
    return this.request<any>(`/tasks/${taskId}`, {
      method: 'DELETE',
    });
  }

  // 健康检查
  async healthCheck(): Promise<any> {
    return this.request<any>('/health');
  }

  // 标签生成 API
  async generateTags(request: TagGenerationRequest): Promise<TagGenerationResponse> {
    return this.request<TagGenerationResponse>('/tags/generate', {
      method: 'POST',
      body: JSON.stringify(request),
    });
  }

  async getTags(taskId: string): Promise<TagsListResponse> {
    return this.request<TagsListResponse>(`/tags/${taskId}`);
  }

  async deleteTagSession(taskId: string, sessionId: number): Promise<any> {
    return this.request<any>(`/tags/${taskId}/${sessionId}`, {
      method: 'DELETE',
    });
  }

  // 批量标注 API
  async runBatchTagging(request: BatchTaggingRequest): Promise<BatchTaggingResponse> {
    return this.request<BatchTaggingResponse>('/tagging/run', {
      method: 'POST',
      body: JSON.stringify(request),
    });
  }

  async getTaggingStatus(taskId: string, sessionId: number): Promise<BatchTaggingStatusResponse> {
    return this.request<BatchTaggingStatusResponse>(`/tagging/status/${taskId}/${sessionId}`);
  }

  async stopBatchTagging(taskId: string, sessionId: number): Promise<any> {
    return this.request<any>(`/tagging/stop/${taskId}/${sessionId}`, {
      method: 'POST',
    });
  }

  async getTaggingResults(taskId: string, sessionId: number): Promise<Blob> {
    const response = await fetch(`${this.baseURL}/tagging/results/${taskId}/${sessionId}`);
    if (!response.ok) {
      throw new Error(`Failed to download results: ${response.statusText}`);
    }
    return response.blob();
  }

  // 文件下载辅助方法
  downloadFile(blob: Blob, filename: string): void {
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  }

  // 批量操作
  async batchDeleteTasks(taskIds: string[]): Promise<void> {
    const promises = taskIds.map(id => this.deleteTask(id));
    await Promise.allSettled(promises);
  }

  async batchGetTaskStatus(taskIds: string[]): Promise<TaskStatus[]> {
    const promises = taskIds.map(id => this.getTaskStatus(id));
    const results = await Promise.allSettled(promises);
    
    return results
      .filter((result): result is PromiseFulfilledResult<TaskStatus> => 
        result.status === 'fulfilled'
      )
      .map(result => result.value);
  }

  // 搜索和筛选
  async searchTasks(params: {
    query?: string;
    status?: string[];
    dateFrom?: string;
    dateTo?: string;
    page?: number;
    pageSize?: number;
  }): Promise<any> {
    const searchParams = new URLSearchParams();
    
    if (params.query) searchParams.append('query', params.query);
    if (params.status?.length) {
      params.status.forEach(s => searchParams.append('status', s));
    }
    if (params.dateFrom) searchParams.append('dateFrom', params.dateFrom);
    if (params.dateTo) searchParams.append('dateTo', params.dateTo);
    if (params.page) searchParams.append('page', params.page.toString());
    if (params.pageSize) searchParams.append('pageSize', params.pageSize.toString());

    return this.request<any>(`/tasks?${searchParams.toString()}`);
  }

  // 统计数据
  async getStatistics(params?: {
    dateFrom?: string;
    dateTo?: string;
    taskIds?: string[];
  }): Promise<any> {
    const searchParams = new URLSearchParams();
    
    if (params?.dateFrom) searchParams.append('dateFrom', params.dateFrom);
    if (params?.dateTo) searchParams.append('dateTo', params.dateTo);
    if (params?.taskIds?.length) {
      params.taskIds.forEach(id => searchParams.append('taskId', id));
    }

    return this.request<any>(`/statistics?${searchParams.toString()}`);
  }

  // 导出数据
  async exportData(params: {
    format: 'json' | 'csv' | 'xlsx';
    taskIds?: string[];
    includeResults?: boolean;
    dateFrom?: string;
    dateTo?: string;
  }): Promise<Blob> {
    const searchParams = new URLSearchParams();
    searchParams.append('format', params.format);
    
    if (params.taskIds?.length) {
      params.taskIds.forEach(id => searchParams.append('taskId', id));
    }
    if (params.includeResults) searchParams.append('includeResults', 'true');
    if (params.dateFrom) searchParams.append('dateFrom', params.dateFrom);
    if (params.dateTo) searchParams.append('dateTo', params.dateTo);

    const response = await fetch(`${this.baseURL}/export?${searchParams.toString()}`);
    if (!response.ok) {
      throw new Error(`Export failed: ${response.statusText}`);
    }
    return response.blob();
  }

  // 系统监控
  async getSystemMetrics(): Promise<any> {
    return this.request<any>('/system/metrics');
  }

  async getSystemHealth(): Promise<any> {
    return this.request<any>('/system/health');
  }

  // 配置管理
  async getConfiguration(): Promise<any> {
    return this.request<any>('/config');
  }

  async updateConfiguration(config: any): Promise<any> {
    return this.request<any>('/config', {
      method: 'PUT',
      body: JSON.stringify(config),
    });
  }

  // 日志查询
  async getLogs(params?: {
    level?: string;
    dateFrom?: string;
    dateTo?: string;
    limit?: number;
  }): Promise<any> {
    const searchParams = new URLSearchParams();
    
    if (params?.level) searchParams.append('level', params.level);
    if (params?.dateFrom) searchParams.append('dateFrom', params.dateFrom);
    if (params?.dateTo) searchParams.append('dateTo', params.dateTo);
    if (params?.limit) searchParams.append('limit', params.limit.toString());

    return this.request<any>(`/logs?${searchParams.toString()}`);
  }
}

// 创建单例实例
export const apiClient = new APIClient();

// 导出错误类
export class APIError extends Error {
  public code: string;
  public details?: any;
  public timestamp: string;

  constructor(
    code: string,
    message: string,
    details?: any,
    timestamp: string = new Date().toISOString()
  ) {
    super(message);
    this.name = 'APIError';
    this.code = code;
    this.details = details;
    this.timestamp = timestamp;
  }
}

// 导出便捷方法
export const api = {
  // 任务相关
  tasks: {
    create: (request: TaskRequest) => apiClient.createTask(request),
    getStatus: (taskId: string) => apiClient.getTaskStatus(taskId),
    list: () => apiClient.listTasks(),
    delete: (taskId: string) => apiClient.deleteTask(taskId),
    batchDelete: (taskIds: string[]) => apiClient.batchDeleteTasks(taskIds),
    search: (params: any) => apiClient.searchTasks(params),
  },

  // 标签相关
  tags: {
    generate: (request: TagGenerationRequest) => apiClient.generateTags(request),
    get: (taskId: string) => apiClient.getTags(taskId),
    deleteSession: (taskId: string, sessionId: number) => 
      apiClient.deleteTagSession(taskId, sessionId),
  },

  // 批量标注相关
  tagging: {
    run: (request: BatchTaggingRequest) => apiClient.runBatchTagging(request),
    getStatus: (taskId: string, sessionId: number) => 
      apiClient.getTaggingStatus(taskId, sessionId),
    stop: (taskId: string, sessionId: number) => 
      apiClient.stopBatchTagging(taskId, sessionId),
    getResults: (taskId: string, sessionId: number) => 
      apiClient.getTaggingResults(taskId, sessionId),
  },

  // 系统相关
  system: {
    health: () => apiClient.healthCheck(),
    metrics: () => apiClient.getSystemMetrics(),
    logs: (params?: any) => apiClient.getLogs(params),
  },

  // 数据相关
  data: {
    export: (params: any) => apiClient.exportData(params),
    statistics: (params?: any) => apiClient.getStatistics(params),
  },

  // 配置相关
  config: {
    get: () => apiClient.getConfiguration(),
    update: (config: any) => apiClient.updateConfiguration(config),
  },
};

export default apiClient;
