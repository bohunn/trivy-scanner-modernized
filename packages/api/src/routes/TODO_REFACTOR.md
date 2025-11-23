# Routes Still Needing Refactoring

## reports.ts
- Still uses old database.ts
- Needs methods added to MetricsService:
  - getExecutiveSummaryReport
  - getVulnerabilityReport
  - getComplianceReport
  - convertToCSV

## scanIngest.ts
- Uses raw database transactions
- Complex ingestion logic
- Needs dedicated ScanIngestionService with transaction support