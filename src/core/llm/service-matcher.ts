/**
 * 服务匹配逻辑
 */

import { getLLMClient } from './client';
import { getServiceMatchingPrompt, getQueryGenerationPrompt } from './prompts';
import { ODataService, ServiceMatchResult, ODataQuery } from '../../models/service';
import logger from '../../utils/logger';

/**
 * 服务匹配结果
 */
export interface MatchingResponse {
  matchedServices: ServiceMatchResult[];
  summary: string;
}

/**
 * 查询生成结果
 */
export interface QueryGenerationResponse {
  entitySet: string;
  query: ODataQuery;
  explanation: string;
}

/**
 * 根据用户查询匹配最相关的服务
 */
export async function matchServices(
  userQuery: string,
  availableServices: ODataService[]
): Promise<MatchingResponse> {
  if (availableServices.length === 0) {
    return {
      matchedServices: [],
      summary: '没有可用的 OData 服务'
    };
  }

  try {
    const llmClient = getLLMClient();
    const systemPrompt = getServiceMatchingPrompt(availableServices);

    const result = await llmClient.sendJsonMessage<any>(
      `请为以下用户查询匹配最相关的 OData 服务：

用户查询: "${userQuery}"

请只返回 JSON 格式的结果，不要有其他说明。`,
      systemPrompt
    );

    const matchResults: ServiceMatchResult[] = [];
    if (result && Array.isArray(result.matchedServices)) {
      for (const match of result.matchedServices) {
        const service = availableServices.find(s => s.id === match.id || s.technicalName === match.id);
        if (service) {
          matchResults.push({
            service,
            confidence: match.confidence || 0,
            reason: match.reason || ''
          });
        }
      }
    }

    logger.info({
      query: userQuery,
      matched: matchResults.length
    }, 'Service matching completed');

    return {
      matchedServices: matchResults.slice(0, 3),
      summary: result.summary || `找到 ${matchResults.length} 个服务`
    };
  } catch (error) {
    logger.error({ error: (error as Error).message, query: userQuery }, 'Failed to match services');

    // 降级：简单的关键词匹配
    return fallbackMatchServices(userQuery, availableServices);
  }
}

/**
 * 降级服务匹配（简单的关键词匹配）
 */
function fallbackMatchServices(
  userQuery: string,
  availableServices: ODataService[]
): MatchingResponse {
  const queryLower = userQuery.toLowerCase();
  const keywords = extractKeywords(queryLower);

  const scored = availableServices.map(service => {
    let score = 0;
    const reasons: string[] = [];

    // 名称匹配
    if (service.name.toLowerCase().includes(queryLower) ||
      service.technicalName.toLowerCase().includes(queryLower)) {
      score += 0.8;
      reasons.push('服务名称匹配');
    }

    // 描述匹配
    if (service.description && service.description.toLowerCase().includes(queryLower)) {
      score += 0.6;
      reasons.push('服务描述匹配');
    }

    // 实体名称匹配
    for (const entity of service.entities) {
      if (entity.name.toLowerCase().includes(queryLower)) {
        score += 0.7;
        reasons.push(`实体 "${entity.name}" 匹配`);
        break;
      }
    }

    // 关键词匹配
    for (const keyword of keywords) {
      if (service.name.toLowerCase().includes(keyword) ||
        service.technicalName.toLowerCase().includes(keyword)) {
        score += 0.3;
        reasons.push(`关键词 "${keyword}" 匹配`);
      }
    }

    return {
      service,
      confidence: Math.min(score, 1),
      reason: reasons.join('; ') || '部分匹配'
    };
  });

  // 排序并取 Top 3
  const topServices = scored
    .filter(s => s.confidence > 0.2)
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, 3);

  return {
    matchedServices: topServices,
    summary: `基于关键词匹配找到 ${topServices.length} 个相关服务`
  };
}

/**
 * 提取查询中的关键词
 */
function extractKeywords(query: string): string[] {
  // 常见的 SAP 业务领域关键词
  const domainKeywords = [
    'order', 'sales', 'purchase', 'customer', 'vendor', 'product', 'material',
    'invoice', 'payment', 'account', 'financial', 'inventory', 'stock',
    'delivery', 'shipment', 'quotation', 'contract', 'employee', 'supplier'
  ];

  const found = domainKeywords.filter(kw => query.includes(kw));
  return found;
}

/**
 * 生成 OData 查询
 */
export async function generateQuery(
  userQuery: string,
  service: ODataService
): Promise<QueryGenerationResponse> {
  try {
    const llmClient = getLLMClient();
    const systemPrompt = getQueryGenerationPrompt(userQuery, service);

    const result = await llmClient.sendJsonMessage<QueryGenerationResponse>(
      `请根据用户查询生成 OData 查询参数。只返回 JSON 格式，不要有其他说明。`,
      systemPrompt
    );

    logger.info({
      serviceId: service.id,
      entitySet: result.entitySet
    }, 'OData query generated');

    return result;
  } catch (error) {
    logger.error({ error: (error as Error).message, serviceId: service.id }, 'Failed to generate query');
    throw error;
  }
}
