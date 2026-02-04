/**
 * OData 查询执行器
 */

import axios, { AxiosInstance } from 'axios';
import * as https from 'https';
import { getConnector } from '../sap/connector';
import { buildODataUrl, formatODataResponse, getODataCount, ODataFilterBuilder } from './query-builder';
import { ODataQuery, ODataService } from '../../models/service';
import { getConfig } from '../../config';
import logger from '../../utils/logger';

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
 * 查询执行器
 */
export class ODataExecutor {
  private connector: ReturnType<typeof getConnector>;
  private client: AxiosInstance;

  constructor() {
    this.connector = getConnector();
    const config = getConfig();

    // 创建独立的 axios 实例用于 OData 查询
    const { baseUrl, port, credentials, ssl, timeout } = config.sap;
    const cleanBaseUrl = baseUrl.replace(/\/$/, '');
    let finalBaseURL = cleanBaseUrl;

    if (!cleanBaseUrl.match(/:\d+$/)) {
      if (port && port !== 80 && port !== 443) {
        finalBaseURL = `${cleanBaseUrl}:${port}`;
      }
    }

    const isHttps = finalBaseURL.startsWith('https');

    this.client = axios.create({
      baseURL: finalBaseURL,
      timeout: timeout || 30000,
      httpsAgent: isHttps ? new (require('https')).Agent({
        rejectUnauthorized: ssl.rejectUnauthorized
      }) : undefined,
      httpAgent: !isHttps ? new (require('http')).Agent() : undefined,
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      auth: {
        username: credentials.username,
        password: credentials.password
      }
    });
  }

  /**
   * 执行 OData 查询
   */
  async executeQuery(
    service: ODataService,
    entitySet: string,
    query: ODataQuery
  ): Promise<QueryExecutionResult> {
    try {
      // 检查 entitySet 是否已经是具有 Key 定位或导航属性的复合路径
      let queryUrl = '';
      if (entitySet.includes('(') || entitySet.includes('/')) {
        const cleanServiceUrl = service.url.replace(/\/$/, '');
        // 确保不会有两个斜杠
        const cleanEntitySet = entitySet.replace(/^\//, '');
        queryUrl = `${cleanServiceUrl}/${cleanEntitySet}`;

        // 只有在非导航属性路径下才追加 select，防止 SAP 报 404 或返回空
        if (entitySet.includes('to_MatlStkInAcctMod')) {
          // 跳过 select，获取全量字段确保稳定
        } else if (query.select && query.select.length > 0) {
          queryUrl += `?$select=${query.select.join(',')}`;
        }
      } else {
        queryUrl = buildODataUrl(service.url, entitySet, query);
      }

      logger.info({
        serviceId: service.id,
        entitySet,
        url: queryUrl
      }, 'Executing OData query');

      const response = await this.client.get(queryUrl, {
        headers: {
          'Accept': 'application/json,application/atom+xml'
        }
      });

      const data = formatODataResponse(response.data);
      const count = getODataCount(response.data);

      logger.info({
        serviceId: service.id,
        entitySet,
        count: count || (Array.isArray(data) ? data.length : 1)
      }, 'OData query executed successfully');

      return {
        success: true,
        data: Array.isArray(data) ? data : [data],
        count: count || (Array.isArray(data) ? data.length : 1),
        totalCount: count,
        query: {
          serviceId: service.id,
          entitySet,
          url: queryUrl
        }
      };
    } catch (error) {
      const errorMessage = this.handleError(error);
      logger.error({
        serviceId: service.id,
        entitySet,
        error: errorMessage
      }, 'Failed to execute OData query');

      return {
        success: false,
        data: [],
        count: null,
        query: {
          serviceId: service.id,
          entitySet,
          url: ''
        },
        error: errorMessage
      };
    }
  }

  /**
   * 执行原始 URL 查询
   */
  async executeRawUrl(url: string): Promise<QueryExecutionResult> {
    try {
      logger.info({ url }, 'Executing raw OData query');

      const response = await this.client.get(url, {
        headers: {
          'Accept': 'application/json,application/atom+xml'
        }
      });

      const data = formatODataResponse(response.data);
      const count = getODataCount(response.data);

      return {
        success: true,
        data: Array.isArray(data) ? data : [data],
        count: count || (Array.isArray(data) ? data.length : 1),
        totalCount: count,
        query: {
          serviceId: 'unknown',
          entitySet: 'unknown',
          url
        }
      };
    } catch (error) {
      const errorMessage = this.handleError(error);
      logger.error({ url, error: errorMessage }, 'Failed to execute raw query');

      return {
        success: false,
        data: [],
        count: null,
        query: {
          serviceId: 'unknown',
          entitySet: 'unknown',
          url
        },
        error: errorMessage
      };
    }
  }

  /**
   * 测试服务连接
   */
  async testService(serviceUrl: string): Promise<boolean> {
    try {
      await this.client.get(serviceUrl);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * 处理错误
   */
  private handleError(error: any): string {
    if (error.response) {
      const status = error.response.status;
      const data = error.response.data;

      if (data && data.error) {
        return `[${status}] ${data.error.message || data.error}`;
      }
      return `[${status}] ${error.message}`;
    }

    if (error.request) {
      return 'No response received from server';
    }

    return error.message || 'Unknown error';
  }
}

// 单例实例
let executorInstance: ODataExecutor | null = null;

export function getExecutor(): ODataExecutor {
  if (!executorInstance) {
    executorInstance = new ODataExecutor();
  }
  return executorInstance;
}

// 导出辅助函数
export { buildODataUrl, formatODataResponse, getODataCount, ODataFilterBuilder } from './query-builder';
