import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import type { Db } from './db/client'
import { AppError } from './lib/errors'
import { contractRoutes } from './modules/contracts/contract-routes'
import { customerRoutes } from './modules/customers/customer-routes'
import { dispatchRoutes, ticketDispatchRoutes } from './modules/dispatches/dispatch-routes'
import { engineerRoutes } from './modules/engineers/engineer-routes'
import { ticketRoutes } from './modules/tickets/ticket-routes'

export type AppDeps = {
  db: Db
  /** เวลาปัจจุบัน (ส่งค่าคงที่ในเทสต์ได้) */
  now?: () => Date
}

export const createApp = ({ db, now = () => new Date() }: AppDeps) => {
  const app = new Hono()

  app.get('/api/health', (c) => c.json({ status: 'ok' }))
  app.route('/api/customers', customerRoutes(db))
  app.route('/api/contracts', contractRoutes(db))
  app.route('/api/tickets', ticketRoutes(db, now))
  app.route('/api/tickets', ticketDispatchRoutes(db, now))
  app.route('/api/dispatches', dispatchRoutes(db, now))
  app.route('/api/engineers', engineerRoutes(db))

  app.notFound((c) =>
    c.json(
      {
        error: { code: 'NOT_FOUND', message: `ไม่พบ ${c.req.method} ${c.req.path} ตรวจ URL อีกครั้ง` }
      },
      404
    )
  )

  app.onError((err, c) => {
    if (err instanceof AppError) return c.json(err.toBody(), err.status)
    if (err instanceof HTTPException && err.status === 400) {
      return c.json(
        { error: { code: 'INVALID_JSON', message: 'อ่านข้อมูลไม่ได้ ตรวจว่าส่ง JSON ที่ถูกต้อง' } },
        400
      )
    }
    // แสดงสาเหตุจริงใน Terminal ของ API (Drizzle ห่อ Error ของ SQLite ไว้ใน cause)
    console.error(err.cause instanceof Error ? err.cause : err)
    return c.json(
      {
        error: {
          code: 'INTERNAL_ERROR',
          message: 'ระบบขัดข้อง ลองใหม่อีกครั้ง หรือแจ้งผู้ดูแลระบบพร้อมเวลาที่เกิดปัญหา'
        }
      },
      500
    )
  })

  return app
}

export type App = ReturnType<typeof createApp>
