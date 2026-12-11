import { Hono } from 'hono'
import type { Db } from '../../db/client'
import { parseOrThrow, readJson } from '../../lib/validate'
import { alertRuleIdParam, breachesQuery, updateAlertRuleInput } from './sla-schema'
import {
  getBreachesByCustomer,
  getSlaSummary,
  listAlertRules,
  listAttention,
  setAlertRuleEnabled
} from './sla-service'

export const slaRoutes = (db: Db, now: () => Date) =>
  new Hono()
    .get('/summary', async (c) => c.json(await getSlaSummary(db, now())))
    .get('/attention', async (c) => {
      const items = await listAttention(db, now())
      return c.json({ items, total: items.length })
    })
    .get('/breaches-by-customer', async (c) => {
      const { days } = parseOrThrow(breachesQuery, c.req.query())
      return c.json({ days, items: await getBreachesByCustomer(db, now(), days) })
    })
    .get('/alert-rules', async (c) => c.json({ items: await listAlertRules(db) }))
    .patch('/alert-rules/:id', async (c) => {
      const { id } = parseOrThrow(alertRuleIdParam, c.req.param())
      const { enabled } = parseOrThrow(updateAlertRuleInput, await readJson(c.req))
      return c.json(await setAlertRuleEnabled(db, id, enabled))
    })
