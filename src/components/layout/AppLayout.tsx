import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Package,
  ShoppingBag,
  Wallet,
  BarChart3,
  Settings,
  LogOut,
  Menu,
  X,
  Coffee,
  Calendar,
  Archive,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useYear } from '../../context/YearContext';

const MODULES = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/people', label: 'People', icon: Users },
  { to: '/stock', label: 'Stock', icon: Package },
  { to: '/sales', label: 'Sales', icon: ShoppingBag },
  { to: '/money', label: 'Money', icon: Wallet },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function AppLayout() {
  const { profile, signOut } = useAuth();
  const { years, selectedYear, setSelectedYearId, isReadOnlyYear } = useYear();
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-emerald-950 text-white fixed inset-y-0 left-0 z-30">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-emerald-900">
          <div className="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center">
            <Coffee className="w-5 h-5 text-white" />
          </div>
          <div>
            <p className="font-bold text-base leading-tight">TCMS</p>
            <p className="text-[11px] text-emerald-300">Tea Challenge System</p>
          </div>
        </div>

        {/* Year Switcher */}
        <div className="px-3 pt-3">
          <label className="text-[10px] uppercase tracking-wider text-emerald-300 px-1 flex items-center gap-1 mb-1">
            <Calendar className="w-3 h-3" />
            Challenge Year
          </label>
          <select
            value={selectedYear?.id ?? ''}
            onChange={(e) => setSelectedYearId(e.target.value)}
            className="w-full px-2.5 py-2 rounded-xl bg-emerald-900 text-white text-xs font-semibold border border-emerald-800 focus:outline-none"
          >
            {years.map((y) => (
              <option key={y.id} value={y.id}>
                {y.year_name} {y.is_active ? '(Active)' : y.is_archived ? '(Archived)' : ''}
              </option>
            ))}
          </select>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {MODULES.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                  isActive
                    ? 'bg-emerald-700 text-white shadow-sm'
                    : 'text-emerald-100/80 hover:bg-emerald-900 hover:text-white'
                }`
              }
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-emerald-900">
          <div className="mb-3">
            <p className="text-sm font-medium truncate">{profile?.full_name}</p>
            <p className="text-xs text-emerald-300 uppercase tracking-wider">
              {profile?.role.replace('_', ' ')}
            </p>
          </div>
          <button
            onClick={signOut}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-emerald-900 hover:bg-red-600/90 text-xs font-medium transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="lg:hidden sticky top-0 z-30 h-14 bg-emerald-950 text-white px-3 flex items-center justify-between gap-2 shadow-sm">
        <div className="flex items-center gap-2 shrink-0">
          <Coffee className="w-5 h-5 text-emerald-400" />
          <span className="font-bold tracking-tight">TCMS</span>
        </div>

        <select
          value={selectedYear?.id ?? ''}
          onChange={(e) => setSelectedYearId(e.target.value)}
          className="max-w-[170px] truncate px-2 py-1 rounded-lg bg-emerald-900 text-white text-xs font-medium border border-emerald-800"
        >
          {years.map((y) => (
            <option key={y.id} value={y.id}>
              {y.year_name}
            </option>
          ))}
        </select>

        <button
          onClick={() => setDrawerOpen(true)}
          aria-label="Open menu"
          className="p-2 rounded-lg hover:bg-emerald-900"
        >
          <Menu className="w-5 h-5" />
        </button>
      </header>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setDrawerOpen(false)} />
          <div className="relative w-72 max-w-[80vw] bg-emerald-950 text-white flex flex-col h-full z-10">
            <div className="h-14 px-4 flex items-center justify-between border-b border-emerald-900">
              <span className="font-bold">TCMS Menu</span>
              <button onClick={() => setDrawerOpen(false)} className="p-1.5">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {MODULES.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onClick={() => setDrawerOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium ${
                      isActive
                        ? 'bg-emerald-700 text-white'
                        : 'text-emerald-100/80 hover:bg-emerald-900'
                    }`
                  }
                >
                  <Icon className="w-5 h-5" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
            <div className="p-4 border-t border-emerald-900">
              <p className="text-sm font-medium">{profile?.full_name}</p>
              <p className="text-xs text-emerald-300 uppercase mb-3">
                {profile?.role.replace('_', ' ')}
              </p>
              <button
                onClick={signOut}
                className="w-full flex items-center justify-center gap-2 py-2 rounded-lg bg-red-600 text-xs font-semibold"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 lg:ml-64 pb-20 lg:pb-8">
        {isReadOnlyYear && (
          <div className="bg-amber-100 border-b border-amber-200 px-4 py-2 text-xs font-semibold text-amber-900 flex items-center justify-center gap-2">
            <Archive className="w-4 h-4" />
            Viewing Archived Year ({selectedYear?.year_name}) — Read-Only Mode
          </div>
        )}
        <div className="max-w-7xl mx-auto p-4 sm:p-6">
          <Outlet />
        </div>
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 grid grid-cols-5 h-16">
        {MODULES.slice(0, 5).map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
                isActive ? 'text-emerald-700' : 'text-slate-500'
              }`
            }
          >
            <Icon className="w-5 h-5" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}