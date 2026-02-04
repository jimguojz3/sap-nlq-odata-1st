/**
 * Fastify API 路由
 */

import Fastify, { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import cors from '@fastify/cors';
import { getConnector } from '../core/sap/connector';
import { getLLMClient } from '../core/llm/client';
import { createQuerySession, executeQuery, getSession, getActiveSessions } from '../services/query-service';
import {
  getAllServices,
  getServiceById,
  searchServices,
  refreshServices
} from '../services/discovery-service';
import logger from '../utils/logger';
import type {
  HealthResponse,
  ErrorResponse,
  ServicesResponse,
  ServiceDetailResponse
} from './types';

// 请求类型定义
interface QueryRequestBody {
  query: string;
}

interface ExecuteRequestBody {
  serviceId: string;
}

/**
 * 注册所有路由
 */
export async function registerRoutes(fastify: FastifyInstance): Promise<void> {
  // 注册 CORS
  await fastify.register(cors, {
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-session-id']
  });

  // 健康检查
  fastify.get('/api/health', async (request: FastifyRequest, reply: FastifyReply) => {
    const health: HealthResponse = {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      sap: { connected: false },
      llm: { connected: false }
    };

    // 检查 SAP 连接
    try {
      const connector = getConnector();
      health.sap.connected = await connector.testConnection();
      if (!health.sap.connected) {
        health.sap.error = 'Connection test failed. Check logs for details.';
      }
    } catch (error: any) {
      health.sap.connected = false;
      health.sap.error = error.response ?
        `SAP Response Error [${error.response.status}]: ${JSON.stringify(error.response.data)}` :
        `Network Error: ${error.message}`;
    }

    // 检查 LLM 连接（简单检查 API key 是否存在）
    try {
      const client = getLLMClient();
      health.llm.connected = !!client;
    } catch (error) {
      health.llm.connected = false;
      health.llm.error = (error as Error).message;
    }

    const statusCode = health.sap.connected && health.llm.connected ? 200 : 503;
    reply.code(statusCode);
    return health;
  });

  // 自然语言查询 - 匹配服务
  fastify.post('/api/query', async (
    request: FastifyRequest<{ Body: QueryRequestBody }>,
    reply: FastifyReply
  ) => {
    const { query } = request.body;

    if (!query || typeof query !== 'string') {
      reply.code(400);
      return { error: 'Query is required and must be a string' } as ErrorResponse;
    }

    if (query.length > 500) {
      reply.code(400);
      return { error: 'Query too long (max 500 characters)' } as ErrorResponse;
    }

    try {
      const result = await createQuerySession(query);
      return result;
    } catch (error) {
      logger.error({ error: (error as Error).message, query }, 'Query request failed');
      reply.code(500);
      return {
        error: 'Failed to process query',
        message: (error as Error).message
      } as ErrorResponse;
    }
  });

  // 执行查询
  fastify.post('/api/query/execute', async (
    request: FastifyRequest<{ Body: ExecuteRequestBody }>,
    reply: FastifyReply
  ) => {
    const { serviceId } = request.body;

    if (!serviceId) {
      reply.code(400);
      return { error: 'serviceId is required' } as ErrorResponse;
    }

    // 从请求头获取 sessionId
    const sessionId = (request.headers['x-session-id'] || request.headers['x-session-id'.toLowerCase()]) as string;
    if (!sessionId) {
      reply.code(400);
      return { error: 'x-session-id header is required' } as ErrorResponse;
    }

    try {
      const result = await executeQuery(sessionId, serviceId);
      return result;
    } catch (error) {
      logger.error({ error: (error as Error).message, sessionId, serviceId }, 'Execute query failed');
      reply.code(500);
      return {
        error: 'Failed to execute query',
        message: (error as Error).message
      } as ErrorResponse;
    }
  });

  // 获取所有服务
  fastify.get('/api/services', async (request: FastifyRequest, reply: FastifyReply) => {
    const search = request.query as { search?: string };

    try {
      let services;
      if (search.search) {
        services = await searchServices(search.search);
      } else {
        services = await getAllServices();
      }

      const response: ServicesResponse = {
        services: services.map(s => ({
          id: s.id,
          name: s.name,
          technicalName: s.technicalName,
          description: s.description,
          url: s.url,
          entityCount: s.entities.length
        })),
        count: services.length
      };

      return response;
    } catch (error) {
      logger.error({ error: String(error) }, 'Get services failed');
      reply.code(500);
      return {
        error: 'Failed to get services',
        message: (error as Error).message
      } as ErrorResponse;
    }
  });

  // 获取服务详情
  fastify.get('/api/services/:id', async (
    request: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply
  ) => {
    const { id } = request.params;

    try {
      const service = await getServiceById(id);
      if (!service) {
        reply.code(404);
        return { error: 'Service not found' } as ErrorResponse;
      }

      const response: ServiceDetailResponse = {
        id: service.id,
        name: service.name,
        technicalName: service.technicalName,
        description: service.description,
        url: service.url,
        version: service.version,
        entities: service.entities.map(e => ({
          name: e.name,
          type: e.type,
          properties: e.properties,
          keyProperties: e.keyProperties
        }))
      };

      return response;
    } catch (error) {
      logger.error({ error: String(error), id }, 'Get service detail failed');
      reply.code(500);
      return {
        error: 'Failed to get service details',
        message: (error as Error).message
      } as ErrorResponse;
    }
  });

  // 刷新服务列表
  fastify.post('/api/services/refresh', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const services = await refreshServices();
      const response: ServicesResponse = {
        services: services.map(s => ({
          id: s.id,
          name: s.name,
          technicalName: s.technicalName,
          description: s.description,
          url: s.url,
          entityCount: s.entities.length
        })),
        count: services.length
      };

      return response;
    } catch (error) {
      logger.error({ error: String(error) }, 'Refresh services failed');
      reply.code(500);
      return {
        error: 'Failed to refresh services',
        message: (error as Error).message
      } as ErrorResponse;
    }
  });

  // 获取会话信息
  fastify.get('/api/sessions/:id', async (
    request: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply
  ) => {
    const { id } = request.params;
    const session = getSession(id);

    if (!session) {
      reply.code(404);
      return { error: 'Session not found or expired' } as ErrorResponse;
    }

    return session;
  });

  // 获取活跃会话列表
  fastify.get('/api/sessions', async (request: FastifyRequest, reply: FastifyReply) => {
    const sessions = getActiveSessions();
    return {
      count: sessions.length,
      sessions: sessions.map(s => ({
        id: s.id,
        userQuery: s.userQuery,
        status: s.status,
        createdAt: new Date(s.createdAt).toISOString(),
        updatedAt: new Date(s.updatedAt).toISOString()
      }))
    };
  });

  // 404 处理
  fastify.setNotFoundHandler(async (request: FastifyRequest, reply: FastifyReply) => {
    reply.code(404);
    return {
      error: 'Not Found',
      message: `Route ${request.method} ${request.url} not found`
    } as ErrorResponse;
  });

  // 错误处理
  fastify.setErrorHandler(async (error: any, request: FastifyRequest, reply: FastifyReply) => {
    logger.error({ error: String(error), url: request.url, method: request.method }, 'Unhandled error');

    reply.code(error.statusCode || 500);
    return {
      error: 'Internal Server Error',
      message: process.env.NODE_ENV === 'development' ? error.message : 'An error occurred'
    } as ErrorResponse;
  });
}
