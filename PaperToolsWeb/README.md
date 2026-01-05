# PaperTools Web - 文献调研助理前端

PaperTools Web 是一个基于 React 18 + TypeScript 的现代化前端应用，为科研人员提供直观、高效的文献调研工作流。

## 🚀 特性

- **智能工作流引导**：通过可视化步骤指示器，引导用户完成从文献爬取到批量标注的完整流程
- **实时协作体验**：基于 WebSocket 的实时状态更新，支持多用户协作和进度共享
- **数据驱动洞察**：丰富的可视化分析工具，帮助用户发现文献中的深层模式和关联
- **响应式设计**：采用移动优先的响应式设计，确保跨设备一致体验
- **无障碍支持**：遵循 WCAG 2.1 标准，支持键盘导航和屏幕阅读器

## 🛠️ 技术栈

### 核心框架
- **React 18+** - 使用 Concurrent Features
- **TypeScript 5+** - 类型安全
- **Vite** - 快速构建工具

### 状态管理
- **Zustand** - 轻量级状态管理
- **TanStack Query** - 服务端状态管理

### UI 框架
- **Ant Design 5+** - 企业级 UI 组件库
- **Tailwind CSS** - 原子化 CSS 框架
- **Framer Motion** - 动画库

### 数据可视化
- **ECharts** - 图表库
- **React Flow** - 流程图和网络图

### 实时通信
- **Socket.IO Client** - WebSocket 连接

### 工具库
- **React Hook Form** - 表单管理
- **date-fns** - 日期处理
- **lodash-es** - 工具函数

## 📦 安装

```bash
# 克隆项目
git clone <repository-url>
cd PaperToolsWeb

# 安装依赖
npm install

# 复制环境变量配置
cp .env.example .env

# 启动开发服务器
npm run dev
```

## 🔧 环境配置

在 `.env` 文件中配置以下环境变量：

```env
# API 配置
VITE_API_BASE_URL=http://localhost:8000
VITE_WS_URL=ws://localhost:8000

# 应用配置
VITE_APP_TITLE=PaperTools Web
VITE_APP_VERSION=1.0.0

# 开发配置
VITE_DEV_MODE=true
VITE_DEBUG=false
```

## 🏗️ 项目结构

```
src/
├── components/           # 可复用组件
│   ├── ui/              # 基础 UI 组件
│   ├── charts/          # 图表组件
│   ├── forms/           # 表单组件
│   └── layout/          # 布局组件
├── pages/               # 页面组件
│   ├── dashboard/       # 仪表板
│   ├── tasks/           # 任务管理
│   ├── task-detail/     # 任务详情
│   ├── analytics/       # 数据分析
│   └── settings/        # 设置页面
├── hooks/               # 自定义 Hooks
├── services/            # API 服务
│   ├── api.ts          # API 客户端
│   ├── websocket.ts    # WebSocket 服务
│   └── types.ts        # 类型定义
├── stores/              # 状态管理
│   ├── taskStore.ts    # 任务状态
│   ├── userStore.ts    # 用户设置
│   └── uiStore.ts      # UI 状态
├── utils/               # 工具函数
└── styles/              # 样式文件
```

## 🎯 核心功能

### 1. 仪表板
- 任务统计概览
- 系统性能监控
- 快速操作入口
- 最近任务列表

### 2. 任务管理
- 创建和管理文献爬取任务
- 实时进度监控
- 批量操作支持
- 多视图模式（网格/列表/看板）

### 3. 任务详情
- 三步工作流：文献爬取 → 标签生成 → 批量标注
- 实时状态更新
- 会话管理
- 结果预览和导出

### 4. 数据分析
- 标签频率分析
- 标签共现关系
- 文献关系网络图
- 处理时间分析

### 5. 系统设置
- 用户偏好配置
- 主题切换
- 通知设置
- 快捷键配置

## 🔌 API 集成

应用与 FastAPI 后端集成，支持以下主要功能：

- **任务管理** - 创建、查询、删除任务
- **状态监控** - 实时获取任务状态和进度
- **标签生成** - AI 驱动的标签生成和管理
- **批量标注** - 大规模文献自动标注
- **数据导出** - 多格式结果导出

## 🌐 实时通信

通过 WebSocket 连接实现：

- 任务状态实时更新
- 进度实时同步
- 系统通知推送
- 多用户协作支持

## 🎨 主题系统

支持亮色/暗色主题切换：

- CSS 变量驱动的主题系统
- 自动跟随系统主题
- 平滑过渡动画
- 组件级主题定制

## 📱 响应式设计

- 移动优先设计理念
- 断点：xs(0px) sm(576px) md(768px) lg(992px) xl(1200px)
- 自适应布局和组件
- 触摸友好的交互设计

## ♿ 无障碍支持

- 语义化 HTML 结构
- ARIA 标签和属性
- 键盘导航支持
- 屏幕阅读器兼容
- 高对比度模式

## 🚀 部署

### 开发环境
```bash
npm run dev
```

### 生产构建
```bash
npm run build
```

### 预览构建结果
```bash
npm run preview
```

### 类型检查
```bash
npm run type-check
```

### 代码检查
```bash
npm run lint
```

## 🔧 开发工具

- **ESLint** - 代码质量检查
- **Prettier** - 代码格式化
- **TypeScript** - 类型检查
- **Vite** - 快速开发和构建

## 📄 许可证

MIT License

## 🤝 贡献

欢迎提交 Issue 和 Pull Request！

## 📞 支持

如有问题，请通过以下方式联系：

- 提交 GitHub Issue
- 发送邮件至 [your-email@example.com]

---

**PaperTools Web** - 让文献调研更智能、更高效！
