import { Request, Response } from 'express';

// User context from OAuth2 proxy headers
export interface UserContext {
  username: string;
  email: string;
  groups: string[];
  displayName?: string;
  accessToken?: string;
}

// Base interfaces for typed requests
export interface TypedRequest<TBody = any, TQuery = any, TParams = Record<string, any>> extends Omit<Request, 'body' | 'query' | 'params'> {
  body: TBody;
  query: TQuery;
  params: TParams;
  user?: UserContext;
}

export interface TypedResponse<TData = any> extends Response {
  json(data: TData): this;
}

// Common response types
export interface SuccessResponse<T = any> {
  message?: string;
  data?: T;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}

export interface ErrorResponse {
  error: string;
  message?: string;
  details?: any;
}

// Vulnerability specific types
export interface VulnerabilityFilters {
  severity?: string[];
  status?: string[];
  namespace?: string;
  workload?: string;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

// Triage specific types
export interface TriageSessionFilters {
  status?: string;
  prepLead?: string;
  startDate?: string;
  endDate?: string;
}

// Report specific types
export interface ReportParams {
  namespace?: string;
  startDate?: string;
  endDate?: string;
  severity?: string[];
  days?: number;
}

// Dashboard specific types
export interface DashboardParams {
  namespace?: string;
  startDate?: string;
  endDate?: string;
}

// SQL parameter types
export type SqlParam = string | number | boolean | Date | string[] | number[] | null | undefined;
export type SqlParams = SqlParam[];