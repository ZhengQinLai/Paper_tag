import { create } from 'zustand';
import { devtools, persist } from 'zustand/middleware';
import type { Task, TaskFilters, TaskStatus } from '../services/types';
import { api } from '../services/api';

interface TaskStore {
  // 状态
  tasks: Task[];
  currentTask: Task | null;
  filters: TaskFilters;
  loading: boolean;
  error: string | null;
  selectedTasks: string[];
  lastFetchTime: number; // 添加最后获取时间
  
  // 统计数据
  stats: {
    totalTasks: number;
    runningTasks: number;
    completedTasks: number;
    failedTasks: number;
  };

  // Actions
  setTasks: (tasks: Task[]) => void;
  addTask: (task: Task) => void;
  updateTask: (taskId: string, updates: Partial<Task>) => void;
  removeTask: (taskId: string) => void;
  setCurrentTask: (task: Task | null) => void;
  setFilters: (filters: Partial<TaskFilters>) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  setSelectedTasks: (taskIds: string[]) => void;
  toggleTaskSelection: (taskId: string) => void;
  clearSelection: () => void;
  
  // 异步操作
  fetchTasks: (forceRefresh?: boolean) => Promise<void>;
  createTask: (title: string) => Promise<Task>;
  deleteTask: (taskId: string) => Promise<void>;
  batchDeleteTasks: (taskIds: string[]) => Promise<void>;
  refreshTaskStatus: (taskId: string) => Promise<void>;
  searchTasks: (query: string) => Promise<void>;
  
  // 计算属性
  getTaskById: (taskId: string) => Task | undefined;
  getTasksByStatus: (status: TaskStatus['status']) => Task[];
  updateStats: () => void;
}

const initialFilters: TaskFilters = {
  status: [],
  dateRange: null,
  tags: [],
  searchQuery: '',
};

export const useTaskStore = create<TaskStore>()(
  devtools(
    persist(
      (set, get) => ({
        // 初始状态
        tasks: [],
        currentTask: null,
        filters: initialFilters,
        loading: false,
        error: null,
        selectedTasks: [],
        lastFetchTime: 0, // 初始化最后获取时间
        stats: {
          totalTasks: 0,
          runningTasks: 0,
          completedTasks: 0,
          failedTasks: 0,
        },

        // 基础 Actions
        setTasks: (tasks) => {
          set({ tasks });
          get().updateStats();
        },

        addTask: (task) => {
          set((state) => ({
            tasks: [task, ...state.tasks],
          }));
          get().updateStats();
        },

        updateTask: (taskId, updates) => {
          set((state) => ({
            tasks: state.tasks.map((task) =>
              task.id === taskId ? { ...task, ...updates } : task
            ),
            currentTask:
              state.currentTask?.id === taskId
                ? { ...state.currentTask, ...updates }
                : state.currentTask,
          }));
          get().updateStats();
        },

        removeTask: (taskId) => {
          set((state) => ({
            tasks: state.tasks.filter((task) => task.id !== taskId),
            currentTask:
              state.currentTask?.id === taskId ? null : state.currentTask,
            selectedTasks: state.selectedTasks.filter((id) => id !== taskId),
          }));
          get().updateStats();
        },

        setCurrentTask: (task) => set({ currentTask: task }),

        setFilters: (newFilters) =>
          set((state) => ({
            filters: { ...state.filters, ...newFilters },
          })),

        setLoading: (loading) => set({ loading }),

        setError: (error) => set({ error }),

        setSelectedTasks: (taskIds) => set({ selectedTasks: taskIds }),

        toggleTaskSelection: (taskId) =>
          set((state) => ({
            selectedTasks: state.selectedTasks.includes(taskId)
              ? state.selectedTasks.filter((id) => id !== taskId)
              : [...state.selectedTasks, taskId],
          })),

        clearSelection: () => set({ selectedTasks: [] }),

        // 异步操作
        fetchTasks: async (forceRefresh = false) => {
          const now = Date.now();
          const CACHE_DURATION = 30000; // 30秒缓存时间
          const { lastFetchTime } = get();
          
          // 如果不是强制刷新且缓存未过期，则跳过请求
          if (!forceRefresh && (now - lastFetchTime) < CACHE_DURATION) {
            return;
          }
          
          try {
            set({ loading: true, error: null });
            const response = await api.tasks.list();
            
            // API返回的是 { tasks: [...], running_tasks_count: number } 格式
            const tasksData = response.tasks || response;
            
            const formattedTasks: Task[] = await Promise.all(
              tasksData.map(async (task: any) => {
                const taskId = task.task_id || task.id;
                let tagSessions: any[] = [];
                let batchTaggingSessions: any[] = [];
                let articleTitle = task.article_title || task.title || taskId || '未知任务';

                // 尝试获取标签会话信息
                try {
                  const tagsResponse = await api.tags.get(taskId);
                  tagSessions = tagsResponse.sessions || [];
                  if (tagsResponse.article_title) {
                    articleTitle = tagsResponse.article_title;
                  }
                } catch (error) {
                  // 忽略错误，可能是任务还没有标签会话
                }

                // 尝试获取批量标注会话信息
                try {
                  const taskStatus = await api.tasks.getStatus(taskId);
                  const batchTaggingStatus = taskStatus.batch_tagging_status || {};
                  
                  batchTaggingSessions = Object.entries(batchTaggingStatus).map(([sessionKey, status]: [string, any]) => {
                    const sessionId = parseInt(sessionKey.replace('session_', ''));
                    return {
                      session_id: sessionId,
                      task_id: taskId,
                      status: status.status,
                      progress: status.progress,
                      message: status.message,
                      results_file: status.results_file,
                      started_at: status.started_at,
                      completed_at: status.completed_at,
                      error_info: status.error_info
                    };
                  });
                } catch (error) {
                  // 忽略错误，可能是任务还没有批量标注会话
                }

                return {
                  id: taskId,
                  title: articleTitle,
                  status: task.status,
                  progress: task.progress,
                  message: task.message || '',
                  error_info: task.error_info || undefined,
                  created_at: task.created_at || new Date().toISOString(),
                  updated_at: task.updated_at || new Date().toISOString(),
                  tag_sessions: tagSessions,
                  batch_tagging_sessions: batchTaggingSessions,
                };
              })
            );

            set({ tasks: formattedTasks, lastFetchTime: now });
            get().updateStats();
          } catch (error) {
            set({ error: (error as Error).message });
          } finally {
            set({ loading: false });
          }
        },

        createTask: async (title: string) => {
          try {
            set({ loading: true, error: null });
            const response = await api.tasks.create({ article_title: title });
            
            const newTask: Task = {
              id: response.task_id,
              title,
              status: 'pending',
              message: '任务已创建，等待开始处理',
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              tag_sessions: [],
              batch_tagging_sessions: [],
            };

            get().addTask(newTask);
            return newTask;
          } catch (error) {
            set({ error: (error as Error).message });
            throw error;
          } finally {
            set({ loading: false });
          }
        },

        deleteTask: async (taskId: string) => {
          try {
            set({ loading: true, error: null });
            await api.tasks.delete(taskId);
            get().removeTask(taskId);
          } catch (error) {
            set({ error: (error as Error).message });
            throw error;
          } finally {
            set({ loading: false });
          }
        },

        batchDeleteTasks: async (taskIds: string[]) => {
          try {
            set({ loading: true, error: null });
            await api.tasks.batchDelete(taskIds);
            
            set((state) => ({
              tasks: state.tasks.filter((task) => !taskIds.includes(task.id)),
              selectedTasks: [],
            }));
            get().updateStats();
          } catch (error) {
            set({ error: (error as Error).message });
            throw error;
          } finally {
            set({ loading: false });
          }
        },

        refreshTaskStatus: async (taskId: string) => {
          try {
            const status = await api.tasks.getStatus(taskId);
            get().updateTask(taskId, {
              status: status.status,
              progress: status.progress,
              message: status.message,
              error_info: status.error_info || undefined,
              updated_at: new Date().toISOString(),
            });
          } catch (error) {
            console.error('Failed to refresh task status:', error);
          }
        },

        searchTasks: async (query: string) => {
          try {
            set({ loading: true, error: null });
            const response = await api.tasks.search({ query });
            
            // API返回的可能是 { tasks: [...] } 格式或直接是数组
            const resultsData = response.tasks || response;
            
            const formattedTasks: Task[] = resultsData.map((task: any) => ({
              id: task.task_id || task.id,
              title: task.article_title || task.title || task.task_id || '未知任务',
              status: task.status,
              progress: task.progress,
              message: task.message || '',
              error_info: task.error_info || undefined,
              created_at: task.created_at || new Date().toISOString(),
              updated_at: task.updated_at || new Date().toISOString(),
              tag_sessions: task.tag_sessions || [],
              batch_tagging_sessions: task.batch_tagging_sessions || [],
            }));

            set({ tasks: formattedTasks });
            get().updateStats();
          } catch (error) {
            set({ error: (error as Error).message });
          } finally {
            set({ loading: false });
          }
        },

        getTaskById: (taskId: string) => {
          return get().tasks.find((task) => task.id === taskId);
        },

        getTasksByStatus: (status: TaskStatus['status']) => {
          return get().tasks.filter((task) => task.status === status);
        },

        updateStats: () => {
          const { tasks } = get();
          const stats = {
            totalTasks: tasks.length,
            runningTasks: tasks.filter((task) => task.status === 'running').length,
            completedTasks: tasks.filter((task) => task.status === 'completed').length,
            failedTasks: tasks.filter((task) => task.status === 'failed').length,
          };
          set({ stats });
        },
      }),
      {
        name: 'task-store',
        partialize: (state) => ({
          tasks: state.tasks,
          filters: state.filters,
          selectedTasks: state.selectedTasks,
        }),
      }
    ),
    {
      name: 'task-store',
    }
  )
);

// 选择器 hooks
export const useTaskList = () => useTaskStore((state) => state.tasks);
export const useCurrentTask = () => useTaskStore((state) => state.currentTask);
export const useTaskStats = () => useTaskStore((state) => state.stats);
export const useTaskLoading = () => useTaskStore((state) => state.loading);
export const useTaskError = () => useTaskStore((state) => state.error);
export const useSelectedTasks = () => useTaskStore((state) => state.selectedTasks);
export const useTaskFilters = () => useTaskStore((state) => state.filters);
