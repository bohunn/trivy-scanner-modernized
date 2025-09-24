#!/bin/bash

# Script to update Docker image tags in Kubernetes manifests
set -e

VERSION=${1}
TARGET_DIR=${2:-k8s}

if [ -z "$VERSION" ]; then
    echo "Usage: $0 <version> [target_directory]"
    echo "Example: $0 v1.0.0"
    echo "Example: $0 v1.0.0 k8s/"
    exit 1
fi

# Remove 'v' prefix if present
VERSION_CLEAN=$(echo "$VERSION" | sed 's/^v//')

echo "🏷️  Updating image tags to version: $VERSION_CLEAN"
echo "📁 Target directory: $TARGET_DIR"

# Find all YAML files with image references
YAML_FILES=$(find "$TARGET_DIR" -name "*.yaml" -o -name "*.yml" | grep -v test)

if [ -z "$YAML_FILES" ]; then
    echo "❌ No YAML files found in $TARGET_DIR"
    exit 1
fi

echo "📝 Files to update:"
echo "$YAML_FILES" | sed 's/^/  - /'

# Backup originals
echo "💾 Creating backups..."
for file in $YAML_FILES; do
    cp "$file" "$file.backup-$(date +%Y%m%d-%H%M%S)"
done

# Update image tags
echo "🔄 Updating image tags..."
for file in $YAML_FILES; do
    # Update bohunn/trivy-scanner-modernized-* images
    if sed -i.tmp "s|bohunn/trivy-scanner-modernized-\([^:]*\):.*|bohunn/trivy-scanner-modernized-\1:${VERSION_CLEAN}|g" "$file"; then
        rm "$file.tmp" 2>/dev/null || true
        echo "  ✅ Updated: $file"

        # Show what was changed
        echo "     Images in $file:"
        grep "image.*bohunn/trivy-scanner-modernized" "$file" | sed 's/^/       /'
    else
        echo "  ⚠️  No changes in: $file"
    fi
done

echo ""
echo "🎯 Summary:"
echo "  Version: $VERSION_CLEAN"
echo "  Files updated: $(echo "$YAML_FILES" | wc -l)"
echo "  Backups created with timestamp suffix"
echo ""
echo "🚀 Ready to deploy:"
echo "  kubectl apply -f $TARGET_DIR/"
echo ""
echo "🔄 To revert changes:"
echo "  find $TARGET_DIR -name '*.backup-*' -exec bash -c 'mv \"\$1\" \"\${1%.backup-*}\"' _ {} \;"