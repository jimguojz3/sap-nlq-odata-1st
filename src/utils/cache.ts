/**
 * 简单的内存缓存工具
 */

import logger from './logger';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export class Cache<T> {
  private entries: Map<string, CacheEntry<T>>;
  private defaultTtl: number;

  constructor(defaultTtlMs: number = 3600000) {
    this.entries = new Map();
    this.defaultTtl = defaultTtlMs;

    // 定期清理过期缓存
    setInterval(() => this.cleanup(), 60000);
  }

  set(key: string, value: T, ttl?: number): void {
    const expiresAt = Date.now() + (ttl || this.defaultTtl);
    this.entries.set(key, { value, expiresAt });
    logger.debug({ key, expiresAt }, 'Cache set');
  }

  get(key: string): T | null {
    const entry = this.entries.get(key);

    if (!entry) {
      return null;
    }

    if (Date.now() > entry.expiresAt) {
      this.entries.delete(key);
      return null;
    }

    return entry.value;
  }

  has(key: string): boolean {
    return this.get(key) !== null;
  }

  delete(key: string): boolean {
    return this.entries.delete(key);
  }

  clear(): void {
    this.entries.clear();
    logger.debug('Cache cleared');
  }

  size(): number {
    return this.entries.size;
  }

  /**
   * 清理过期缓存
   */
  private cleanup(): void {
    const now = Date.now();
    let cleaned = 0;

    for (const [key, entry] of this.entries.entries()) {
      if (now > entry.expiresAt) {
        this.entries.delete(key);
        cleaned++;
      }
    }

    if (cleaned > 0) {
      logger.debug({ cleaned }, 'Cache cleanup completed');
    }
  }
}

// 全局服务缓存实例
export const servicesCache = new Cache<any>(3600000); // 1小时TTL
