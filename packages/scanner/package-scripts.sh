#!/bin/bash

# Test runner scripts for CI/CD

set -e

echo "🧪 Running Trivy Scanner Tests"

# Install dependencies
echo "📦 Installing dependencies..."
npm ci

# Run linting
echo "🔍 Running ESLint..."
npm run lint

# Run TypeScript compilation check
echo "🔨 Checking TypeScript compilation..."
npm run build

# Run unit tests with coverage
echo "🧪 Running unit tests with coverage..."
npm run test:coverage

# Check coverage thresholds
echo "📊 Checking coverage requirements..."
COVERAGE_THRESHOLD=80

# Extract coverage percentage from Jest output
COVERAGE=$(npm run test:coverage 2>&1 | grep -o 'All files.*[0-9]*\.[0-9]*' | grep -o '[0-9]*\.[0-9]*' | head -1)

if [ -z "$COVERAGE" ]; then
  echo "❌ Could not extract coverage percentage"
  exit 1
fi

COVERAGE_INT=$(echo "$COVERAGE" | cut -d'.' -f1)

if [ "$COVERAGE_INT" -lt "$COVERAGE_THRESHOLD" ]; then
  echo "❌ Coverage $COVERAGE% is below threshold $COVERAGE_THRESHOLD%"
  exit 1
else
  echo "✅ Coverage $COVERAGE% meets threshold $COVERAGE_THRESHOLD%"
fi

echo "✅ All tests passed!"