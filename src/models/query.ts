/**
 * 查询相关数据模型
 */

import { ODataService, ServiceMatchResult, ODataQuery } from './service';

/**
 * 查询会话状态
 */
export enum QuerySessionStatus {
  MATCHING = 'matching',      // 服务匹配阶段
  CONFIRMED = 'confirmed',    // 服务已确认
  EXECUTED = 'executed',      // 查询已执行
  FAILED = 'failed'           // 查询失败
}

/**
 * 查询会话
 */
export interface QuerySession {
  id: string;
  userQuery: string;
  status: QuerySessionStatus;
  createdAt: number;
  updatedAt: number;
  matchedServices?: ServiceMatchResult[];
  selectedService?: ODataService;
  generatedQuery?: ODataQuery;
  queryResult?: QueryExecutionResult;
  error?: string;
}

/**
 * 查询执行结果
 */
export interface QueryExecutionResult {
  success: boolean;
  data: any[];
  count: number | null;
  totalCount?: number;
  query: {
    serviceId: string;
    entitySet: string;
    url: string;
  };
  error?: string;
}

/**
 * API 请求类型
 */
export interface QueryRequest {
  query: string;
  serviceId?: string;
}

/**
 * API 响应类型 - 匹配阶段
 */
export interface QueryMatchResponse {
  sessionId: string;
  userQuery: string;
  matchedServices: Array<{
    id: string;
    name: string;
    description: string;
    confidence: number;
    reason: string;
  }>;
  summary: string;
  requiresConfirmation: true;
}

/**
 * API 响应类型 - 执行阶段
 */
export interface QueryExecuteResponse {
  sessionId: string;
  userQuery: string;
  serviceId: string;
  serviceName: string;
  query: {
    entitySet: string;
    filter?: string;
    select?: string[];
    top?: number;
  };
  explanation?: string;
  summary?: string;
  results: any[];
  count: number;
  success: boolean;
  error?: string;
}
