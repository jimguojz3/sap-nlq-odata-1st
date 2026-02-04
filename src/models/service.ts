/**
 * OData 服务数据模型
 */

export interface ODataService {
  id: string;
  name: string;
  technicalName: string;
  description: string;
  version: string;
  url: string;
  entities: ODataEntity[];
  annotations?: ODataAnnotation[];
}

export interface ODataEntity {
  name: string;
  type: string;
  properties: ODataProperty[];
  keyProperties: string[];
}

export interface ODataProperty {
  name: string;
  type: string;
  nullable: boolean;
  isKey: boolean;
  description?: string;
}

export interface ODataAnnotation {
  term: string;
  value: any;
}

export interface ServiceMatchResult {
  service: ODataService;
  confidence: number;
  reason: string;
}

export interface ODataQuery {
  filter?: string;
  select?: string[];
  expand?: string[];
  orderBy?: Array<{ field: string; direction: 'asc' | 'desc' }>;
  top?: number;
  skip?: number;
}
