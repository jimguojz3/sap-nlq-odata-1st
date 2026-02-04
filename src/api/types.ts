/**
 * API 类型定义
 */

export interface HealthResponse {
  status: 'healthy' | 'unhealthy';
  timestamp: string;
  sap: {
    connected: boolean;
    error?: string;
  };
  llm: {
    connected: boolean;
    error?: string;
  };
}

export interface ErrorResponse {
  error: string;
  message: string;
  statusCode?: number;
}

export interface ServicesResponse {
  services: Array<{
    id: string;
    name: string;
    technicalName: string;
    description: string;
    url: string;
    entityCount: number;
  }>;
  count: number;
}

export interface ServiceDetailResponse {
  id: string;
  name: string;
  technicalName: string;
  description: string;
  url: string;
  version: string;
  entities: Array<{
    name: string;
    type: string;
    properties: Array<{
      name: string;
      type: string;
      nullable: boolean;
      isKey: boolean;
      description?: string;
    }>;
    keyProperties: string[];
  }>;
}
