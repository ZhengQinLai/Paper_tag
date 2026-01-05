import { api } from '../services/api';
import * as yaml from 'js-yaml';

// YAML解析结果的类型定义
export interface TaggingResultYAML {
  session_info: {
    session_id: number;
    task_id: string;
    started_at: string;
    completed_at?: string;
    total_articles: number;
    processed_articles: number;
    tags_used: Array<{
      tag: string;
      explanation: string;
    }>;
  };
  results: Array<{
    article_title: string;
    pdf_file: string;
    tags: Array<{
      tag: string;
      explanation: string;
      confidence_score: number;
      relevant_sections: string[];
    }>;
    processing_time: number;
    model_used: string;
  }>;
}

// 标注进度信息
export interface TaggingProgress {
  sessionId: number;
  taskId: string;
  totalArticles: number;
  processedArticles: number;
  percentage: number;
  status: 'not_started' | 'running' | 'completed' | 'failed';
  startedAt?: string;
  completedAt?: string;
  tagsUsed: Array<{
    tag: string;
    explanation: string;
  }>;
}

// 解析YAML内容
export function parseTaggingYAML(yamlContent: string): TaggingResultYAML {
  try {
    const parsed = yaml.load(yamlContent) as TaggingResultYAML;
    
    // 验证必要的字段
    if (!parsed.session_info || !parsed.results) {
      throw new Error('Invalid YAML structure: missing session_info or results');
    }
    
    if (typeof parsed.session_info.session_id !== 'number' ||
        typeof parsed.session_info.total_articles !== 'number' ||
        typeof parsed.session_info.processed_articles !== 'number') {
      throw new Error('Invalid YAML structure: invalid session_info fields');
    }
    
    return parsed;
  } catch (error) {
    console.error('Failed to parse YAML:', error);
    throw new Error(`Invalid YAML format: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

// 从API获取标注进度信息
export async function fetchTaggingProgress(taskId: string, sessionId: number): Promise<TaggingProgress | null> {
  try {
    // 首先尝试获取标注状态
    const statusResponse = await api.tagging.getStatus(taskId, sessionId);
    const status = statusResponse.status;

    let progressData: TaggingProgress = {
      sessionId,
      taskId,
      totalArticles: 0,
      processedArticles: 0,
      percentage: 0,
      status: status.status,
      startedAt: status.started_at || undefined,
      completedAt: status.completed_at || undefined,
      tagsUsed: [],
    };

    // 如果有进度信息，使用API返回的进度
    if (status.progress) {
      progressData.totalArticles = status.progress.total_articles || 0;
      progressData.processedArticles = status.progress.processed_articles || 0;
      progressData.percentage = progressData.totalArticles > 0 
        ? Math.round((progressData.processedArticles / progressData.totalArticles) * 100)
        : 0;
    }

    // 如果任务已完成且有结果文件，尝试解析YAML获取更详细的信息
    if (status.status === 'completed' && status.results_file) {
      try {
        const resultsBlob = await api.tagging.getResults(taskId, sessionId);
        const yamlContent = await resultsBlob.text();
        const parsedYAML = parseTaggingYAML(yamlContent);

        // 使用YAML中的详细信息更新进度数据
        progressData = {
          ...progressData,
          totalArticles: parsedYAML.session_info.total_articles,
          processedArticles: parsedYAML.session_info.processed_articles,
          percentage: Math.round((parsedYAML.session_info.processed_articles / parsedYAML.session_info.total_articles) * 100),
          startedAt: parsedYAML.session_info.started_at,
          completedAt: parsedYAML.session_info.completed_at,
          tagsUsed: parsedYAML.session_info.tags_used,
        };
      } catch (yamlError) {
        console.warn('Failed to parse YAML results, using status API data:', yamlError);
      }
    }

    return progressData;
  } catch (error) {
    console.error('Failed to fetch tagging progress:', error);
    return null;
  }
}

// 获取任务的所有标注进度
export async function fetchAllTaggingProgress(taskId: string): Promise<TaggingProgress[]> {
  try {
    // 获取任务的标签会话信息
    const tagsResponse = await api.tags.get(taskId);
    const sessions = tagsResponse.sessions || [];

    // 为每个会话获取标注进度
    const progressPromises = sessions.map(session => 
      fetchTaggingProgress(taskId, session.session_id)
    );

    const progressResults = await Promise.allSettled(progressPromises);
    
    return progressResults
      .filter((result): result is PromiseFulfilledResult<TaggingProgress | null> => 
        result.status === 'fulfilled' && result.value !== null
      )
      .map(result => result.value!);
  } catch (error) {
    console.error('Failed to fetch all tagging progress:', error);
    return [];
  }
}

// 缓存管理
const progressCache = new Map<string, { data: TaggingProgress; timestamp: number }>();
const CACHE_DURATION = 30000; // 30秒缓存

export async function getCachedTaggingProgress(taskId: string, sessionId: number): Promise<TaggingProgress | null> {
  const cacheKey = `${taskId}-${sessionId}`;
  const cached = progressCache.get(cacheKey);
  
  if (cached && (Date.now() - cached.timestamp) < CACHE_DURATION) {
    return cached.data;
  }

  const progress = await fetchTaggingProgress(taskId, sessionId);
  if (progress) {
    progressCache.set(cacheKey, { data: progress, timestamp: Date.now() });
  }

  return progress;
}

// 清除缓存
export function clearTaggingProgressCache(taskId?: string, sessionId?: number) {
  if (taskId && sessionId) {
    progressCache.delete(`${taskId}-${sessionId}`);
  } else if (taskId) {
    // 清除特定任务的所有缓存
    for (const key of progressCache.keys()) {
      if (key.startsWith(`${taskId}-`)) {
        progressCache.delete(key);
      }
    }
  } else {
    // 清除所有缓存
    progressCache.clear();
  }
}
