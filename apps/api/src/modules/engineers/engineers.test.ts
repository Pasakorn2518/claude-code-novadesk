import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app'
import { createTestDb, seedBasic } from '../../db/test-utils'

describe('GET /api/engineers', () => {
  let app: ReturnType<typeof createApp>

  beforeEach(async () => {
    const db = createTestDb()
    await seedBasic(db)
    app = createApp({ db })
  })

  it('คืนช่างทั้งหมดที่สถานะไม่ใช่ off', async () => {
    const res = await app.request('/api/engineers')

    expect(res.status).toBe(200)
    const { items } = await res.json()
    expect(items).toHaveLength(8)
    expect(items.every((e: { status: string }) => e.status !== 'off')).toBe(true)
  })

  it('กรองตามทีมได้ และไม่รวมช่างที่ off', async () => {
    const res = await app.request('/api/engineers?team=server')

    expect(res.status).toBe(200)
    const { items } = await res.json()
    expect(items).toHaveLength(2)
    expect(items.every((e: { team: string; status: string }) => e.team === 'server' && e.status !== 'off')).toBe(true)
  })

  it('ตอบ 400 เมื่อทีมไม่ถูกต้อง', async () => {
    const res = await app.request('/api/engineers?team=unknown')

    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error.code).toBe('VALIDATION_ERROR')
  })
})

describe('GET /api/engineers/:id', () => {
  let app: ReturnType<typeof createApp>

  beforeEach(async () => {
    const db = createTestDb()
    await seedBasic(db)
    app = createApp({ db })
  })

  it('คืนข้อมูลช่างพร้อมหน้างานที่กำลังไป', async () => {
    const res = await app.request('/api/engineers/eng-wichai')

    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.team).toBe('network')
    expect(body.status).toBe('en_route')
    expect(body.currentSite.id).toBe('site-vejthara-opd')
  })

  it('ตอบ 404 เมื่อไม่พบช่าง', async () => {
    const res = await app.request('/api/engineers/eng-unknown')

    expect(res.status).toBe(404)
  })
})
