import { io, Socket } from 'socket.io-client';
import type { TaskUpdateEvent, WebSocketMessage } from './types';

class WebSocketManager {
  private socket: Socket | null = null;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectDelay = 1000;
  private isConnecting = false;
  private subscriptions = new Map<string, Set<(data: any) => void>>();
  private connectionListeners = new Set<(connected: boolean) => void>();

  constructor() {
    this.connect();
  }

  connect(): void {
    if (this.isConnecting || this.socket?.connected) {
      return;
    }

    this.isConnecting = true;
    const wsUrl = import.meta.env.VITE_WS_URL || 'ws://localhost:8000';

    this.socket = io(wsUrl, {
      transports: ['websocket'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: this.maxReconnectAttempts,
      reconnectionDelay: this.reconnectDelay,
      timeout: 10000,
    });

    this.setupEventHandlers();
  }

  private setupEventHandlers(): void {
    if (!this.socket) return;

    this.socket.on('connect', () => {
      console.log('WebSocket connected');
      this.isConnecting = false;
      this.reconnectAttempts = 0;
      this.notifyConnectionListeners(true);
    });

    this.socket.on('disconnect', (reason) => {
      console.log('WebSocket disconnected:', reason);
      this.isConnecting = false;
      this.notifyConnectionListeners(false);
      
      if (reason === 'io server disconnect') {
        // 服务器主动断开连接，需要手动重连
        this.reconnect();
      }
    });

    this.socket.on('connect_error', (error) => {
      console.error('WebSocket connection error:', error);
      this.isConnecting = false;
      this.notifyConnectionListeners(false);
    });

    this.socket.on('reconnect', (attemptNumber) => {
      console.log(`WebSocket reconnected after ${attemptNumber} attempts`);
      this.reconnectAttempts = 0;
    });

    this.socket.on('reconnect_error', (error) => {
      console.error('WebSocket reconnection error:', error);
      this.reconnectAttempts++;
    });

    this.socket.on('reconnect_failed', () => {
      console.error('WebSocket reconnection failed');
      this.notifyConnectionListeners(false);
    });

    // 监听任务更新事件
    this.socket.on('task_update', (data: TaskUpdateEvent) => {
      this.emit('task_update', data);
    });

    // 监听系统通知
    this.socket.on('system_notification', (data: any) => {
      this.emit('system_notification', data);
    });

    // 监听批量标注进度
    this.socket.on('tagging_progress', (data: any) => {
      this.emit('tagging_progress', data);
    });

    // 监听标签生成进度
    this.socket.on('tag_generation_progress', (data: any) => {
      this.emit('tag_generation_progress', data);
    });
  }

  private reconnect(): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.error('Max reconnection attempts reached');
      return;
    }

    const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts);
    console.log(`Attempting to reconnect in ${delay}ms...`);

    setTimeout(() => {
      this.reconnectAttempts++;
      this.connect();
    }, delay);
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
    this.subscriptions.clear();
    this.connectionListeners.clear();
  }

  isConnected(): boolean {
    return this.socket?.connected || false;
  }

  // 订阅事件
  subscribe(event: string, callback: (data: any) => void): () => void {
    if (!this.subscriptions.has(event)) {
      this.subscriptions.set(event, new Set());
    }
    
    this.subscriptions.get(event)!.add(callback);

    // 返回取消订阅函数
    return () => {
      const callbacks = this.subscriptions.get(event);
      if (callbacks) {
        callbacks.delete(callback);
        if (callbacks.size === 0) {
          this.subscriptions.delete(event);
        }
      }
    };
  }

  // 取消订阅
  unsubscribe(event: string, callback?: (data: any) => void): void {
    if (callback) {
      const callbacks = this.subscriptions.get(event);
      if (callbacks) {
        callbacks.delete(callback);
        if (callbacks.size === 0) {
          this.subscriptions.delete(event);
        }
      }
    } else {
      this.subscriptions.delete(event);
    }
  }

  // 发送事件
  emit(event: string, data?: any): void {
    const callbacks = this.subscriptions.get(event);
    if (callbacks) {
      callbacks.forEach(callback => {
        try {
          callback(data);
        } catch (error) {
          console.error(`Error in WebSocket callback for event ${event}:`, error);
        }
      });
    }
  }

  // 向服务器发送消息
  send(event: string, data?: any): void {
    if (this.socket?.connected) {
      this.socket.emit(event, data);
    } else {
      console.warn(`Cannot send ${event}: WebSocket not connected`);
    }
  }

  // 订阅任务更新
  subscribeToTask(taskId: string): void {
    this.send('subscribe_task', { taskId });
  }

  // 取消订阅任务更新
  unsubscribeFromTask(taskId: string): void {
    this.send('unsubscribe_task', { taskId });
  }

  // 订阅系统通知
  subscribeToSystemNotifications(): void {
    this.send('subscribe_system_notifications');
  }

  // 取消订阅系统通知
  unsubscribeFromSystemNotifications(): void {
    this.send('unsubscribe_system_notifications');
  }

  // 监听连接状态变化
  onConnectionChange(callback: (connected: boolean) => void): () => void {
    this.connectionListeners.add(callback);
    
    // 立即调用一次当前状态
    callback(this.isConnected());

    // 返回取消监听函数
    return () => {
      this.connectionListeners.delete(callback);
    };
  }

  private notifyConnectionListeners(connected: boolean): void {
    this.connectionListeners.forEach(callback => {
      try {
        callback(connected);
      } catch (error) {
        console.error('Error in connection listener:', error);
      }
    });
  }

  // 获取连接状态信息
  getConnectionInfo() {
    return {
      connected: this.isConnected(),
      reconnectAttempts: this.reconnectAttempts,
      maxReconnectAttempts: this.maxReconnectAttempts,
      subscriptions: Array.from(this.subscriptions.keys()),
    };
  }

  // 手动重连
  forceReconnect(): void {
    this.disconnect();
    this.reconnectAttempts = 0;
    setTimeout(() => this.connect(), 1000);
  }
}

// 创建单例实例
export const wsManager = new WebSocketManager();

// 导出便捷 hooks
export const useWebSocket = () => {
  return {
    isConnected: wsManager.isConnected(),
    subscribe: wsManager.subscribe.bind(wsManager),
    unsubscribe: wsManager.unsubscribe.bind(wsManager),
    send: wsManager.send.bind(wsManager),
    subscribeToTask: wsManager.subscribeToTask.bind(wsManager),
    unsubscribeFromTask: wsManager.unsubscribeFromTask.bind(wsManager),
    onConnectionChange: wsManager.onConnectionChange.bind(wsManager),
    getConnectionInfo: wsManager.getConnectionInfo.bind(wsManager),
    forceReconnect: wsManager.forceReconnect.bind(wsManager),
  };
};

export default wsManager;
