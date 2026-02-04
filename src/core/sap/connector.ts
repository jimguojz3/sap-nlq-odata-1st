/**
 * SAP 连接器 - 处理与 SAP 系统的 HTTP 连接
 */

import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios';
import { getConfig } from '../../config';
import logger from '../../utils/logger';

export class SapConnector {
  private client: AxiosInstance;
  private csrfToken: string | null = null;

  constructor() {
    const config = getConfig();
    const { baseUrl, port, credentials, ssl } = config.sap;

    // 构建 base URL，防止用户在 baseUrl 里已经写了端口
    const cleanBaseUrl = baseUrl.replace(/\/$/, '');
    let finalBaseURL = cleanBaseUrl;

    // 只有当 baseUrl 里没有端口，且配置了非标准端口时才拼接
    if (!cleanBaseUrl.match(/:\d+$/)) {
      if (port && port !== 80 && port !== 443) {
        finalBaseURL = `${cleanBaseUrl}:${port}`;
      }
    }

    const isHttps = finalBaseURL.startsWith('https');

    this.client = axios.create({
      baseURL: finalBaseURL,
      timeout: config.sap.timeout,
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

    // 响应拦截器 - 记录日志
    this.client.interceptors.response.use(
      (response) => {
        logger.debug({
          url: response.config.url,
          status: response.status
        }, 'SAP API response');
        return response;
      },
      (error) => {
        logger.error({
          url: error.config?.url,
          status: error.response?.status,
          message: error.message
        }, 'SAP API error');
        return Promise.reject(error);
      }
    );
  }

  /**
   * 获取 CSRF Token
   */
  async getCsrfToken(): Promise<string> {
    try {
      const response = await this.client.get('/sap/opu/odata/iwfnd/catalogservice', {
        headers: {
          'X-CSRF-Token': 'Fetch'
        }
      });

      this.csrfToken = response.headers['x-csrf-token'];
      return this.csrfToken;
    } catch (error) {
      logger.warn('Failed to fetch CSRF token, continuing without it');
      return '';
    }
  }

  /**
   * 发起 GET 请求
   */
  async get<T = any>(path: string, config?: AxiosRequestConfig): Promise<T> {
    const headers: Record<string, string> = {};
    if (this.csrfToken) {
      headers['X-CSRF-Token'] = this.csrfToken;
    }

    const response: AxiosResponse<T> = await this.client.get(path, {
      ...config,
      headers: { ...headers, ...config?.headers }
    });

    return response.data;
  }

  /**
   * 发起 POST 请求
   */
  async post<T = any>(path: string, data?: any, config?: AxiosRequestConfig): Promise<T> {
    const headers: Record<string, string> = {};
    if (this.csrfToken) {
      headers['X-CSRF-Token'] = this.csrfToken;
    }

    const response: AxiosResponse<T> = await this.client.post(path, data, {
      ...config,
      headers: { ...headers, ...config?.headers }
    });

    return response.data;
  }

  /**
   * 测试连接
   */
  async testConnection(): Promise<boolean> {
    const config = getConfig();
    const username = config.sap.credentials.username;
    const maskedUser = username.length > 2 ? `${username.substring(0, 2)}***` : username;

    logger.info({
      url: this.client.defaults.baseURL,
      user: maskedUser,
      authMethod: 'Basic'
    }, 'Attempting to verify SAP connection...');

    try {
      await this.get('/sap/opu/odata/iwfnd/catalogservice');
      return true;
    } catch (error: any) {
      const statusCode = error.response?.status;
      const errorData = error.response ? JSON.stringify(error.response.data).substring(0, 100) : 'No response';

      logger.error({
        url: this.client.defaults.baseURL,
        status: statusCode,
        error: error.message,
        detail: errorData
      }, 'SAP connection test failed');
      throw error;
    }
  }

  /**
   * 获取 OData 服务的完整 URL
   */
  getServiceUrl(servicePath: string): string {
    const config = getConfig();
    const { baseUrl, port } = config.sap;
    const cleanBaseUrl = baseUrl.replace(/\/$/, '');
    const cleanPath = servicePath.replace(/^\//, '');

    return port === 443
      ? `${cleanBaseUrl}/${cleanPath}`
      : `${cleanBaseUrl}:${port}/${cleanPath}`;
  }
}

// 单例实例
let connectorInstance: SapConnector | null = null;

export function getConnector(): SapConnector {
  if (!connectorInstance) {
    connectorInstance = new SapConnector();
  }
  return connectorInstance;
}
