# Legacy-Style Deployment (No ClusterRole Required)

This deployment approach eliminates the need for ClusterRole permissions by using kubectl context authentication, similar to the original legacy trivy scanner.

## 🔍 Why This Approach?

**Problem**: Many Kubernetes environments don't allow ClusterRole creation due to security policies.

**Solution**: Use kubectl context authentication instead of ServiceAccount RBAC, exactly like the legacy scanner.

## 📋 Architecture Comparison

### Traditional ServiceAccount RBAC (Removed)
```yaml
❌ ServiceAccount + ClusterRole + ClusterRoleBinding
❌ Requires cluster-admin privileges to deploy
❌ 32+ resource types with broad permissions
```

### Legacy-Style kubectl Context (Current)
```yaml
✅ Uses mounted kubeconfig secret
✅ No RBAC resources needed
✅ Same permissions as your kubectl context
✅ Works in restricted environments
```

## 🚀 Deployment Steps

### 1. Create Kubeconfig Secret
```bash
# Automated script (recommended)
./k8s/create-kubeconfig-secret.sh trivy-scanner

# Manual approach
kubectl create secret generic trivy-kubeconfig \
  --from-file=config=~/.kube/config \
  -n trivy-scanner
```

### 2. Deploy Scanner
```bash
kubectl apply -f k8s/scanner.yaml
```

### 3. Verify Deployment
```bash
kubectl get pods -n trivy-scanner
kubectl logs -n trivy-scanner deployment/trivy-scanner
```

## 📁 Files Modified

- **`k8s/scanner.yaml`**: Removed ServiceAccount, ClusterRole, ClusterRoleBinding
- **`docker/scanner/Dockerfile`**: Added kubectl binary installation
- **`k8s/create-kubeconfig-secret.sh`**: Helper script for kubeconfig setup

## 🔒 Security Considerations

### Permissions
- The scanner inherits permissions from your kubectl context
- Ensure your kubeconfig has minimal required permissions
- Consider creating a dedicated service account with limited scope

### Best Practices
```bash
# Create limited service account (optional)
kubectl create serviceaccount trivy-scanner-sa
kubectl create clusterrolebinding trivy-scanner-binding \
  --clusterrole=view \
  --serviceaccount=default:trivy-scanner-sa

# Generate kubeconfig for service account
kubectl create token trivy-scanner-sa
```

## 🔧 Environment Variables

The deployment now includes:
- `KUBECONFIG=/app/kubeconfig/config` - Path to mounted kubeconfig
- All existing environment variables remain unchanged

## ⚠️ Limitations

1. **Kubeconfig Secret**: Must be manually created and managed
2. **Context Permissions**: Scanner has same permissions as kubectl context
3. **Token Expiry**: Service account tokens may expire (use non-expiring tokens if needed)

## 🔄 Migration from RBAC Version

If migrating from the RBAC version:

1. **Remove old RBAC**:
   ```bash
   kubectl delete clusterrolebinding trivy-scanner
   kubectl delete clusterrole trivy-scanner
   kubectl delete serviceaccount trivy-scanner -n trivy-scanner
   ```

2. **Create kubeconfig secret**:
   ```bash
   ./k8s/create-kubeconfig-secret.sh
   ```

3. **Redeploy scanner**:
   ```bash
   kubectl apply -f k8s/scanner.yaml
   ```

## 🧪 Testing

Verify that Trivy can access Kubernetes API:
```bash
# Check scanner logs
kubectl logs -n trivy-scanner deployment/trivy-scanner -f

# Look for successful namespace scanning
# Should see: "Scanning namespace 'production' (prod)"
# Should NOT see: "403 Forbidden" or RBAC errors
```

## 🎯 Benefits

- ✅ **No ClusterRole required** - Works in restricted environments
- ✅ **Same functionality** - All scanning capabilities preserved
- ✅ **Legacy compatibility** - Matches original scanner architecture
- ✅ **Simplified deployment** - No RBAC complexity
- ✅ **Security compliant** - Uses existing kubectl permissions