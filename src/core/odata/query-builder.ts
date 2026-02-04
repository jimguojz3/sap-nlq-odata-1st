/**
 * OData 查询构建器
 */

import { ODataQuery } from '../../models/service';
import logger from '../../utils/logger';

/**
 * 构建 OData 查询 URL
 */
export function buildODataUrl(
  serviceUrl: string,
  entitySet: string,
  query: ODataQuery
): string {
  // 移除 URL 尾部的斜杠
  const cleanServiceUrl = serviceUrl.replace(/\/$/, '');

  // 构建查询参数
  const params: string[] = [];

  if (query.filter) {
    params.push(`$filter=${encodeURIComponent(query.filter)}`);
  }

  if (query.select && query.select.length > 0) {
    params.push(`$select=${query.select.join(',')}`);
  }

  if (query.expand && query.expand.length > 0) {
    params.push(`$expand=${query.expand.join(',')}`);
  }

  if (query.orderBy && query.orderBy.length > 0) {
    const orderByStr = query.orderBy
      .map(o => `${o.field} ${o.direction}`)
      .join(',');
    params.push(`$orderby=${orderByStr}`);
  }

  if (query.top !== undefined) {
    params.push(`$top=${query.top}`);
  }

  if (query.skip !== undefined) {
    params.push(`$skip=${query.skip}`);
  }

  // 组合 URL
  const queryString = params.length > 0 ? `?${params.join('&')}` : '';
  return `${cleanServiceUrl}/${entitySet}${queryString}`;
}

/**
 * OData 过滤器构建器
 */
export class ODataFilterBuilder {
  private conditions: string[] = [];

  eq(field: string, value: any): this {
    this.conditions.push(`${field} eq ${this.formatValue(value)}`);
    return this;
  }

  ne(field: string, value: any): this {
    this.conditions.push(`${field} ne ${this.formatValue(value)}`);
    return this;
  }

  gt(field: string, value: any): this {
    this.conditions.push(`${field} gt ${this.formatValue(value)}`);
    return this;
  }

  ge(field: string, value: any): this {
    this.conditions.push(`${field} ge ${this.formatValue(value)}`);
    return this;
  }

  lt(field: string, value: any): this {
    this.conditions.push(`${field} lt ${this.formatValue(value)}`);
    return this;
  }

  le(field: string, value: any): this {
    this.conditions.push(`${field} le ${this.formatValue(value)}`);
    return this;
  }

  contains(field: string, value: string): this {
    this.conditions.push(`contains(${field}, '${this.escapeValue(value)}')`);
    return this;
  }

  startsWith(field: string, value: string): this {
    this.conditions.push(`startswith(${field}, '${this.escapeValue(value)}')`);
    return this;
  }

  endsWith(field: string, value: string): this {
    this.conditions.push(`endswith(${field}, '${this.escapeValue(value)}')`);
    return this;
  }

  and(): this {
    if (this.conditions.length >= 2) {
      const last = this.conditions.pop()!;
      const secondLast = this.conditions.pop()!;
      this.conditions.push(`(${secondLast} and ${last})`);
    }
    return this;
  }

  or(): this {
    if (this.conditions.length >= 2) {
      const last = this.conditions.pop()!;
      const secondLast = this.conditions.pop()!;
      this.conditions.push(`(${secondLast} or ${last})`);
    }
    return this;
  }

  build(): string {
    return this.conditions.join(' and ');
  }

  private formatValue(value: any): string {
    if (typeof value === 'string') {
      // 检查是否是日期格式
      if (value.match(/^\d{4}-\d{2}-\d{2}$/)) {
        return `datetime'${value}'`;
      }
      if (value.match(/^\d{4}-\d{2}-\d{2}T/)) {
        return `datetime'${value}'`;
      }
      return `'${this.escapeValue(value)}'`;
    }
    if (value === null || value === undefined) {
      return 'null';
    }
    if (typeof value === 'boolean') {
      return value ? 'true' : 'false';
    }
    return String(value);
  }

  private escapeValue(value: string): string {
    return value.replace(/'/g, "''");
  }
}

/**
 * 验证 OData 查询参数
 */
export function validateQuery(query: ODataQuery, errors: string[] = []): boolean {
  const allErrors: string[] = [];

  // 验证 filter
  if (query.filter) {
    // 基本语法检查
    if (query.filter.length > 2000) {
      allErrors.push('Filter expression too long');
    }
  }

  // 验证 top
  if (query.top !== undefined) {
    if (query.top < 1 || query.top > 10000) {
      allErrors.push('Top must be between 1 and 10000');
    }
  }

  // 验证 skip
  if (query.skip !== undefined) {
    if (query.skip < 0) {
      allErrors.push('Skip must be non-negative');
    }
  }

  // 验证 select
  if (query.select && query.select.length > 0) {
    for (const field of query.select) {
      if (!field.match(/^[a-zA-Z_][a-zA-Z0-9_]*$/)) {
        allErrors.push(`Invalid select field: ${field}`);
      }
    }
  }

  if (allErrors.length > 0) {
    logger.warn({ errors: allErrors }, 'Query validation failed');
    errors.push(...allErrors);
    return false;
  }

  return true;
}

/**
 * 格式化 OData 响应数据
 */
export function formatODataResponse(data: any): any {
  // OData V2 格式: { d: { results: [...] } }
  if (data && data.d && Array.isArray(data.d.results)) {
    return data.d.results;
  }

  // OData V2 单个对象: { d: { ... } }
  if (data && data.d && !Array.isArray(data.d.results)) {
    return data.d;
  }

  // OData V4 格式: { value: [...] }
  if (data && Array.isArray(data.value)) {
    return data.value;
  }

  // 直接返回数据
  return data;
}

/**
 * 获取 OData 响应中的记录总数
 */
export function getODataCount(data: any): number | null {
  // OData V2: data.d.__count 或 data.d.results.length
  if (data && data.d) {
    if (data.d.__count !== undefined) {
      return parseInt(data.d.__count, 10);
    }
    if (Array.isArray(data.d.results)) {
      return data.d.results.length;
    }
  }

  // OData V4: data['@odata.count'] 或 data.value.length
  if (data && data['@odata.count'] !== undefined) {
    return parseInt(data['@odata.count'], 10);
  }
  if (data && Array.isArray(data.value)) {
    return data.value.length;
  }

  return null;
}
