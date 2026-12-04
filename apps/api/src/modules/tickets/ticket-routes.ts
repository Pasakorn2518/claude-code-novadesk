import { Hono } from 'hono'
import type { Db } from '../../db/client'
import { parseOrThrow, readJson } from '../../lib/validate'
import { createTicketInput, listTicketsQuery, ticketCodeParam } from './ticket-schema'
import { createTicket, getTicketByCode, listTickets } from './ticket-service'

export const ticketRoutes = (db: Db, now: () => Date) =>
  new Hono()
    .get('/', async (c) => {
      const query = parseOrThrow(listTicketsQuery, c.req.query())
      const items = await listTickets(db, now(), query)
      return c.json({ items, total: items.length })
    })
    .post('/', async (c) => {
      const input = parseOrThrow(createTicketInput, await readJson(c.req))
      return c.json(await createTicket(db, input, now()), 201)
    })
    .get('/:code', async (c) => {
      const { code } = parseOrThrow(ticketCodeParam, c.req.param())
      return c.json(await getTicketByCode(db, code, now()))
    })
