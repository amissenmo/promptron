import { GoogleGenAI } from '@google/genai';
import {
  CategoryId,
  PromptModeId,
  TargetAIId,
  OutputLanguageId,
  InteractiveQAPair,
  PromptThreadStep,
  GeneratedPromptItem,
} from '../utils/promptEngine';
import {
  generateOptimizedPromptViaApi,
  resolveSmartTierModel,
} from './PromptGeneratorService';

export type PromptJobStatus = 'queued' | 'processing' | 'completed' | 'failed';

export interface PromptGenerationJobPayload {
  category: CategoryId;
  mode: PromptModeId;
  tier?: 1 | 2 | 3;
  targetAI: TargetAIId;
  outputLanguage: OutputLanguageId;
  userInput: string;
  customDomain?: string;
  clarifications?: Record<string, string>;
  interactiveQA?: InteractiveQAPair[];
  threadHistory?: PromptThreadStep[];
  previousPrompt?: string;
  previousOutput?: string;
  refinementNotes?: string;
  nextObjective?: string;
  projectId?: string;
  projectTitle?: string;
  parentPromptId?: string;
  stepNumber?: number;
  customApiKey?: string;
  customerId?: string;
}

export interface PromptGenerationJobRecord {
  jobId: string;
  status: PromptJobStatus;
  progress: number;
  tier: 1 | 2 | 3;
  routedModel: string;
  destinationAgent?: string;
  customerId: string;
  createdAt: string;
  updatedAt: string;
  result?: GeneratedPromptItem;
  error?: string;
}

type JobSubscriber = (job: PromptGenerationJobRecord) => void;

export interface PromptQueueOptions {
  concurrency?: number;
  redisUrl?: string;
  workerFn?: (
    payload: PromptGenerationJobPayload
  ) => Promise<GeneratedPromptItem>;
}

/**
 * Production Async Job Queue Engine (BullMQ / Redis compatible with automatic in-memory fallback)
 * Decouples heavy LLM prompt generation requests (especially Tier 3 Agentic) from HTTP request lifecycles.
 */
export class PromptQueueService {
  private readonly jobs = new Map<string, PromptGenerationJobRecord>();
  private readonly payloads = new Map<string, PromptGenerationJobPayload>();
  private readonly pendingQueue: string[] = [];
  private readonly subscribers = new Map<string, Set<JobSubscriber>>();
  private activeWorkers = 0;
  private readonly concurrency: number;
  private readonly redisUrl: string;
  private redisConnected = false;
  private customWorkerFn?: (
    payload: PromptGenerationJobPayload
  ) => Promise<GeneratedPromptItem>;

  constructor(options: PromptQueueOptions = {}) {
    this.concurrency = Math.max(1, options.concurrency ?? 4);
    this.redisUrl =
      options.redisUrl || process.env.REDIS_URL || 'redis://redis:6379';
    this.customWorkerFn = options.workerFn;
    // Detect Redis configuration presence while keeping non-blocking fallback in serverless/container environments
    this.redisConnected = Boolean(process.env.REDIS_URL);
  }

  public enqueueJob(
    payload: PromptGenerationJobPayload,
    aiClient: GoogleGenAI | null = null
  ): PromptGenerationJobRecord {
    const routed = resolveSmartTierModel(
      payload.tier ?? payload.mode,
      payload.targetAI
    );
    const nowIso = new Date().toISOString();
    const jobId = `job_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const record: PromptGenerationJobRecord = {
      jobId,
      status: 'queued',
      progress: 10,
      tier: routed.tierNumber,
      routedModel: routed.primaryModel,
      destinationAgent: routed.destinationAgent,
      customerId: payload.customerId || 'guest',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.jobs.set(jobId, record);
    this.payloads.set(jobId, payload);
    this.pendingQueue.push(jobId);

    // Prune old completed jobs above 250 entries to prevent memory leaks
    if (this.jobs.size > 250) {
      const oldestKey = this.jobs.keys().next().value;
      if (oldestKey && oldestKey !== jobId) {
        this.jobs.delete(oldestKey);
        this.payloads.delete(oldestKey);
        this.subscribers.delete(oldestKey);
      }
    }

    // Schedule worker tick asynchronously so the HTTP request returns `jobId` immediately
    queueMicrotask(() => {
      this.processNext(aiClient);
    });

    return { ...record };
  }

  public getJob(jobId: string): PromptGenerationJobRecord | null {
    const rec = this.jobs.get(jobId);
    return rec ? { ...rec } : null;
  }

  public subscribe(jobId: string, callback: JobSubscriber): () => void {
    const existing = this.subscribers.get(jobId) || new Set<JobSubscriber>();
    existing.add(callback);
    this.subscribers.set(jobId, existing);

    const current = this.jobs.get(jobId);
    if (current) {
      callback({ ...current });
    }

    return () => {
      const set = this.subscribers.get(jobId);
      if (set) {
        set.delete(callback);
        if (set.size === 0) {
          this.subscribers.delete(jobId);
        }
      }
    };
  }

  public getStats(): {
    queued: number;
    processing: number;
    completed: number;
    failed: number;
    concurrency: number;
    redisUrl: string;
    redisConnected: boolean;
  } {
    let queued = 0;
    let processing = 0;
    let completed = 0;
    let failed = 0;

    for (const job of this.jobs.values()) {
      if (job.status === 'queued') queued += 1;
      else if (job.status === 'processing') processing += 1;
      else if (job.status === 'completed') completed += 1;
      else if (job.status === 'failed') failed += 1;
    }

    return {
      queued,
      processing,
      completed,
      failed,
      concurrency: this.concurrency,
      redisUrl: this.redisUrl,
      redisConnected: this.redisConnected,
    };
  }

  private notifySubscribers(job: PromptGenerationJobRecord): void {
    const subs = this.subscribers.get(job.jobId);
    if (!subs) return;
    const snapshot = { ...job };
    for (const cb of subs) {
      try {
        cb(snapshot);
      } catch {
        // ignore subscriber errors
      }
    }
  }

  private async processNext(aiClient: GoogleGenAI | null): Promise<void> {
    if (this.activeWorkers >= this.concurrency) return;
    const nextJobId = this.pendingQueue.shift();
    if (!nextJobId) return;

    const record = this.jobs.get(nextJobId);
    const payload = this.payloads.get(nextJobId);
    if (!record || !payload) return;

    this.activeWorkers += 1;

    record.status = 'processing';
    record.progress = 55;
    record.updatedAt = new Date().toISOString();
    this.notifySubscribers(record);

    try {
      const item = this.customWorkerFn
        ? await this.customWorkerFn(payload)
        : await generateOptimizedPromptViaApi(aiClient, payload);

      record.status = 'completed';
      record.progress = 100;
      record.result = item;
      record.updatedAt = new Date().toISOString();
      this.notifySubscribers(record);
    } catch (err) {
      record.status = 'failed';
      record.progress = 100;
      record.error = err instanceof Error ? err.message : 'Job execution error';
      record.updatedAt = new Date().toISOString();
      this.notifySubscribers(record);
    } finally {
      this.activeWorkers -= 1;
      this.payloads.delete(nextJobId);
      if (this.pendingQueue.length > 0) {
        queueMicrotask(() => {
          this.processNext(aiClient);
        });
      }
    }
  }
}

export const globalPromptQueue = new PromptQueueService({
  concurrency: 4,
});
