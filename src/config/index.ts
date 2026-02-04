/**
 * 配置加载和管理模块
 */

import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';
import { SapConfig, SapConnection, LlmConfig, CacheConfig } from './sap.config';

// 加载环境变量
dotenv.config();

const CONFIG_PATH = path.join(process.cwd(), 'config', 'sap.config.json');

/**
 * 替换配置字符串中的环境变量占位符
 * 例如: ${SAP_USERNAME} -> process.env.SAP_USERNAME
 */
function replaceEnvVariables(value: any): any {
  if (typeof value === 'string') {
    return value.replace(/\$\{(\w+)\}/g, (_, key) => process.env[key] || '');
  }
  if (Array.isArray(value)) {
    return value.map(replaceEnvVariables);
  }
  if (value && typeof value === 'object') {
    const result: any = {};
    for (const [k, v] of Object.entries(value)) {
      result[k] = replaceEnvVariables(v);
    }
    return result;
  }
  return value;
}

/**
 * 加载配置文件
 */
export function loadConfig(): SapConfig {
  if (!fs.existsSync(CONFIG_PATH)) {
    throw new Error(`Configuration file not found: ${CONFIG_PATH}`);
  }

  const configContent = fs.readFileSync(CONFIG_PATH, 'utf-8');
  const rawConfig: SapConfig = JSON.parse(configContent);

  // 替换环境变量占位符
  const config = replaceEnvVariables(rawConfig) as SapConfig;

  // 允许环境变量覆盖
  if (process.env.SAP_CATALOG_PATH) {
    config.sap.odataCatalogPath = process.env.SAP_CATALOG_PATH;
  }

  // 验证必需配置
  validateConfig(config);

  return config;
}

/**
 * 验证配置完整性
 */
function validateConfig(config: SapConfig): void {
  const errors: string[] = [];

  // 验证 SAP 配置
  if (!config.sap.baseUrl) {
    errors.push('sap.baseUrl is required');
  }
  // 如果环境变量里有，就优先使用环境变量
  const catalogPath = process.env.SAP_CATALOG_PATH || config.sap.odataCatalogPath;
  if (!catalogPath) {
    errors.push('sap.odataCatalogPath is required');
  }
  if (!config.sap.credentials.username) {
    errors.push('sap.credentials.username is required');
  }
  if (!config.sap.credentials.password) {
    errors.push('sap.credentials.password is required');
  }

  // 验证 LLM 配置
  if (!process.env.ANTHROPIC_API_KEY && !process.env.LLM_API_KEY) {
    errors.push('Either ANTHROPIC_API_KEY or LLM_API_KEY environment variable is required');
  }

  if (errors.length > 0) {
    throw new Error(`Configuration validation failed:\n${errors.join('\n')}`);
  }
}

/**
 * 获取完整的 SAP OData 服务 URL
 */
export function getSapServiceUrl(servicePath: string): string {
  const config = loadConfig();
  const { baseUrl, port } = config.sap;

  // 移除 baseUrl 尾部的斜杠
  const cleanBaseUrl = baseUrl.replace(/\/$/, '');

  // 移除 servicePath 开头的斜杠
  const cleanServicePath = servicePath.replace(/^\//, '');

  return port === 443
    ? `${cleanBaseUrl}/${cleanServicePath}`
    : `${cleanBaseUrl}:${port}/${cleanServicePath}`;
}

/**
 * 获取 API Key
 */
export function getLLMApiKey(): string {
  const apiKey = process.env.LLM_API_KEY || process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error('LLM_API_KEY or ANTHROPIC_API_KEY environment variable is not set');
  }
  return apiKey;
}

// 单例配置实例
let cachedConfig: SapConfig | null = null;

export function getConfig(): SapConfig {
  if (!cachedConfig) {
    cachedConfig = loadConfig();
  }
  return cachedConfig;
}
