/**
 * SAP 配置类型定义
 */

export interface SapConfig {
  sap: SapConnection;
  llm: LlmConfig;
  cache: CacheConfig;
}

export interface SapConnection {
  baseUrl: string;
  port: number;
  odataCatalogPath: string;
  credentials: {
    username: string;
    password: string;
  };
  ssl: {
    rejectUnauthorized: boolean;
  };
  timeout: number;
}

export interface LlmConfig {
  baseUrl?: string;
  model: string;
  maxTokens: number;
}

export interface CacheConfig {
  services: {
    enabled: boolean;
    ttl: number;
  };
}
