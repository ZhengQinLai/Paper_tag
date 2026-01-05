import { create } from 'zustand';
import { devtools, persist } from 'zustand/middleware';
import type { UserPreferences, Notification } from '../services/types';

interface UserStore {
  // 用户偏好设置
  preferences: UserPreferences;
  
  // 通知系统
  notifications: Notification[];
  unreadCount: number;
  
  // UI 状态
  sidebarCollapsed: boolean;
  currentView: 'grid' | 'list' | 'kanban';
  
  // Actions
  updatePreferences: (preferences: Partial<UserPreferences>) => void;
  toggleTheme: () => void;
  setLanguage: (language: UserPreferences['language']) => void;
  setDefaultView: (view: UserPreferences['defaultView']) => void;
  
  // 通知管理
  addNotification: (notification: Omit<Notification, 'id' | 'timestamp' | 'read'>) => void;
  markNotificationAsRead: (id: string) => void;
  markAllNotificationsAsRead: () => void;
  removeNotification: (id: string) => void;
  clearAllNotifications: () => void;
  
  // UI 状态管理
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setCurrentView: (view: 'grid' | 'list' | 'kanban') => void;
  
  // 快捷键管理
  updateShortcut: (action: string, shortcut: string) => void;
  resetShortcuts: () => void;
  
  // 内部方法
  applyTheme: (theme: UserPreferences['theme']) => void;
}

const defaultPreferences: UserPreferences = {
  theme: 'light',
  language: 'zh-CN',
  defaultView: 'grid',
  autoRefresh: true,
  refreshInterval: 30000, // 30 seconds
  notifications: {
    taskCompletion: true,
    taskFailure: true,
    systemUpdates: true,
  },
  shortcuts: {
    'create-task': 'Ctrl+N',
    'search': 'Ctrl+F',
    'refresh': 'F5',
    'toggle-sidebar': 'Ctrl+B',
    'toggle-theme': 'Ctrl+Shift+T',
  },
};

export const useUserStore = create<UserStore>()(
  devtools(
    persist(
      (set, get) => ({
        // 初始状态
        preferences: defaultPreferences,
        notifications: [],
        unreadCount: 0,
        sidebarCollapsed: false,
        currentView: 'grid',

        // 偏好设置管理
        updatePreferences: (newPreferences) => {
          set((state) => ({
            preferences: { ...state.preferences, ...newPreferences },
          }));
          
          // 应用主题变化
          if (newPreferences.theme) {
            get().applyTheme(newPreferences.theme);
          }
        },

        toggleTheme: () => {
          const currentTheme = get().preferences.theme;
          const newTheme = currentTheme === 'light' ? 'dark' : 'light';
          get().updatePreferences({ theme: newTheme });
        },

        setLanguage: (language) => {
          get().updatePreferences({ language });
        },

        setDefaultView: (defaultView) => {
          get().updatePreferences({ defaultView });
          get().setCurrentView(defaultView);
        },

        // 通知管理
        addNotification: (notification) => {
          const newNotification: Notification = {
            ...notification,
            id: `notification-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            timestamp: new Date().toISOString(),
            read: false,
          };

          set((state) => ({
            notifications: [newNotification, ...state.notifications],
            unreadCount: state.unreadCount + 1,
          }));

          // 如果启用了系统通知，显示浏览器通知
          if (get().preferences.notifications.systemUpdates && 'Notification' in window) {
            if (Notification.permission === 'granted') {
              new Notification(notification.title, {
                body: notification.message,
                icon: '/favicon.ico',
              });
            } else if (Notification.permission !== 'denied') {
              Notification.requestPermission().then((permission) => {
                if (permission === 'granted') {
                  new Notification(notification.title, {
                    body: notification.message,
                    icon: '/favicon.ico',
                  });
                }
              });
            }
          }
        },

        markNotificationAsRead: (id) => {
          set((state) => ({
            notifications: state.notifications.map((notification) =>
              notification.id === id
                ? { ...notification, read: true }
                : notification
            ),
            unreadCount: Math.max(0, state.unreadCount - 1),
          }));
        },

        markAllNotificationsAsRead: () => {
          set((state) => ({
            notifications: state.notifications.map((notification) => ({
              ...notification,
              read: true,
            })),
            unreadCount: 0,
          }));
        },

        removeNotification: (id) => {
          set((state) => {
            const notification = state.notifications.find((n) => n.id === id);
            const wasUnread = notification && !notification.read;
            
            return {
              notifications: state.notifications.filter((n) => n.id !== id),
              unreadCount: wasUnread 
                ? Math.max(0, state.unreadCount - 1)
                : state.unreadCount,
            };
          });
        },

        clearAllNotifications: () => {
          set({
            notifications: [],
            unreadCount: 0,
          });
        },

        // UI 状态管理
        toggleSidebar: () => {
          set((state) => ({
            sidebarCollapsed: !state.sidebarCollapsed,
          }));
        },

        setSidebarCollapsed: (collapsed) => {
          set({ sidebarCollapsed: collapsed });
        },

        setCurrentView: (view) => {
          set({ currentView: view });
        },

        // 快捷键管理
        updateShortcut: (action, shortcut) => {
          set((state) => ({
            preferences: {
              ...state.preferences,
              shortcuts: {
                ...state.preferences.shortcuts,
                [action]: shortcut,
              },
            },
          }));
        },

        resetShortcuts: () => {
          set((state) => ({
            preferences: {
              ...state.preferences,
              shortcuts: defaultPreferences.shortcuts,
            },
          }));
        },

        // 内部方法
        applyTheme: (theme: UserPreferences['theme']) => {
          const root = document.documentElement;
          
          if (theme === 'dark') {
            root.setAttribute('data-theme', 'dark');
          } else if (theme === 'light') {
            root.setAttribute('data-theme', 'light');
          } else {
            // auto theme
            const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
            root.setAttribute('data-theme', prefersDark ? 'dark' : 'light');
          }
        },
      }),
      {
        name: 'user-store',
        partialize: (state) => ({
          preferences: state.preferences,
          sidebarCollapsed: state.sidebarCollapsed,
          currentView: state.currentView,
        }),
      }
    ),
    {
      name: 'user-store',
    }
  )
);

// 初始化主题
const initializeTheme = () => {
  const store = useUserStore.getState();
  store.applyTheme(store.preferences.theme);
  
  // 监听系统主题变化
  if (store.preferences.theme === 'auto') {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => {
      if (useUserStore.getState().preferences.theme === 'auto') {
        store.applyTheme('auto');
      }
    };
    
    mediaQuery.addEventListener('change', handleChange);
    
    // 返回清理函数
    return () => mediaQuery.removeEventListener('change', handleChange);
  }
};

// 在模块加载时初始化主题
if (typeof window !== 'undefined') {
  initializeTheme();
}

// 选择器 hooks
export const useUserPreferences = () => useUserStore((state) => state.preferences);
export const useNotifications = () => useUserStore((state) => state.notifications);
export const useUnreadCount = () => useUserStore((state) => state.unreadCount);
export const useSidebarState = () => useUserStore((state) => state.sidebarCollapsed);
export const useCurrentView = () => useUserStore((state) => state.currentView);
export const useTheme = () => useUserStore((state) => state.preferences.theme);

// 操作 hooks (DEPRECATED - select actions directly from the store instead)
// export const useUserActions = ...

// 通知便捷方法 (DEPRECATED - select actions directly from the store instead)
// export const useNotificationActions = ...
