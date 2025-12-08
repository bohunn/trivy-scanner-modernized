/**
 * Config module - configuration loading and management
 */

export { loadTrivyConfig, getDefaultScanOptions } from './trivyConfig';
export type { TrivyConfig, TrivyScanOptions } from './trivyConfig';

export { ScanConfigLoader, loadScanConfig } from './scanConfig';
