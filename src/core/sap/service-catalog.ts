/**
 * SAP 服务目录 - 服务发现与元数据解析
 */

import { XMLParser } from 'fast-xml-parser';
import { getConnector } from './connector';
import { getConfig } from '../../config';
import { ODataService, ODataEntity, ODataProperty } from '../../models/service';
import { servicesCache } from '../../utils/cache';
import logger from '../../utils/logger';

const CACHE_KEY_SERVICES = 'sap:services:all';

/**
 * 解析 OData $metadata XML
 */
function parseMetadata(xmlContent: string): ODataEntity[] {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    textNodeName: '#text'
  });

  const metadata = parser.parse(xmlContent);
  const entities: ODataEntity[] = [];

  // OData V2 格式解析
  const schema = metadata['edmx:Edmx']?.['edmx:DataServices']?.Schema;
  if (!schema) {
    logger.warn('Metadata format not recognized');
    return [];
  }

  // 获取实体类型
  const entityTypes = Array.isArray(schema.EntityType) ? schema.EntityType : (schema.EntityType ? [schema.EntityType] : []);

  // 获取实体集合
  const entitySets = Array.isArray(schema.EntitySet) ? schema.EntitySet : (schema.EntitySet ? [schema.EntitySet] : []);

  for (const entitySet of entitySets) {
    const entityTypeName = entitySet['@_EntityType'];
    const entityTypeNameShort = entityTypeName.replace(/^[^.]+\./, '');
    const entityType = entityTypes.find((et: any) => et['@_Name'] === entityTypeNameShort);

    if (entityType) {
      const properties = parseProperties(entityType.Property || []);
      const keyProperties = parseKeyProperties(entityType.Key?.PropertyRef || []);

      entities.push({
        name: entitySet['@_Name'],
        type: entityTypeName,
        properties,
        keyProperties
      });
    } else {
      entities.push({
        name: entitySet['@_Name'],
        type: entityTypeName,
        properties: [],
        keyProperties: []
      });
    }
  }

  return entities;
}

/**
 * 解析属性
 */
function parseProperties(properties: any[]): ODataProperty[] {
  if (!properties) return [];
  const props = Array.isArray(properties) ? properties : [properties];

  return props.map((prop: any) => ({
    name: prop['@_Name'],
    type: prop['@_Type'],
    nullable: prop['@_Nullable'] === 'true',
    isKey: false,
    description: prop['@_sap:label'] || prop['@_sap:quickinfo'] || ''
  }));
}

/**
 * 解析主键属性
 */
function parseKeyProperties(keyRefs: any[]): string[] {
  if (!keyRefs) return [];
  const refs = Array.isArray(keyRefs) ? keyRefs : [keyRefs];
  return refs.map((ref: any) => ref['@_Name']);
}

const STATIC_SERVICES: ODataService[] = [
  {
    id: 'API_MATERIAL_STOCK_SRV',
    name: '物料库存服务',
    technicalName: 'API_MATERIAL_STOCK_SRV',
    description: '用于查询物料在不同库存地点的数量',
    version: '1.0',
    url: '/sap/opu/odata/sap/API_MATERIAL_STOCK_SRV',
    entities: [
      {
        name: 'A_MaterialStock',
        type: 'EntitySet',
        properties: [
          { name: 'Material', type: 'Edm.String', nullable: false, isKey: true, description: '物料编号' },
          { name: 'to_MatlStkInAcctMod', type: 'NavigationProperty', nullable: false, isKey: false, description: '物料库存明细(必须通过导航属性访问)' }
        ],
        keyProperties: ['Material']
      }
    ]
  }
];

/**
 * 发现所有可用的 OData 服务
 */
export async function discoverServices(): Promise<ODataService[]> {
  // 检查缓存
  const cached = servicesCache.get(CACHE_KEY_SERVICES);
  if (cached) {
    logger.debug('Returning cached services');
    return cached as ODataService[];
  }

  try {
    const connector = getConnector();
    const config = getConfig();
    // 调用 Service Collection
    const catalogPath = config.sap.odataCatalogPath;
    const collectionData = await connector.get(`${catalogPath}/ServiceCollection`);

    const results = collectionData.d?.results || [];

    // 并行获取元数据
    const servicePromises = results.map(async (item: any) => {
      // ... (保持原有 mapping 逻辑)
      const service: ODataService = {
        id: item.ID || item.TechnicalServiceName || item.Name || '',
        name: item.Name || item.TechnicalServiceName || '',
        technicalName: item.TechnicalServiceName || '',
        description: item.Description || '',
        version: item.Version || '1.0',
        url: item.Url || '',
        entities: []
      };
      return service;
    });

    const services = await Promise.all(servicePromises);
    const validServices = [...STATIC_SERVICES, ...services.filter(s => s.id)];

    servicesCache.set(CACHE_KEY_SERVICES, validServices);
    return validServices;

  } catch (error) {
    logger.warn({ error: (error as Error).message }, 'Failed to discover services, falling back to static services');
    return STATIC_SERVICES;
  }
}

/**
 * 获取特定服务的详细信息
 */
export async function getServiceDetails(serviceId: string): Promise<ODataService | null> {
  const services = await discoverServices();
  return services.find(s => s.id === serviceId || s.technicalName === serviceId) || null;
}

/**
 * 清除服务缓存
 */
export function clearServiceCache(): void {
  servicesCache.delete(CACHE_KEY_SERVICES);
  logger.info('Service cache cleared');
}
