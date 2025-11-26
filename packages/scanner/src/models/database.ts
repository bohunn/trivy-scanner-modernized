import { Pool, PoolClient } from 'pg';
import { Scan, Vulnerability, VulnerabilityInstance, Workload } from '../types';

export class Database {
  private pool: Pool;

  constructor() {
    this.pool = new Pool({
      connectionString:
        process.env.DATABASE_URL ||
        'postgresql://trivy:trivy_dev_pass@localhost:5432/trivy_scanner',
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 2000,
    });
  }

  async getClient(): Promise<PoolClient> {
    return this.pool.connect();
  }

  async query(text: string, params?: any[]): Promise<any> {
    const client = await this.getClient();
    try {
      return await client.query(text, params);
    } finally {
      client.release();
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  // Scan operations
  async createScan(scan: Omit<Scan, 'id'>): Promise<number> {
    const result = await this.query(
      `INSERT INTO scans (namespace, scan_label, status, started_at, trivy_version, scan_config)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [
        scan.namespace,
        scan.scan_label,
        scan.status,
        scan.started_at,
        scan.trivy_version,
        scan.scan_config,
      ]
    );
    return result.rows[0].id;
  }

  async updateScanStatus(scanId: number, status: string, completedAt?: Date): Promise<void> {
    if (completedAt) {
      await this.query('UPDATE scans SET status = $1, completed_at = $2 WHERE id = $3', [
        status,
        completedAt,
        scanId,
      ]);
    } else {
      await this.query('UPDATE scans SET status = $1 WHERE id = $2', [status, scanId]);
    }
  }

  // Vulnerability operations
  async upsertVulnerability(vuln: Omit<Vulnerability, 'id'>): Promise<number> {
    const result = await this.query(
      `INSERT INTO vulnerabilities (
        cve_id, package_name, package_version, severity, title, description,
        primary_url, published_date, fixed_version, scanner_type, first_detected, last_seen
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      ON CONFLICT (cve_id, package_name, package_version, scanner_type)
      DO UPDATE SET
        last_seen = $12,
        severity = $4,
        title = $5,
        description = $6,
        primary_url = $7,
        fixed_version = $9
      RETURNING id`,
      [
        vuln.cve_id,
        vuln.package_name,
        vuln.package_version,
        vuln.severity,
        vuln.title,
        vuln.description,
        vuln.primary_url,
        vuln.published_date,
        vuln.fixed_version,
        vuln.scanner_type,
        vuln.first_detected,
        vuln.last_seen,
      ]
    );
    return result.rows[0].id;
  }

  async getVulnerabilityByCveAndPackage(
    cveId: string,
    packageName: string,
    packageVersion: string | undefined,
    scannerType: string
  ): Promise<Vulnerability | null> {
    const result = await this.query(
      'SELECT * FROM vulnerabilities WHERE cve_id = $1 AND package_name = $2 AND package_version = $3 AND scanner_type = $4',
      [cveId, packageName, packageVersion, scannerType]
    );
    return result.rows[0] || null;
  }

  // Workload operations
  async createWorkload(workload: Omit<Workload, 'id'>): Promise<number> {
    const result = await this.query(
      `INSERT INTO workloads (scan_id, namespace, name, kind, image_name, image_tag, image_created, base_image_created, created_at, last_scan_id, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $1, NOW())
       ON CONFLICT (namespace, name, kind)
       DO UPDATE SET
         image_name = COALESCE(EXCLUDED.image_name, workloads.image_name),
         image_tag = COALESCE(EXCLUDED.image_tag, workloads.image_tag),
         image_created = COALESCE(EXCLUDED.image_created, workloads.image_created),
         base_image_created = COALESCE(EXCLUDED.base_image_created, workloads.base_image_created),
         last_scan_id = EXCLUDED.scan_id,
         updated_at = NOW()
       RETURNING id`,
      [
        workload.scan_id,
        workload.namespace,
        workload.name,
        workload.kind,
        workload.image_name,
        workload.image_tag,
        workload.image_created,
        workload.base_image_created,
        workload.created_at,
      ]
    );
    return result.rows[0].id;
  }

  // Vulnerability instance operations
  async createVulnerabilityInstance(instance: Omit<VulnerabilityInstance, 'id'>): Promise<number> {
    const result = await this.query(
      `INSERT INTO vulnerability_instances (vulnerability_id, workload_id, scan_id, status, created_at)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (vulnerability_id, workload_id)
       DO UPDATE SET scan_id = $3, created_at = $5
       RETURNING id`,
      [
        instance.vulnerability_id,
        instance.workload_id,
        instance.scan_id,
        instance.status,
        instance.created_at,
      ]
    );
    return result.rows[0].id;
  }

  // Utility methods
  async getCriticalVulnerabilities(since?: Date): Promise<Vulnerability[]> {
    const query = since
      ? 'SELECT * FROM vulnerabilities WHERE severity = $1 AND first_detected >= $2'
      : 'SELECT * FROM vulnerabilities WHERE severity = $1';

    const params = since ? ['CRITICAL', since] : ['CRITICAL'];
    const result = await this.query(query, params);
    return result.rows;
  }

  async getVulnerabilitiesForEscalation(): Promise<Vulnerability[]> {
    const result = await this.query(`
      SELECT v.* FROM vulnerabilities v
      LEFT JOIN escalations e ON v.id = e.vulnerability_id
      WHERE
        (v.severity = 'CRITICAL' AND v.first_detected < NOW() - INTERVAL '7 days' AND e.id IS NULL)
        OR
        (v.severity = 'HIGH' AND v.first_detected < NOW() - INTERVAL '30 days' AND e.id IS NULL)
    `);
    return result.rows;
  }

  async getScanById(id: number): Promise<Scan | null> {
    const result = await this.query('SELECT * FROM scans WHERE id = $1', [id]);
    return result.rows[0] || null;
  }

  async getWorkloadsByScanId(scanId: number): Promise<Workload[]> {
    const result = await this.query('SELECT * FROM workloads WHERE scan_id = $1', [scanId]);
    return result.rows;
  }

  async getVulnerabilityInstancesByScanId(scanId: number): Promise<VulnerabilityInstance[]> {
    const result = await this.query('SELECT * FROM vulnerability_instances WHERE scan_id = $1', [
      scanId,
    ]);
    return result.rows;
  }

  async getVulnerabilityById(id: number): Promise<Vulnerability | null> {
    const result = await this.query('SELECT * FROM vulnerabilities WHERE id = $1', [id]);
    return result.rows[0] || null;
  }

  async getHighSeverityVulnerabilities(
    scanId: number
  ): Promise<(Vulnerability & { workload_count: number })[]> {
    const result = await this.query(
      `
      SELECT v.*, COUNT(DISTINCT vi.workload_id) as workload_count
      FROM vulnerabilities v
      JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
      WHERE vi.scan_id = $1 AND v.severity IN ('CRITICAL', 'HIGH')
      GROUP BY v.id
    `,
      [scanId]
    );
    return result.rows;
  }

  /**
   * Auto-resolve vulnerability instances that are no longer present in the latest scan for a workload
   * @param workloadId - The workload to check
   * @param scanId - The current scan ID
   * @param currentVulnerabilityIds - Array of vulnerability IDs found in the current scan
   * @returns Number of vulnerability instances auto-resolved
   */
  async autoResolveVulnerabilities(
    workloadId: number,
    scanId: number,
    currentVulnerabilityIds: number[]
  ): Promise<number> {
    // Find all open vulnerability instances for this workload that are NOT in the current scan
    const result = await this.query(
      `
      UPDATE vulnerability_instances
      SET
        status = 'resolved',
        resolved_at = NOW()
      WHERE workload_id = $1
        AND status = 'open'
        AND ($2::integer[] IS NULL OR vulnerability_id != ALL($2::integer[]))
      RETURNING id, vulnerability_id
    `,
      [workloadId, currentVulnerabilityIds.length > 0 ? currentVulnerabilityIds : null]
    );

    // Auto-close any active remediations for the resolved vulnerabilities
    if (result.rows && result.rows.length > 0) {
      const resolvedVulnIds = result.rows.map((r: { vulnerability_id: number }) => r.vulnerability_id);
      await this.autoCloseRemediations(resolvedVulnIds);
    }

    return result.rowCount || 0;
  }

  /**
   * Auto-close active remediations for resolved vulnerabilities
   * @param vulnerabilityIds - Array of vulnerability IDs that have been resolved
   */
  async autoCloseRemediations(vulnerabilityIds: number[]): Promise<void> {
    if (vulnerabilityIds.length === 0) return;

    // Close active remediations
    const closeResult = await this.query(
      `
      UPDATE remediations
      SET
        status = 'completed',
        completed_at = NOW(),
        completion_method = 'auto_resolved',
        updated_at = NOW()
      WHERE vulnerability_id = ANY($1::integer[])
        AND status NOT IN ('completed', 'abandoned')
      RETURNING id
      `,
      [vulnerabilityIds]
    );

    // Add system comment for each closed remediation
    if (closeResult.rows && closeResult.rows.length > 0) {
      for (const row of closeResult.rows) {
        await this.query(
          `
          INSERT INTO remediation_comments (remediation_id, author, comment, created_at)
          VALUES ($1, 'system', 'Remediation automatically closed: vulnerability no longer detected in latest scan.', NOW())
          `,
          [row.id]
        );
      }
    }
  }
}
