#!/bin/bash

# Script to create kubeconfig secret for Trivy Scanner (legacy-style deployment)
# This approach eliminates the need for ClusterRole/ServiceAccount RBAC

set -e

NAMESPACE=${1:-trivy-scanner}
SECRET_NAME="trivy-kubeconfig"

echo "🔧 Creating kubeconfig secret for Trivy Scanner..."
echo "Namespace: $NAMESPACE"
echo "Secret: $SECRET_NAME"

# Check if kubectl is available
if ! command -v kubectl &> /dev/null; then
    echo "❌ kubectl is required but not installed"
    exit 1
fi

# Check if kubeconfig is accessible
if ! kubectl cluster-info &> /dev/null; then
    echo "❌ Cannot access Kubernetes cluster. Check your kubeconfig"
    exit 1
fi

# Display current context
CURRENT_CONTEXT=$(kubectl config current-context)
echo "📋 Current kubectl context: $CURRENT_CONTEXT"

# Create namespace if it doesn't exist
if ! kubectl get namespace "$NAMESPACE" &> /dev/null; then
    echo "📁 Creating namespace: $NAMESPACE"
    kubectl create namespace "$NAMESPACE"
fi

# Delete existing secret if it exists
if kubectl get secret "$SECRET_NAME" -n "$NAMESPACE" &> /dev/null; then
    echo "🗑️  Deleting existing secret: $SECRET_NAME"
    kubectl delete secret "$SECRET_NAME" -n "$NAMESPACE"
fi

# Create kubeconfig secret
echo "🔐 Creating kubeconfig secret..."

# Use current kubeconfig
KUBECONFIG_PATH=${KUBECONFIG:-~/.kube/config}

if [ ! -f "$KUBECONFIG_PATH" ]; then
    echo "❌ Kubeconfig not found at: $KUBECONFIG_PATH"
    exit 1
fi

kubectl create secret generic "$SECRET_NAME" \
    --from-file=config="$KUBECONFIG_PATH" \
    -n "$NAMESPACE"

echo "✅ Successfully created kubeconfig secret!"
echo ""
echo "📝 The scanner will now use kubectl context authentication instead of ServiceAccount RBAC"
echo "📝 This eliminates the need for ClusterRole permissions"
echo ""
echo "🚀 You can now deploy the scanner:"
echo "   kubectl apply -f k8s/scanner.yaml"
echo ""
echo "⚠️  SECURITY NOTE:"
echo "   The mounted kubeconfig will have the same permissions as your current kubectl context"
echo "   Ensure your kubectl context has only the minimum required permissions"