# PaperTools Web - 前端设计与架构规划

## 1. 项目概述

PaperTools Web 是基于 FastAPI 后端的现代化前端应用，为科研人员提供直观、高效的文献调研工作流。本应用采用渐进式设计理念，通过智能化的用户界面和实时反馈机制，将复杂的文献处理流程转化为简单易用的操作体验。

### 1.1 核心价值主张

- **智能工作流引导**：通过可视化步骤指示器，引导用户完成从文献爬取到批量标注的完整流程
- **实时协作体验**：基于 WebSocket 的实时状态更新，支持多用户协作和进度共享
- **数据驱动洞察**：丰富的可视化分析工具，帮助用户发现文献中的深层模式和关联
- **无障碍设计**：遵循 WCAG 2.1 标准，确保所有用户都能高效使用

## 2. 设计理念与原则

### 2.1 核心设计原则

- **任务驱动架构 (Task-Centric)**：以任务为中心的信息架构，所有功能围绕任务生命周期展开
- **渐进式披露 (Progressive Disclosure)**：根据用户当前阶段，逐步展示相关功能，避免信息过载
- **实时反馈 (Real-time Feedback)**：通过 WebSocket 连接提供即时状态更新和进度反馈
- **响应式优先 (Mobile-First)**：采用移动优先的响应式设计，确保跨设备一致体验
- **可访问性优先 (Accessibility-First)**：内置无障碍支持，支持键盘导航和屏幕阅读器

### 2.2 用户体验策略

- **零学习成本**：通过交互式引导和上下文帮助，降低用户学习门槛
- **容错设计**：提供操作撤销、自动保存和错误恢复机制
- **个性化体验**：支持主题切换、布局自定义和快捷键配置

## 3. 技术架构设计

### 3.1 前端技术栈

```typescript
// 核心框架
React 18+ (with Concurrent Features)
TypeScript 5+
Vite (构建工具)

// 状态管理
Zustand (轻量级状态管理)
TanStack Query (服务端状态管理)

// UI 框架
Ant Design 5+ (组件库)
Tailwind CSS (样式框架)
Framer Motion (动画库)

// 数据可视化
ECharts (图表库)
D3.js (自定义可视化)
React Flow (流程图)

// 实时通信
Socket.IO Client (WebSocket)

// 工具库
React Hook Form (表单管理)
date-fns (日期处理)
lodash-es (工具函数)
```

### 3.2 项目结构

```
src/
├── components/           # 可复用组件
│   ├── ui/              # 基础 UI 组件
│   ├── charts/          # 图表组件
│   ├── forms/           # 表单组件
│   └── layout/          # 布局组件
├── pages/               # 页面组件
│   ├── dashboard/       # 仪表板
│   ├── task-detail/     # 任务详情
│   ├── analytics/       # 数据分析
│   └── settings/        # 设置页面
├── hooks/               # 自定义 Hooks
│   ├── useWebSocket.ts  # WebSocket 连接
│   ├── useTaskStatus.ts # 任务状态管理
│   └── useLocalStorage.ts # 本地存储
├── services/            # API 服务
│   ├── api.ts          # API 客户端
│   ├── websocket.ts    # WebSocket 服务
│   └── types.ts        # 类型定义
├── stores/              # 状态管理
│   ├── taskStore.ts    # 任务状态
│   ├── userStore.ts    # 用户设置
│   └── uiStore.ts      # UI 状态
├── utils/               # 工具函数
│   ├── formatters.ts   # 数据格式化
│   ├── validators.ts   # 数据验证
│   └── constants.ts    # 常量定义
└── styles/              # 样式文件
    ├── globals.css     # 全局样式
    ├── components.css  # 组件样式
    └── themes.css      # 主题变量
```

### 3.3 状态管理架构

```typescript
// 任务状态管理
interface TaskStore {
  tasks: Task[];
  currentTask: Task | null;
  filters: TaskFilters;
  
  // Actions
  createTask: (title: string) => Promise<void>;
  updateTaskStatus: (taskId: string, status: TaskStatus) => void;
  deleteTask: (taskId: string) => Promise<void>;
  setCurrentTask: (task: Task) => void;
}

// WebSocket 状态管理
interface WebSocketStore {
  connection: Socket | null;
  isConnected: boolean;
  subscriptions: Map<string, (data: any) => void>;
  
  // Actions
  connect: () => void;
  disconnect: () => void;
  subscribe: (event: string, callback: (data: any) => void) => void;
  unsubscribe: (event: string) => void;
}
```

## 4. 页面设计与功能规划

### 4.1 主仪表板 (Dashboard)

#### 4.1.1 布局设计

```typescript
const Dashboard = () => (
  <div className="dashboard-container">
    {/* 顶部统计概览 */}
    <StatsOverview 
      totalTasks={stats.totalTasks}
      successRate={stats.successRate}
      avgProcessingTime={stats.avgProcessingTime}
      activeUsers={stats.activeUsers}
    />
    
    {/* 快速操作区 */}
    <QuickActions>
      <CreateTaskButton />
      <BatchOperationsDropdown />
      <ImportExportButtons />
    </QuickActions>
    
    {/* 任务列表 */}
    <TaskList
      tasks={filteredTasks}
      viewMode={viewMode} // 'grid' | 'list' | 'kanban'
      filters={filters}
      sortBy={sortBy}
      onTaskSelect={handleTaskSelect}
      onBatchAction={handleBatchAction}
    />
  </div>
);
```

#### 4.1.2 核心功能

**统计概览卡片**
- 总任务数量和状态分布
- 成功率趋势图
- 平均处理时间
- 当前活跃用户数

**智能筛选系统**
```typescript
interface TaskFilters {
  status: TaskStatus[];
  dateRange: [Date, Date] | null;
  tags: string[];
  assignee: string[];
  priority: Priority[];
  searchQuery: string;
}

const FilterPanel = () => (
  <div className="filter-panel">
    <SearchInput placeholder="搜索任务标题或内容..." />
    <StatusFilter options={taskStatuses} />
    <DateRangePicker />
    <TagSelector availableTags={allTags} />
    <AssigneeSelector users={users} />
    <PriorityFilter />
  </div>
);
```

**多视图模式**
- **网格视图**：卡片式展示，适合快速浏览
- **列表视图**：表格式展示，适合详细对比
- **看板视图**：按状态分组，适合流程管理

### 4.2 任务详情页 (Task Detail)

#### 4.2.1 整体布局

```typescript
const TaskDetailPage = () => {
  const { taskId } = useParams();
  const task = useTaskDetail(taskId);
  
  return (
    <div className="task-detail-layout">
      {/* 任务头部 */}
      <TaskHeader task={task} />
      
      {/* 工作流步骤指示器 */}
      <WorkflowStepper 
        currentStep={task.currentStep}
        steps={workflowSteps}
        onStepClick={handleStepNavigation}
      />
      
      {/* 主要内容区 */}
      <div className="task-content">
        <Sidebar>
          <TaskOverview task={task} />
          <QuickActions task={task} />
          <RecentActivity activities={task.activities} />
        </Sidebar>
        
        <MainContent>
          <StepContent currentStep={task.currentStep} task={task} />
        </MainContent>
      </div>
    </div>
  );
};
```

#### 4.2.2 工作流步骤设计

**步骤一：文献爬取**
```typescript
const ScrapingStep = ({ task }: { task: Task }) => (
  <div className="scraping-step">
    {/* 实时状态监控 */}
    <StatusMonitor>
      <ProgressRing 
        value={task.scraping.progress.percentage}
        status={task.scraping.status}
      />
      <MetricsGrid>
        <Metric label="已下载" value={task.scraping.progress.downloaded} />
        <Metric label="总数量" value={task.scraping.progress.total} />
        <Metric label="下载速度" value={task.scraping.speed} />
        <Metric label="预计完成" value={task.scraping.eta} />
      </MetricsGrid>
    </StatusMonitor>
    
    {/* 详细进度 */}
    <ProgressDetails>
      <TimelineProgress events={task.scraping.timeline} />
      <ErrorLog errors={task.scraping.errors} />
      <DownloadQueue queue={task.scraping.queue} />
    </ProgressDetails>
    
    {/* 操作按钮 */}
    <ActionButtons>
      <Button onClick={handlePause}>暂停</Button>
      <Button onClick={handleResume}>继续</Button>
      <Button onClick={handleStop} danger>停止</Button>
    </ActionButtons>
  </div>
);
```

**步骤二：标签生成**
```typescript
const TagGenerationStep = ({ task }: { task: Task }) => {
  const [activeSession, setActiveSession] = useState<number | null>(null);
  
  return (
    <div className="tag-generation-step">
      {/* 标签生成器 */}
      <TagGenerator>
        <PromptEditor 
          value={prompt}
          onChange={setPrompt}
          suggestions={promptSuggestions}
        />
        <ModelSelector 
          models={availableModels}
          selected={selectedModel}
          onChange={setSelectedModel}
        />
        <GenerateButton 
          onClick={handleGenerate}
          loading={isGenerating}
        />
      </TagGenerator>
      
      {/* 会话管理 */}
      <SessionManager>
        <SessionList 
          sessions={task.tagSessions}
          activeSession={activeSession}
          onSessionSelect={setActiveSession}
          onSessionDelete={handleSessionDelete}
          onSessionDuplicate={handleSessionDuplicate}
        />
        
        {activeSession && (
          <SessionDetail 
            session={getSession(activeSession)}
            onTagEdit={handleTagEdit}
            onTagDelete={handleTagDelete}
          />
        )}
      </SessionManager>
      
      {/* 标签可视化 */}
      <TagVisualization>
        <TagCloud tags={allTags} />
        <TagRelationGraph tags={allTags} />
        <TagStatistics tags={allTags} />
      </TagVisualization>
    </div>
  );
};
```

**步骤三：批量标注**
```typescript
const BatchTaggingStep = ({ task }: { task: Task }) => (
  <div className="batch-tagging-step">
    {/* 配置面板 */}
    <ConfigurationPanel>
      <SessionSelector 
        sessions={task.tagSessions}
        selected={selectedSession}
        onChange={setSelectedSession}
      />
      <BatchSettings 
        batchSize={batchSize}
        concurrency={concurrency}
        onSettingsChange={handleSettingsChange}
      />
    </ConfigurationPanel>
    
    {/* 实时监控 */}
    <RealTimeMonitor>
      <ProcessingMetrics 
        processed={tagging.processed}
        total={tagging.total}
        speed={tagging.speed}
        errors={tagging.errors}
      />
      <LiveProgress 
        currentFile={tagging.currentFile}
        queue={tagging.queue}
        completed={tagging.completed}
      />
    </RealTimeMonitor>
    
    {/* 结果预览 */}
    <ResultsPreview>
      <ResultsTable results={tagging.results} />
      <QualityMetrics metrics={tagging.quality} />
      <ExportOptions onExport={handleExport} />
    </ResultsPreview>
  </div>
);
```

### 4.3 数据分析页 (Analytics)

#### 4.3.1 多维度分析界面

```typescript
const AnalyticsPage = () => (
  <div className="analytics-page">
    {/* 分析控制面板 */}
    <AnalysisControlPanel>
      <TaskSelector multiple />
      <SessionSelector multiple />
      <DateRangePicker />
      <MetricSelector />
      <FilterBuilder />
    </AnalysisControlPanel>
    
    {/* 可视化仪表板 */}
    <VisualizationDashboard>
      <DashboardGrid>
        <TagFrequencyChart />
        <TagCooccurrenceMatrix />
        <ProcessingTimeAnalysis />
        <AccuracyTrendChart />
        <LiteratureNetworkGraph />
        <TopicDistributionChart />
      </DashboardGrid>
    </VisualizationDashboard>
    
    {/* 详细数据表 */}
    <DataExplorer>
      <AdvancedTable 
        data={analysisData}
        columns={dynamicColumns}
        filters={tableFilters}
        sorting={tableSorting}
        grouping={tableGrouping}
      />
    </DataExplorer>
  </div>
);
```

#### 4.3.2 高级可视化组件

**文献关系网络图**
```typescript
const LiteratureNetworkGraph = () => {
  const networkData = useNetworkData();
  
  return (
    <div className="network-graph">
      <ReactFlow
        nodes={networkData.nodes}
        edges={networkData.edges}
        nodeTypes={customNodeTypes}
        edgeTypes={customEdgeTypes}
        onNodeClick={handleNodeClick}
        onEdgeClick={handleEdgeClick}
      >
        <Controls />
        <MiniMap />
        <Background />
      </ReactFlow>
    </div>
  );
};
```

**标签共现热力图**
```typescript
const TagCooccurrenceHeatmap = () => {
  const heatmapData = useCooccurrenceData();
  
  const option = {
    tooltip: {
      position: 'top',
      formatter: (params: any) => 
        `${params.data[0]} & ${params.data[1]}: ${params.data[2]} 次共现`
    },
    grid: {
      height: '50%',
      top: '10%'
    },
    xAxis: {
      type: 'category',
      data: heatmapData.tags,
      splitArea: { show: true }
    },
    yAxis: {
      type: 'category',
      data: heatmapData.tags,
      splitArea: { show: true }
    },
    visualMap: {
      min: 0,
      max: heatmapData.maxValue,
      calculable: true,
      orient: 'horizontal',
      left: 'center',
      bottom: '15%'
    },
    series: [{
      name: '标签共现',
      type: 'heatmap',
      data: heatmapData.data,
      label: { show: true },
      emphasis: {
        itemStyle: { shadowBlur: 10, shadowColor: 'rgba(0, 0, 0, 0.5)' }
      }
    }]
  };
  
  return <ReactECharts option={option} />;
};
```

### 4.4 设置与配置页

```typescript
const SettingsPage = () => (
  <div className="settings-page">
    <SettingsTabs>
      <TabPanel label="用户偏好">
        <UserPreferences />
      </TabPanel>
      <TabPanel label="API 配置">
        <APIConfiguration />
      </TabPanel>
      <TabPanel label="通知设置">
        <NotificationSettings />
      </TabPanel>
      <TabPanel label="数据管理">
        <DataManagement />
      </TabPanel>
      <TabPanel label="系统监控">
        <SystemMonitoring />
      </TabPanel>
    </SettingsTabs>
  </div>
);
```

## 5. 实时通信架构

### 5.1 WebSocket 连接管理

```typescript
class WebSocketManager {
  private socket: Socket | null = null;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  
  connect(userId: string) {
    this.socket = io('ws://localhost:8000', {
      auth: { userId },
      transports: ['websocket']
    });
    
    this.socket.on('connect', this.handleConnect);
    this.socket.on('disconnect', this.handleDisconnect);
    this.socket.on('task_update', this.handleTaskUpdate);
    this.socket.on('error', this.handleError);
  }
  
  subscribeToTask(taskId: string) {
    this.socket?.emit('subscribe_task', { taskId });
  }
  
  unsubscribeFromTask(taskId: string) {
    this.socket?.emit('unsubscribe_task', { taskId });
  }
  
  private handleTaskUpdate = (data: TaskUpdateEvent) => {
    // 更新任务状态
    taskStore.updateTaskStatus(data.taskId, data.status);
    
    // 显示通知
    if (data.type === 'completion') {
      notificationStore.addNotification({
        type: 'success',
        title: '任务完成',
        message: `任务 "${data.taskTitle}" 已完成处理`
      });
    }
  };
}
```

### 5.2 实时状态同步

```typescript
const useRealTimeTaskStatus = (taskId: string) => {
  const [status, setStatus] = useState<TaskStatus | null>(null);
  const { socket } = useWebSocket();
  
  useEffect(() => {
    if (!socket || !taskId) return;
    
    // 订阅任务更新
    socket.emit('subscribe_task', { taskId });
    
    const handleUpdate = (data: TaskUpdateEvent) => {
      if (data.taskId === taskId) {
        setStatus(data.status);
      }
    };
    
    socket.on('task_update', handleUpdate);
    
    return () => {
      socket.off('task_update', handleUpdate);
      socket.emit('unsubscribe_task', { taskId });
    };
  }, [socket, taskId]);
  
  return status;
};
```

## 6. 性能优化策略

### 6.1 代码分割与懒加载

```typescript
// 路由级别的代码分割
const Dashboard = lazy(() => import('../pages/Dashboard'));
const TaskDetail = lazy(() => import('../pages/TaskDetail'));
const Analytics = lazy(() => import('../pages/Analytics'));

// 组件级别的懒加载
const HeavyChart = lazy(() => import('../components/HeavyChart'));

const ConditionalChart = () => {
  const [showChart, setShowChart] = useState(false);
  
  return (
    <div>
      <Button onClick={() => setShowChart(true)}>显示图表</Button>
      {showChart && (
        <Suspense fallback={<ChartSkeleton />}>
          <HeavyChart />
        </Suspense>
      )}
    </div>
  );
};
```

### 6.2 虚拟滚动优化

```typescript
const VirtualizedTaskList = () => {
  const { tasks } = useTaskStore();
  
  return (
    <FixedSizeList
      height={600}
      itemCount={tasks.length}
      itemSize={120}
      itemData={tasks}
    >
      {({ index, style, data }) => (
        <div style={style}>
          <TaskCard task={data[index]} />
        </div>
      )}
    </FixedSizeList>
  );
};
```

### 6.3 数据缓存策略

```typescript
// 使用 TanStack Query 进行智能缓存
const useTaskList = (filters: TaskFilters) => {
  return useQuery({
    queryKey: ['tasks', filters],
    queryFn: () => fetchTasks(filters),
    staleTime: 5 * 60 * 1000, // 5分钟
    cacheTime: 10 * 60 * 1000, // 10分钟
    refetchOnWindowFocus: false,
    refetchInterval: (data) => {
      // 如果有正在运行的任务，每30秒刷新一次
      const hasRunningTasks = data?.some(task => task.status === 'running');
      return hasRunningTasks ? 30000 : false;
    }
  });
};
```

## 7. 可访问性设计

### 7.1 键盘导航支持

```typescript
const useKeyboardNavigation = () => {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // 全局快捷键
      if (event.ctrlKey || event.metaKey) {
        switch (event.key) {
          case 'n':
            event.preventDefault();
            openCreateTaskModal();
            break;
          case 'f':
            event.preventDefault();
            focusSearchInput();
            break;
          case '/':
            event.preventDefault();
            openCommandPalette();
            break;
        }
      }
      
      // ESC 键关闭模态框
      if (event.key === 'Escape') {
        closeAllModals();
      }
    };
    
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);
};
```

### 7.2 屏幕阅读器支持

```typescript
const AccessibleTaskCard = ({ task }: { task: Task }) => (
  <div
    role="article"
    aria-labelledby={`task-title-${task.id}`}
    aria-describedby={`task-status-${task.id}`}
    tabIndex={0}
    className="task-card"
  >
    <h3 id={`task-title-${task.id}`}>
      {task.title}
    </h3>
    
    <div 
      id={`task-status-${task.id}`}
      aria-live="polite"
      aria-atomic="true"
    >
      状态: {task.status}
      {task.progress && (
        <span aria-label={`进度 ${task.progress.percentage}%`}>
          进度: {task.progress.percentage}%
        </span>
      )}
    </div>
    
    <div role="group" aria-label="任务操作">
      <Button 
        aria-label={`查看任务 ${task.title} 的详情`}
        onClick={() => navigateToTask(task.id)}
      >
        查看详情
      </Button>
      <Button 
        aria-label={`删除任务 ${task.title}`}
        onClick={() => deleteTask(task.id)}
      >
        删除
      </Button>
    </div>
  </div>
);
```

## 8. 错误处理与用户反馈

### 8.1 全局错误边界

```typescript
class GlobalErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  
  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }
  
  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    // 发送错误报告
    errorReportingService.captureException(error, {
      extra: errorInfo,
      tags: { component: 'GlobalErrorBoundary' }
    });
  }
  
  render() {
    if (this.state.hasError) {
      return (
        <ErrorFallback 
          error={this.state.error}
          onRetry={() => this.setState({ hasError: false, error: null })}
          onReport={() => this.reportError()}
        />
      );
    }
    
    return this.props.children;
  }
}
```

### 8.2 智能重试机制

```typescript
const useRetryableRequest = <T>(
  requestFn: () => Promise<T>,
  options: RetryOptions = {}
) => {
  const {
    maxRetries = 3,
    retryDelay = 1000,
    exponentialBackoff = true
  } = options;
  
  return useMutation({
    mutationFn: requestFn,
    retry: (failureCount, error) => {
      if (failureCount >= maxRetries) return false;
      
      // 不重试客户端错误
      if (error.status >= 400 && error.status < 500) return false;
      
      return true;
    },
    retryDelay: (attemptIndex) => {
      const delay = exponentialBackoff 
        ? retryDelay * Math.pow(2, attemptIndex)
        : retryDelay;
      
      // 添加随机抖动
      return delay + Math.random() * 1000;
    }
  });
};
```

## 9. 部署与监控

### 9.1 构建配置

```typescript
// vite.config.ts
export default defineConfig({
  plugins: [
    react(),
    // PWA 支持
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/api\.papertools\.com\//,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'api-cache',
              expiration: {
                maxEntries: 100,
                maxAgeSeconds: 60 * 60 * 24 // 24小时
              }
            }
          }
        ]
      }
    })
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom'],
          ui: ['antd', '@ant-design/icons'],
          charts: ['echarts', 'react-echarts-for-react'],
          utils: ['lodash-es', 'date-fns']
        }
      }
    }
  }
});
```

### 9.2 性能监控

```typescript
// 性能指标收集
const usePerformanceMonitoring = () => {
  useEffect(() => {
    // Core Web Vitals
    getCLS(console.log);
    getFID(console.log);
    getFCP(console.log);
    getLCP(console.log);
    getTTFB(console.log);
    
    // 自定义指标
    const observer = new PerformanceObserver((list) => {
      list.getEntries().forEach((entry) => {
        if (entry.entryType === 'navigation') {
          analytics.track('page_load_time', {
            duration: entry.duration,
            page: window.location.pathname
          });
        }
      });
    });
    
    observer.observe({ entryTypes: ['navigation'] });
    
    return () => observer.disconnect();
  }, []);
};
```

## 10. 开发与测试策略

### 10.1 组件测试

```typescript
// TaskCard.test.tsx
describe('TaskCard', () => {
  it('应该正确显示任务信息', () => {
    const mockTask = {
      id: '1',
      title: 'Test Task',
      status: 'running',
      progress: { percentage: 50 }
    };
    
    render(<TaskCard task={mockTask} />);
    
    expect(screen.getByText('Test Task')).toBeInTheDocument();
    expect(screen.getByText('状态: running')).toBeInTheDocument();
    expect(screen.getByLabelText('进度 50%')).toBeInTheDocument();
  });
  
  it('应该支持键盘导航', () => {
    const mockTask = createMockTask();
    render(<TaskCard task={mockTask} />);
    
    const card = screen.getByRole('article');
    card.focus();
    
    fireEvent.keyDown(card, { key: 'Enter' });
    expect(mockNavigate).toHaveBeenCalledWith(`/tasks/${mockTask.id}`);
  });
});
```

### 10.2 端
