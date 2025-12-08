/**
 * Scan result processing and transformation
 */

import {
  TrivyResource,
  TrivyVulnerability,
  Vulnerability,
  Workload,
} from '../types';
import { parseDate } from '../utils';

const SUPPORTED_RESOURCE_KINDS = ['Deployment', 'StatefulSet', 'Pod', 'CronJob'] as const;
type SupportedKind = (typeof SUPPORTED_RESOURCE_KINDS)[number];

/**
 * Checks if a resource kind is supported for scanning
 */
export function isSupportedResourceKind(kind: string): kind is SupportedKind {
  return SUPPORTED_RESOURCE_KINDS.includes(kind as SupportedKind);
}

/**
 * Filters resources to only include supported Kubernetes resource types
 */
export function filterSupportedResources(resources: TrivyResource[]): TrivyResource[] {
  return resources.filter(resource => isSupportedResourceKind(resource.Kind));
}

/**
 * Sanitizes a string by removing HTML tags and control characters
 */
function sanitizeString(str: string | undefined): string | undefined {
  if (!str) return undefined;
  return str
    .replace(/<[^>]*>/g, '') // Remove HTML tags
    .replace(/[\x00-\x1F\x7F]/g, '') // Remove control characters
    .replace(/\n+/g, ' ') // Replace newlines with spaces
    .trim();
}

/**
 * Transforms a Trivy vulnerability into the internal format
 * @throws Error if required fields are missing
 */
export function transformVulnerability(
  trivyVuln: TrivyVulnerability,
  vulnClass: string,
  vulnType: string,
  timestamp: Date
): Omit<Vulnerability, 'id'> {
  // Validate required fields
  if (!trivyVuln.VulnerabilityID || typeof trivyVuln.VulnerabilityID !== 'string') {
    throw new Error('Missing required field: VulnerabilityID');
  }
  if (!trivyVuln.PkgName || typeof trivyVuln.PkgName !== 'string') {
    throw new Error('Missing required field: PkgName');
  }
  if (!trivyVuln.Severity || typeof trivyVuln.Severity !== 'string') {
    throw new Error('Missing required field: Severity');
  }

  return {
    cve_id: trivyVuln.VulnerabilityID,
    package_name: sanitizeString(trivyVuln.PkgName)!,
    package_version: trivyVuln.InstalledVersion,
    severity: trivyVuln.Severity as Vulnerability['severity'],
    title: sanitizeString(trivyVuln.Title),
    description: sanitizeString(trivyVuln.Description),
    primary_url: trivyVuln.PrimaryURL,
    published_date: parseDate(trivyVuln.PublishedDate),
    fixed_version: trivyVuln.FixedVersion,
    scanner_type: `${vulnClass}/${vulnType}`,
    first_detected: timestamp,
    last_seen: timestamp,
  };
}

/**
 * Extracts image information from a Trivy resource
 */
interface ImageInfo {
  imageName?: string;
  imageTag?: string;
  imageCreated?: Date;
  baseImageCreated?: Date;
}

function extractImageInfo(resource: TrivyResource): ImageInfo {
  // Try to get image name from RepoTags in metadata array
  let fullImageName: string | undefined;

  if (Array.isArray(resource.Metadata) && resource.Metadata.length > 0) {
    fullImageName = resource.Metadata[0]?.RepoTags?.[0];
  }

  // Fallback: extract from error message if available
  if (!fullImageName && resource.Error) {
    const imageMatch = resource.Error.match(/unable to find the specified image "([^"]+)"/);
    if (imageMatch) {
      fullImageName = imageMatch[1];
    }
  }

  // Split image name and tag
  let imageName: string | undefined;
  let imageTag: string | undefined;

  if (fullImageName) {
    const lastColonIndex = fullImageName.lastIndexOf(':');
    // Check if colon is part of a port number (e.g., registry:5000/image)
    const hasTag = lastColonIndex > fullImageName.lastIndexOf('/');

    if (hasTag && lastColonIndex !== -1) {
      imageName = fullImageName.substring(0, lastColonIndex);
      imageTag = fullImageName.substring(lastColonIndex + 1);
    } else {
      imageName = fullImageName;
      imageTag = 'latest';
    }
  }

  // Extract image dates from metadata
  const metadata = Array.isArray(resource.Metadata) ? resource.Metadata[0] : undefined;
  const imageConfig = metadata?.ImageConfig;

  return {
    imageName,
    imageTag,
    imageCreated: parseDate(imageConfig?.created),
    baseImageCreated: parseDate(imageConfig?.history?.[0]?.created),
  };
}

/**
 * Transforms a Trivy resource into the internal workload format
 */
export function transformWorkload(
  resource: TrivyResource,
  scanId: number,
  timestamp: Date
): Omit<Workload, 'id'> {
  const imageInfo = extractImageInfo(resource);

  return {
    scan_id: scanId,
    namespace: resource.Namespace,
    name: resource.Name,
    kind: resource.Kind as Workload['kind'],
    image_name: imageInfo.imageName,
    image_tag: imageInfo.imageTag,
    image_created: imageInfo.imageCreated,
    base_image_created: imageInfo.baseImageCreated,
    created_at: timestamp,
  };
}
