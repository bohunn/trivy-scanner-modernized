import { cn } from '../../utils';

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'default' | 'success' | 'warning' | 'error' | 'info';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function Badge({ children, variant = 'default', size = 'md', className }: BadgeProps) {
  const baseClasses = 'inline-flex items-center font-medium border rounded-full';

  const variantClasses = {
    default: 'text-gray-700 bg-gray-100 border-gray-200',
    success: 'text-green-700 bg-green-100 border-green-200',
    warning: 'text-yellow-700 bg-yellow-100 border-yellow-200',
    error: 'text-red-700 bg-red-100 border-red-200',
    info: 'text-blue-700 bg-blue-100 border-blue-200'
  };

  const sizeClasses = {
    sm: 'px-2 py-0.5 text-xs',
    md: 'px-2.5 py-1 text-sm',
    lg: 'px-3 py-1.5 text-base'
  };

  return (
    <span className={cn(baseClasses, variantClasses[variant], sizeClasses[size], className)}>
      {children}
    </span>
  );
}