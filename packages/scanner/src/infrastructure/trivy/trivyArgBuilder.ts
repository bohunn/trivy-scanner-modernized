/**
 * Trivy CLI argument builder
 */

import { TrivyScanOptions, getDefaultScanOptions } from '../../config';

export interface TrivyArgBuilderConfig {
  cacheDir: string;
  options?: Partial<TrivyScanOptions>;
}

/**
 * Builds command-line arguments for Trivy CLI
 */
export class TrivyArgBuilder {
  private readonly cacheDir: string;
  private readonly options: TrivyScanOptions;

  constructor(config: TrivyArgBuilderConfig) {
    this.cacheDir = config.cacheDir;
    this.options = { ...getDefaultScanOptions(), ...config.options };
  }

  /**
   * Builds arguments for kubernetes namespace scanning
   */
  buildK8sScanArgs(namespace: string, outputPath: string): string[] {
    return [
      'k8s',
      ...this.buildBaseArgs(),
      `--include-namespaces=${namespace}`,
      '--output',
      outputPath,
    ];
  }

  /**
   * Builds arguments for downloading vulnerability database
   */
  buildDbDownloadArgs(dbRepo: string): string[] {
    return [
      'image',
      '--download-db-only',
      `--db-repository=${dbRepo}`,
      `--cache-dir=${this.cacheDir}`,
    ];
  }

  /**
   * Builds arguments for downloading Java database
   */
  buildJavaDbDownloadArgs(javaDbRepo: string): string[] {
    return [
      'image',
      '--download-java-db-only',
      `--java-db-repository=${javaDbRepo}`,
      `--cache-dir=${this.cacheDir}`,
    ];
  }

  /**
   * Builds base scanning arguments used across all scan types
   */
  private buildBaseArgs(): string[] {
    const args: string[] = [
      `--scanners=${this.options.scanners}`,
      `--report=${this.options.report}`,
      `--format=${this.options.format}`,
      `--severity=${this.options.severity}`,
      '--disable-node-collector',
      '--no-progress',
      '--skip-db-update',
      '--skip-java-db-update',
      `--cache-dir=${this.cacheDir}`,
      `--timeout=${this.options.timeout}`,
    ];

    return args;
  }
}
