/**
 * SAP NLQ OData Service - 主入口
 */

import Fastify from 'fastify';
import logger from './utils/logger';
import { registerRoutes } from './api/routes';
import { getConfig } from './config';

// 创建 Fastify 实例
const fastify = Fastify({
  logger: false, // 使用自定义 logger
  disableRequestLogging: false
});

// 添加请求日志
fastify.addHook('onRequest', async (request, reply) => {
  logger.info({
    method: request.method,
    url: request.url,
    id: request.id
  }, 'Incoming request');
});

// 添加响应日志
fastify.addHook('onResponse', async (request, reply) => {
  const elapsed = Date.now() - (request as any).startTime;
  logger.info({
    method: request.method,
    url: request.url,
    statusCode: reply.statusCode,
    responseTime: elapsed
  }, 'Request completed');
});

// 注册路由
const start = async () => {
  try {
    // 注册所有路由
    await registerRoutes(fastify);

    // 获取配置
    const config = getConfig();
    const port = parseInt(process.env.PORT || '3000', 10);
    const host = process.env.HOST || '0.0.0.0';

    // 启动服务器
    await fastify.listen({ port, host });

    logger.info({
      host,
      port,
      env: process.env.NODE_ENV || 'development'
    }, 'SAP NLQ OData Service started');

    // 启动时检查连接
    logger.info('Checking connections...');

    // 尝试连接 SAP
    try {
      const { getConnector } = await import('./core/sap/connector');
      const connector = getConnector();
      const sapConnected = await connector.testConnection();
      if (sapConnected) {
        logger.info('SAP connection: OK');
      } else {
        logger.warn('SAP connection: FAILED (check your credentials)');
      }
    } catch (error) {
      logger.warn({ error: String(error) }, 'SAP connection: FAILED (check your credentials)');
    }

    // 检查 LLM
    try {
      const { getLLMClient } = await import('./core/llm/client');
      const client = getLLMClient();
      if (client) {
        logger.info('LLM client: OK');
      } else {
        logger.warn('LLM client: FAILED');
      }
    } catch (error) {
      logger.warn({ error: String(error) }, 'LLM client: FAILED');
    }

  } catch (error) {
    logger.error({ error: String(error) }, 'Failed to start server');
    process.exit(1);
  }
};

// 优雅关闭
const shutdown = async () => {
  logger.info('Shutting down gracefully...');
  await fastify.close();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

// 启动
start();
