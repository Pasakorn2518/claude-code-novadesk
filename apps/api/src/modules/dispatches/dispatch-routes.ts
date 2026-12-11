import { Hono } from 'hono'
import type { Db } from '../../db/client'
import { parseOrThrow, readJson } from '../../lib/validate'
import { ticketCodeParam } from '../tickets/ticket-schema'
import { createDispatchInput, dispatchIdParam, updateDispatchInput } from './dispatch-schema'
import { createDispatch, suggestEngineers, updateDispatchStatus } from './dispatch-service'

/** เส้นทางย่อยของ Ticket: mount ที่ /api/tickets */
export const ticketDispatchRoutes = (db: Db, now: () => Date) =>
  new Hono()
    .get('/:code/engineer-suggestions', async (c) => {
      const { code } = parseOrThrow(ticketCodeParam, c.req.param())
      return c.json(await suggestEngineers(db, code, now()))
    })
    .post('/:code/dispatches', async (c) => {
      const { code } = parseOrThrow(ticketCodeParam, c.req.param())
      const input = parseOrThrow(createDispatchInput, await readJson(c.req))
      return c.json(await createDispatch(db, code, input, now()), 201)
    })

/** mount ที่ /api/dispatches */
export const dispatchRoutes = (db: Db, now: () => Date) =>
  new Hono().patch('/:id', async (c) => {
    const { id } = parseOrThrow(dispatchIdParam, c.req.param())
    const input = parseOrThrow(updateDispatchInput, await readJson(c.req))
    return c.json(await updateDispatchStatus(db, id, input, now()))
  })
