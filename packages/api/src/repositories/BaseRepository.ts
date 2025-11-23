import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import logger from '../utils/logger';
import { SqlParams } from '../types/express';

/**
 * Base repository class providing common database operations
 * All repositories should extend this class
 */
export abstract class BaseRepository {
  protected pool: Pool;

  constructor(pool?: Pool) {
    this.pool = pool || new Pool({
      connectionString:
        process.env.DATABASE_URL ||
        'postgresql://trivy:trivy_dev_pass@localhost:5432/trivy_scanner',
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 2000,
    });
  }

  /**
   * Get a client from the connection pool
   */
  async getClient(): Promise<PoolClient> {
    return this.pool.connect();
  }

  /**
   * Execute a query with automatic client management
   */
  async query<T extends QueryResultRow = any>(text: string, params?: SqlParams): Promise<QueryResult<T>> {
    const client = await this.getClient();
    try {
      const result = await client.query<T>(text, params);
      return result;
    } catch (error) {
      logger.error('Database query error:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Execute a query and return the first row
   */
  async queryOne<T extends QueryResultRow = any>(text: string, params?: SqlParams): Promise<T | null> {
    const result = await this.query<T>(text, params);
    return result.rows[0] || null;
  }

  /**
   * Execute a query and return all rows
   */
  async queryMany<T extends QueryResultRow = any>(text: string, params?: SqlParams): Promise<T[]> {
    const result = await this.query<T>(text, params);
    return result.rows;
  }

  /**
   * Get the row count from a query result safely
   */
  getRowCount(result: QueryResult): number {
    return result.rowCount ?? 0;
  }

  /**
   * Execute a transaction with automatic rollback on error
   */
  async transaction<T>(callback: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.getClient();
    try {
      await client.query('BEGIN');
      const result = await callback(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      logger.error('Transaction error:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Build a dynamic WHERE clause from filter object
   */
  protected buildWhereClause(filters: Record<string, any>, startIndex: number = 1): {
    whereClause: string;
    params: SqlParams;
    nextIndex: number;
  } {
    const conditions: string[] = [];
    const params: SqlParams = [];
    let currentIndex = startIndex;

    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        if (Array.isArray(value) && value.length > 0) {
          const placeholders = value.map(() => `$${currentIndex++}`).join(', ');
          conditions.push(`${key} IN (${placeholders})`);
          params.push(...value);
        } else if (typeof value === 'string' && key.includes('search')) {
          conditions.push(`${key} ILIKE $${currentIndex++}`);
          params.push(`%${value}%`);
        } else {
          conditions.push(`${key} = $${currentIndex++}`);
          params.push(value);
        }
      }
    });

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    return { whereClause, params, nextIndex: currentIndex };
  }

  /**
   * Build pagination clause
   */
  protected buildPaginationClause(page: number, limit: number, currentIndex: number): {
    paginationClause: string;
    params: SqlParams;
    nextIndex: number;
  } {
    const offset = (page - 1) * limit;
    const paginationClause = `LIMIT $${currentIndex} OFFSET $${currentIndex + 1}`;
    return {
      paginationClause,
      params: [limit, offset],
      nextIndex: currentIndex + 2
    };
  }

  /**
   * Build a paginated response
   */
  protected buildPaginatedResponse<T>(
    data: T[],
    total: number,
    page: number,
    limit: number
  ): {
    data: T[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      total_pages: number;
      has_next: boolean;
      has_prev: boolean;
    };
  } {
    const totalPages = Math.ceil(total / limit);
    return {
      data,
      pagination: {
        page,
        limit,
        total,
        total_pages: totalPages,
        has_next: page < totalPages,
        has_prev: page > 1
      }
    };
  }

  /**
   * Close the connection pool
   */
  async close(): Promise<void> {
    await this.pool.end();
  }
}