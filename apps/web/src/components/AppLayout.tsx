import { Gauge, Inbox } from 'lucide-react'
import { NavLink, Outlet } from 'react-router'

const navItems = [
  { to: '/tickets', label: 'คิวงาน', icon: Inbox },
  { to: '/sla', label: 'SLA วันนี้', icon: Gauge }
  // เมนูอื่นตาม Mockup (งานของฉัน, ทีม, สัญญา MA) จะเพิ่มระหว่าง Workshop
]

export const AppLayout = () => (
  <div className="grid min-h-screen grid-cols-[232px_1fr]">
    <aside className="flex flex-col gap-6 bg-ink px-3 py-5">
      <div className="flex items-center gap-2 px-3 text-lg font-semibold text-surface">
        <span aria-hidden="true" className="size-5 rounded-full border-3 border-surface" />
        NovaDesk
      </div>
      <nav aria-label="เมนูหลัก">
        <ul className="grid gap-1">
          {navItems.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <NavLink
                to={to}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-md px-3 py-2 text-nav-text hover:bg-surface/5 ${
                    isActive ? 'bg-surface/10 font-semibold text-surface' : ''
                  }`
                }
              >
                <Icon aria-hidden="true" className="size-4" />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </aside>
    <main className="min-w-0">
      <Outlet />
    </main>
  </div>
)
