/**
 * 服务发现业务服务
 */

import { discoverServices, getServiceDetails, clearServiceCache } from '../core/sap/service-catalog';
import { ODataService } from '../models/service';
import logger from '../utils/logger';

/**
 * 获取所有可用的 OData 服务
 */
export async function getAllServices(): Promise<ODataService[]> {
  try {
    const services = await discoverServices();
    logger.info(`Retrieved ${services.length} services`);
    return services;
  } catch (error) {
    logger.warn({ error: (error as Error).message }, 'Failed to get services from SAP, might be using static services only');
    // 即使核心发现失败，discoverServices 内部现在应该已经处理了 fallback
    // 但为了保险，我们在这里再次尝试调用，看看能不能拿到静态列表
    try {
      return await discoverServices();
    } catch {
      return [];
    }
  }
}

/**
 * 根据 ID 获取服务详情
 */
export async function getServiceById(serviceId: string): Promise<ODataService | null> {
  try {
    const service = await getServiceDetails(serviceId);
    return service;
  } catch (error) {
    logger.error({ serviceId, error: (error as Error).message }, 'Failed to get service by ID');
    return null;
  }
}

/**
 * 清除服务缓存并重新加载
 */
export async function refreshServices(): Promise<ODataService[]> {
  try {
    clearServiceCache();
    logger.info('Service cache cleared, refreshing...');
    return await getAllServices();
  } catch (error) {
    logger.error({ error: (error as Error).message }, 'Failed to refresh services');
    throw new Error('Failed to refresh services');
  }
}

/**
 * 搜索服务（按名称或描述）
 */
export async function searchServices(searchTerm: string): Promise<ODataService[]> {
  const services = await getAllServices();
  const term = searchTerm.toLowerCase();

  return services.filter(service =>
    service.name.toLowerCase().includes(term) ||
    service.technicalName.toLowerCase().includes(term) ||
    (service.description && service.description.toLowerCase().includes(term)) ||
    service.entities.some(e => e.name.toLowerCase().includes(term))
  );
}
