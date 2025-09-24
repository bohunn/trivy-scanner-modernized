#!/bin/bash

# Test script for legacy-style deployment (no ClusterRole)
set -e

NAMESPACE="trivy-scanner"
SECRET_NAME="trivy-kubeconfig"

echo "🧪 Testing Legacy-Style Trivy Scanner Deployment"
echo "=============================================="

# Check prerequisites
echo "📋 Checking prerequisites..."

if ! command -v kubectl &> /dev/null; then
    echo "❌ kubectl not found"
    exit 1
fi
echo "✅ kubectl available"

if ! kubectl cluster-info &> /dev/null; then
    echo "❌ Cannot connect to Kubernetes cluster"
    exit 1
fi
echo "✅ Kubernetes cluster accessible"

# Check if namespace exists
if kubectl get namespace "$NAMESPACE" &> /dev/null; then
    echo "✅ Namespace '$NAMESPACE' exists"
else
    echo "⚠️  Namespace '$NAMESPACE' not found - run create-kubeconfig-secret.sh first"
    exit 1
fi

# Check if kubeconfig secret exists
if kubectl get secret "$SECRET_NAME" -n "$NAMESPACE" &> /dev/null; then
    echo "✅ Kubeconfig secret exists"
else
    echo "❌ Kubeconfig secret not found - run create-kubeconfig-secret.sh first"
    exit 1
fi

# Validate kubeconfig secret content
echo "🔍 Validating kubeconfig secret..."
if kubectl get secret "$SECRET_NAME" -n "$NAMESPACE" -o jsonpath='{.data.config}' | base64 -d | grep -q "clusters:"; then
    echo "✅ Kubeconfig secret contains valid configuration"
else
    echo "❌ Kubeconfig secret appears invalid"
    exit 1
fi

# Check for RBAC resources (should NOT exist)
echo "🚫 Verifying no RBAC resources..."
if kubectl get clusterrole trivy-scanner &> /dev/null; then
    echo "⚠️  ClusterRole 'trivy-scanner' still exists - consider removing it"
else
    echo "✅ No ClusterRole found (good!)"
fi

if kubectl get clusterrolebinding trivy-scanner &> /dev/null; then
    echo "⚠️  ClusterRoleBinding 'trivy-scanner' still exists - consider removing it"
else
    echo "✅ No ClusterRoleBinding found (good!)"
fi

if kubectl get serviceaccount trivy-scanner -n "$NAMESPACE" &> /dev/null; then
    echo "⚠️  ServiceAccount 'trivy-scanner' still exists - consider removing it"
else
    echo "✅ No ServiceAccount found (good!)"
fi

# Test deployment
echo "🚀 Testing deployment..."
if kubectl get deployment trivy-scanner -n "$NAMESPACE" &> /dev/null; then
    echo "✅ Deployment exists"

    # Check pod status
    POD_STATUS=$(kubectl get pods -n "$NAMESPACE" -l app=trivy-scanner -o jsonpath='{.items[0].status.phase}' 2>/dev/null || echo "NotFound")

    case $POD_STATUS in
        "Running")
            echo "✅ Scanner pod is running"
            ;;
        "Pending")
            echo "⏳ Scanner pod is pending - checking events..."
            kubectl get events -n "$NAMESPACE" --sort-by='.lastTimestamp' | tail -5
            ;;
        "Failed"|"CrashLoopBackOff")
            echo "❌ Scanner pod failed - checking logs..."
            kubectl logs -n "$NAMESPACE" deployment/trivy-scanner --tail=20
            ;;
        "NotFound")
            echo "⚠️  No scanner pods found"
            ;;
        *)
            echo "⚠️  Scanner pod status: $POD_STATUS"
            ;;
    esac
else
    echo "⚠️  Deployment not found - apply k8s/scanner.yaml first"
fi

# Test trivy command in pod (if running)
if [ "$POD_STATUS" = "Running" ]; then
    echo "🔧 Testing Trivy kubectl access..."
    POD_NAME=$(kubectl get pods -n "$NAMESPACE" -l app=trivy-scanner -o jsonpath='{.items[0].metadata.name}')

    if kubectl exec -n "$NAMESPACE" "$POD_NAME" -- kubectl version --client &> /dev/null; then
        echo "✅ kubectl available in container"
    else
        echo "❌ kubectl not available in container"
    fi

    if kubectl exec -n "$NAMESPACE" "$POD_NAME" -- test -f /app/kubeconfig/config; then
        echo "✅ Kubeconfig mounted correctly"
    else
        echo "❌ Kubeconfig not mounted"
    fi

    # Test actual Kubernetes access from within pod
    if kubectl exec -n "$NAMESPACE" "$POD_NAME" -- kubectl get namespaces &> /dev/null; then
        echo "✅ Pod can access Kubernetes API"
    else
        echo "❌ Pod cannot access Kubernetes API"
    fi
fi

echo ""
echo "🎯 Summary:"
echo "- Deployment uses kubectl context authentication (legacy-style)"
echo "- No ClusterRole/ServiceAccount RBAC required"
echo "- Scanner inherits permissions from mounted kubeconfig"
echo ""
echo "✅ Legacy-style deployment test completed!"