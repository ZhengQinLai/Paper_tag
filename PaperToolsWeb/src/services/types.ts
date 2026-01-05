// API 响应类型定义
export interface TaskRequest {
  article_title: string;
}

export interface TaskResponse {
  task_id: string;
  status_endpoint: string;
}

export interface ProgressData {
  total: number;
  downloaded: number;
}

export interface TaskStatus {
  task_id: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  progress?: ProgressData;
  message: string;
  error_info?: string | null;
  tag_generation_status?: any | null;
  batch_tagging_status?: any | null;
}

export interface TagWithExplanation {
  tag: string;
  explanation: string;
}

export interface TagGenerationRequest {
  task_id: string;
  prompt: string;
  session_id?: number | null;
}

export interface TagGenerationResponse {
  task_id: string;
  session_id: number;
  generated_tags: TagWithExplanation[];
  message: string;
}

export interface TagSession {
  session_id: number;
  timestamp: string;
  prompt: string;
  tags: TagWithExplanation[];
  model_used: string;
  status: string;
}

export interface TagsListResponse {
  task_id: string;
  article_title: string;
  total_sessions: number;
  sessions: TagSession[];
}

export interface BatchTaggingRequest {
  task_id: string;
  session_id: number;
  batch_size?: number;
}

export interface BatchTaggingResponse {
  task_id: string;
  session_id: number;
  message: string;
  status_endpoint: string;
}

export interface BatchTaggingStatus {
  status: 'not_started' | 'running' | 'completed' | 'failed';
  progress?: Record<string, number>;
  message?: string;
  results_file?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
  error_info?: string | null;
}

export interface BatchTaggingStatusResponse {
  task_id: string;
  session_id: number;
  status: BatchTaggingStatus;
}

// 前端扩展类型
export interface Task {
  id: string;
  title: string;
  status: TaskStatus['status'];
  progress?: ProgressData;
  message: string;
  error_info?: string;
  created_at: string;
  updated_at: string;
  tag_sessions: TagSession[];
  batch_tagging_sessions: BatchTaggingSession[];
}

export interface BatchTaggingSession {
  session_id: number;
  task_id: string;
  status: BatchTaggingStatus['status'];
  progress?: Record<string, number>;
  message?: string;
  results_file?: string;
  started_at?: string;
  completed_at?: string;
  error_info?: string;
}

export interface TaskFilters {
  status: TaskStatus['status'][];
  dateRange: [Date, Date] | null;
  tags: string[];
  searchQuery: string;
}

export interface StatsOverview {
  totalTasks: number;
  successRate: number;
  avgProcessingTime: number;
  activeUsers: number;
}

// WebSocket 事件类型
export interface TaskUpdateEvent {
  type: 'status_change' | 'progress_update' | 'completion' | 'error';
  taskId: string;
  taskTitle: string;
  status: TaskStatus;
  timestamp: string;
}

export interface WebSocketMessage {
  event: string;
  data: any;
  timestamp: string;
}

// 图表数据类型
export interface ChartDataPoint {
  name: string;
  value: number;
  timestamp?: string;
}

export interface TagFrequencyData {
  tag: string;
  frequency: number;
  sessions: number[];
}

export interface TagCooccurrenceData {
  tag1: string;
  tag2: string;
  cooccurrence: number;
  confidence: number;
}

export interface ProcessingTimeData {
  task_id: string;
  task_title: string;
  scraping_time: number;
  tag_generation_time: number;
  batch_tagging_time: number;
  total_time: number;
  timestamp: string;
}

// 网络图数据类型
export interface NetworkNode {
  id: string;
  label: string;
  type: 'article' | 'tag' | 'session';
  size: number;
  color: string;
  data: any;
}

export interface NetworkEdge {
  id: string;
  source: string;
  target: string;
  weight: number;
  type: 'citation' | 'tag_relation' | 'session_relation';
  data: any;
}

export interface NetworkData {
  nodes: NetworkNode[];
  edges: NetworkEdge[];
}

// 用户设置类型
export interface UserPreferences {
  theme: 'light' | 'dark' | 'auto';
  language: 'zh-CN' | 'en-US';
  defaultView: 'grid' | 'list' | 'kanban';
  autoRefresh: boolean;
  refreshInterval: number;
  notifications: {
    taskCompletion: boolean;
    taskFailure: boolean;
    systemUpdates: boolean;
  };
  shortcuts: Record<string, string>;
}

// API 配置类型
export interface APIConfiguration {
  baseURL: string;
  timeout: number;
  retryAttempts: number;
  retryDelay: number;
  enableWebSocket: boolean;
  webSocketURL: string;
}

// 错误类型
export interface APIError {
  code: string;
  message: string;
  details?: any;
  timestamp: string;
}

export interface ValidationError {
  field: string;
  message: string;
  code: string;
}

// 分页类型
export interface PaginationParams {
  page: number;
  pageSize: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

// 导出类型
export interface ExportOptions {
  format: 'json' | 'csv' | 'xlsx' | 'yaml';
  includeMetadata: boolean;
  dateRange?: [Date, Date];
  taskIds?: string[];
  sessionIds?: number[];
}

export interface ExportResult {
  filename: string;
  downloadUrl: string;
  size: number;
  format: string;
  createdAt: string;
}

// 搜索类型
export interface SearchParams {
  query: string;
  filters: TaskFilters;
  pagination: PaginationParams;
}

export interface SearchResult {
  tasks: Task[];
  total: number;
  suggestions: string[];
  facets: {
    status: Array<{ value: string; count: number }>;
    tags: Array<{ value: string; count: number }>;
    dateRanges: Array<{ value: string; count: number }>;
  };
}

// 通知类型
export interface Notification {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  actions?: Array<{
    label: string;
    action: () => void;
  }>;
}

// 系统监控类型
export interface SystemMetrics {
  cpu: number;
  memory: number;
  disk: number;
  network: {
    incoming: number;
    outgoing: number;
  };
  activeConnections: number;
  queueSize: number;
  timestamp: string;
}

export interface HealthCheck {
  status: 'healthy' | 'degraded' | 'unhealthy';
  services: {
    database: 'up' | 'down';
    redis: 'up' | 'down';
    websocket: 'up' | 'down';
    llm_api: 'up' | 'down';
  };
  uptime: number;
  version: string;
  timestamp: string;
}
