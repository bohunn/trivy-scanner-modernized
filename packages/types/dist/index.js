"use strict";
// Core domain types that are shared across all packages
// Using ISO 8601 string format for dates to ensure consistency across API boundaries
Object.defineProperty(exports, "__esModule", { value: true });
exports.isSeverityLevel = isSeverityLevel;
exports.isWorkloadKind = isWorkloadKind;
exports.isScanStatus = isScanStatus;
exports.toISOString = toISOString;
exports.fromISOString = fromISOString;
// Type guards for runtime type checking
function isSeverityLevel(value) {
    return ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'UNKNOWN'].includes(value);
}
function isWorkloadKind(value) {
    return ['Deployment', 'StatefulSet', 'Pod', 'CronJob'].includes(value);
}
function isScanStatus(value) {
    return ['running', 'completed', 'failed'].includes(value);
}
// Helper function to ensure consistent date handling
function toISOString(date) {
    if (!date)
        return undefined;
    if (typeof date === 'string')
        return date;
    return date.toISOString();
}
function fromISOString(date) {
    if (!date)
        return undefined;
    return new Date(date);
}
