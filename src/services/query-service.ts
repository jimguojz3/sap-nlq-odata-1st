/**
 * 查询业务服务
 */

import { v4 as uuidv4 } from 'uuid';
import { matchServices, generateQuery } from '../core/llm/service-matcher';
import { getExecutor } from '../core/odata/executor';
import { getAllServices, getServiceById } from './discovery-service';
import {
  QuerySession,
  QuerySessionStatus,
  QueryMatchResponse,
  QueryExecuteResponse,
  QueryExecutionResult
} from '../models/query';
import { ODataService } from '../models/service';
import logger from '../utils/logger';

/**
 * 查询会话存储（内存中，生产环境应使用数据库）
 */
const sessions = new Map<string, QuerySession>();

/**
 * 清理过期会话（超过 30 分钟）
 */
setInterval(() => {
  const now = Date.now();
  const maxAge = 30 * 60 * 1000; // 30 分钟

  for (const [id, session] of sessions.entries()) {
    if (now - session.updatedAt > maxAge) {
      sessions.delete(id);
      logger.debug({ sessionId: id }, 'Expired session removed');
    }
  }
}, 5 * 60 * 1000); // 每 5 分钟检查一次

/**
 * 创建新的查询会话并匹配服务
 */
export async function createQuerySession(userQuery: string): Promise<QueryMatchResponse> {
  try {
    const sessionId = uuidv4();
    const now = Date.now();

    // 获取可用服务
    const services = await getAllServices();

    // 匹配服务
    const matchingResult = await matchServices(userQuery, services);

    // 创建会话
    const session: QuerySession = {
      id: sessionId,
      userQuery,
      status: matchingResult.matchedServices.length > 0
        ? QuerySessionStatus.MATCHING
        : QuerySessionStatus.FAILED,
      createdAt: now,
      updatedAt: now,
      matchedServices: matchingResult.matchedServices
    };

    if (matchingResult.matchedServices.length === 0) {
      session.error = '没有找到匹配的 OData 服务';
    }

    sessions.set(sessionId, session);

    logger.info({
      sessionId,
      query: userQuery,
      matchedCount: matchingResult.matchedServices.length
    }, 'Query session created');

    return {
      sessionId,
      userQuery,
      matchedServices: matchingResult.matchedServices.map(s => ({
        id: s.service.id,
        name: s.service.name,
        description: s.service.description || '',
        confidence: s.confidence,
        reason: s.reason
      })),
      summary: matchingResult.summary,
      requiresConfirmation: true
    };
  } catch (error) {
    logger.error({ error: (error as Error).message, query: userQuery }, 'Failed to create query session');
    throw new Error('Failed to process query: ' + (error as Error).message);
  }
}

/**
 * 执行确认的查询
 */
export async function executeQuery(
  sessionId: string,
  serviceId: string
): Promise<QueryExecuteResponse> {
  const session = sessions.get(sessionId);

  if (!session) {
    throw new Error('Invalid or expired session ID');
  }

  if (session.status === QuerySessionStatus.EXECUTED) {
    // 如果已经执行过，返回缓存的结果
    if (session.queryResult) {
      return buildExecuteResponse(session, session.queryResult);
    }
  }

  try {
    // 获取服务详情
    const service = await getServiceById(serviceId);
    if (!service) {
      throw new Error(`Service not found: ${serviceId}`);
    }

    session.selectedService = service;
    session.updatedAt = Date.now();

    // 生成 OData 查询
    logger.info({
      sessionId,
      serviceId,
      query: session.userQuery
    }, 'Generating OData query');

    const queryResult = await generateQuery(session.userQuery, service);

    session.generatedQuery = queryResult.query;

    // 执行查询
    const executor = getExecutor();
    const executionResult = await executor.executeQuery(
      service,
      queryResult.entitySet,
      queryResult.query
    );

    session.queryResult = executionResult;
    session.status = executionResult.success
      ? QuerySessionStatus.EXECUTED
      : QuerySessionStatus.FAILED;
    session.updatedAt = Date.now();

    if (!executionResult.success) {
      session.error = executionResult.error || 'Query execution failed';
    } else {
      // 尝试生成结果总结 (NLQ 的最后一步)
      try {
        const { getLLMClient } = await import('../core/llm/client');
        const { getResultSummaryPrompt } = await import('../core/llm/prompts');
        const llmClient = getLLMClient();

        const summaryPrompt = getResultSummaryPrompt(
          session.userQuery,
          serviceId,
          executionResult.count || 0,
          executionResult.data
        );

        const summary = await llmClient.sendMessage(
          "请根据数据总结查询结果，只返回一两句话。",
          summaryPrompt
        );

        session.error = undefined; // 确保没有错误
        (executionResult as any).summary = summary;
      } catch (summaryError) {
        logger.warn({ error: String(summaryError) }, 'Failed to generate result summary, skipping');
      }
    }

    return buildExecuteResponse(session, executionResult);
  } catch (error) {
    logger.error({
      sessionId,
      serviceId,
      error: (error as Error).message
    }, 'Failed to execute query');

    session.status = QuerySessionStatus.FAILED;
    session.error = (error as Error).message;
    session.updatedAt = Date.now();

    throw error;
  }
}

/**
 * 构建执行响应
 */
function buildExecuteResponse(
  session: QuerySession,
  executionResult: QueryExecutionResult
): QueryExecuteResponse {
  return {
    sessionId: session.id,
    userQuery: session.userQuery,
    serviceId: executionResult.query.serviceId,
    serviceName: session.selectedService?.name || executionResult.query.serviceId,
    query: {
      entitySet: executionResult.query.entitySet,
      filter: session.generatedQuery?.filter,
      select: session.generatedQuery?.select,
      top: session.generatedQuery?.top
    },
    results: executionResult.data,
    count: executionResult.count || 0,
    summary: (executionResult as any).summary,
    success: executionResult.success,
    error: executionResult.error
  };
}

/**
 * 获取会话状态
 */
export function getSession(sessionId: string): QuerySession | null {
  return sessions.get(sessionId) || null;
}

/**
 * 删除会话
 */
export function deleteSession(sessionId: string): boolean {
  return sessions.delete(sessionId);
}

/**
 * 获取所有活跃会话
 */
export function getActiveSessions(): QuerySession[] {
  return Array.from(sessions.values());
}
