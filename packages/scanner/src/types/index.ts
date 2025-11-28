export interface Vulnerability {
  id?: number;
  cve_id: string;
  package_name: string;
  package_version?: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN';
  title?: string;
  description?: string;
  primary_url?: string;
  published_date?: Date;
  fixed_version?: string;
  scanner_type: string;
  first_detected: Date;
  last_seen: Date;
}

export interface Scan {
  id?: number;
  namespace: string;
  scan_label: string;
  status: 'running' | 'completed' | 'failed';
  started_at: Date;
  completed_at?: Date;
  trivy_version?: string;
  scan_config?: any;
}

export interface Workload {
  id?: number;
  scan_id: number;
  namespace: string;
  name: string;
  kind: 'Deployment' | 'StatefulSet' | 'Pod' | 'CronJob';
  image_name?: string;
  image_tag?: string;
  image_created?: Date;
  base_image_created?: Date;
  created_at: Date;
}

export interface VulnerabilityInstance {
  id?: number;
  vulnerability_id: number;
  workload_id: number;
  scan_id: number;
  status: 'open' | 'resolved' | 'false_positive' | 'accepted_risk' | 'triaged';
  created_at: Date;
}

export interface TrivyResult {
  Resources?: TrivyResource[];
}

export interface TrivyResource {
  Kind: string;
  Namespace: string;
  Name: string;
  Error?: string;
  Metadata?: TrivyMetadata[];
  Results?: TrivyVulnResult[];
}

export interface TrivyMetadata {
  RepoTags?: string[];
  ImageConfig?: {
    created: string;
    history: Array<{ created: string }>;
  };
}

export interface TrivyVulnResult {
  Target?: string;
  Class: string;
  Type: string;
  Vulnerabilities?: TrivyVulnerability[];
}

export interface TrivyVulnerability {
  VulnerabilityID: string;
  PkgName: string;
  InstalledVersion: string;
  FixedVersion?: string;
  Severity: string;
  Title?: string;
  Description?: string;
  PrimaryURL?: string;
  PublishedDate?: string;
}

export interface ScanConfig {
  namespaces: { [key: string]: string };
  registries: { [key: string]: string };
  auths: { [key: string]: string };
}
