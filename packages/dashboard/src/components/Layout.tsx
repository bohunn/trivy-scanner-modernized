import { Link, useLocation } from 'react-router-dom';
import {
  Shield,
  BarChart3,
  AlertTriangle,
  ClipboardCheck,
  Home,
  LogOut,
  User,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { cn } from '../utils';
import { useUser } from '../contexts/UserContext';
import { useNavBadges } from '../hooks/useNavBadges';
import { useSidebarState } from '../hooks/useSidebarState';

interface LayoutProps {
  children: React.ReactNode;
}

type NavItem = {
  name: string;
  href: string;
  icon: typeof Home;
  badgeKey?: 'vulnerabilities' | 'criticalHigh' | 'escalations';
  badgeVariant?: 'default' | 'danger';
};

const navigation: NavItem[] = [
  { name: 'Dashboard', href: '/', icon: Home },
  { name: 'Vulnerabilities', href: '/vulnerabilities', icon: Shield, badgeKey: 'criticalHigh', badgeVariant: 'danger' },
  { name: 'Escalations', href: '/escalations', icon: AlertTriangle, badgeKey: 'escalations', badgeVariant: 'danger' },
  { name: 'Triage', href: '/triage', icon: ClipboardCheck },
  { name: 'Reports', href: '/reports', icon: BarChart3 },
];

export function Layout({ children }: LayoutProps) {
  const location = useLocation();
  const { user, isAuthenticated, isLoading, logout } = useUser();
  const badges = useNavBadges();
  const { isCollapsed, toggle } = useSidebarState();

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Sidebar */}
      <div
        className={cn(
          'fixed inset-y-0 left-0 z-50 bg-white shadow-lg transition-all duration-300 ease-in-out',
          isCollapsed ? 'w-16' : 'w-64'
        )}
      >
        {/* Logo section */}
        <div className="flex h-16 items-center justify-between border-b border-gray-200 px-3">
          <div className={cn(
            'flex items-center overflow-hidden transition-all duration-300',
            isCollapsed ? 'w-0 opacity-0' : 'w-auto opacity-100'
          )}>
            <Shield className="h-8 w-8 text-blue-600 flex-shrink-0" />
            <h1 className="text-xl font-bold text-gray-900 ml-2 whitespace-nowrap">Trivy Scanner</h1>
          </div>
          {isCollapsed && (
            <Shield className="h-8 w-8 text-blue-600 mx-auto" />
          )}
        </div>

        {/* Navigation */}
        <nav className="mt-6 px-2">
          <ul className="space-y-1">
            {navigation.map((item) => {
              const isActive = location.pathname === item.href ||
                (item.href !== '/' && location.pathname.startsWith(item.href));

              const badgeCount = item.badgeKey ? badges[item.badgeKey] : 0;

              return (
                <li key={item.name}>
                  <Link
                    to={item.href}
                    className={cn(
                      'group flex items-center text-sm font-medium rounded-lg transition-colors relative',
                      isCollapsed ? 'justify-center px-2 py-2.5' : 'px-3 py-2',
                      isActive
                        ? 'bg-blue-50 text-blue-700'
                        : 'text-gray-700 hover:bg-gray-50 hover:text-gray-900'
                    )}
                    title={isCollapsed ? item.name : undefined}
                  >
                    <item.icon
                      className={cn(
                        'h-5 w-5 flex-shrink-0',
                        isCollapsed ? '' : 'mr-3',
                        isActive ? 'text-blue-500' : 'text-gray-400 group-hover:text-gray-500'
                      )}
                    />
                    {!isCollapsed && (
                      <>
                        <span className="flex-1">{item.name}</span>
                        {badgeCount > 0 && (
                          <span
                            className={cn(
                              'ml-2 px-2 py-0.5 text-xs font-semibold rounded-full',
                              item.badgeVariant === 'danger'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-gray-100 text-gray-600'
                            )}
                          >
                            {badgeCount > 99 ? '99+' : badgeCount}
                          </span>
                        )}
                      </>
                    )}
                    {/* Badge dot when collapsed */}
                    {isCollapsed && badgeCount > 0 && (
                      <span
                        className={cn(
                          'absolute top-1 right-1 w-2 h-2 rounded-full',
                          item.badgeVariant === 'danger' ? 'bg-red-500' : 'bg-gray-400'
                        )}
                      />
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Collapse toggle button */}
        <button
          onClick={toggle}
          className="absolute bottom-4 left-1/2 -translate-x-1/2 p-2 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 transition-colors"
          title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {isCollapsed ? (
            <ChevronRight className="h-4 w-4" />
          ) : (
            <ChevronLeft className="h-4 w-4" />
          )}
        </button>
      </div>

      {/* Main content */}
      <div
        className={cn(
          'transition-all duration-300 ease-in-out',
          isCollapsed ? 'pl-16' : 'pl-64'
        )}
      >
        <header className="bg-white shadow-sm border-b border-gray-200">
          <div className="px-6 py-4 flex items-center justify-between">
            <h2 className="text-2xl font-bold text-gray-900">
              {navigation.find(item => {
                const isActive = location.pathname === item.href ||
                  (item.href !== '/' && location.pathname.startsWith(item.href));
                return isActive;
              })?.name || 'Dashboard'}
            </h2>

            {/* User info and logout */}
            <div className="flex items-center space-x-4">
              {isLoading ? (
                <div className="h-8 w-24 bg-gray-200 rounded animate-pulse"></div>
              ) : isAuthenticated && user ? (
                <>
                  <div className="flex items-center space-x-2 text-sm text-gray-700">
                    <User className="h-4 w-4 text-gray-500" />
                    <span className="font-medium">{user.displayName || user.username}</span>
                  </div>
                  <button
                    onClick={logout}
                    className="flex items-center space-x-1 px-3 py-1.5 text-sm text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
                    title="Sign out"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Logout</span>
                  </button>
                </>
              ) : (
                <span className="text-sm text-gray-500">Not logged in</span>
              )}
            </div>
          </div>
        </header>

        <main className="px-6 py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
