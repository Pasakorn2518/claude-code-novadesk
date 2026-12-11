import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { AppLayout } from './components/AppLayout'
import { SlaDashboardPage } from './pages/SlaDashboardPage'
import { TicketListPage } from './pages/TicketListPage'

export const App = () => (
  <BrowserRouter>
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<Navigate to="/tickets" replace />} />
        <Route path="/tickets" element={<TicketListPage />} />
        <Route path="/sla" element={<SlaDashboardPage />} />
      </Route>
    </Routes>
  </BrowserRouter>
)
