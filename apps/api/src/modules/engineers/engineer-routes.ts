import { Hono } from 'hono'
import type { Db } from '../../db/client'
import { parseOrThrow } from '../../lib/validate'
import { engineerIdParam, listEngineersQuery } from './engineer-schema'
import { getEngineer, listEngineers } from './engineer-service'

export const engineerRoutes = (db: Db) =>
  new Hono()
    .get('/', async (c) => {
      const query = parseOrThrow(listEngineersQuery, c.req.query())
      return c.json({ items: await listEngineers(db, query) })
    })
    .get('/:id', async (c) => {
      const { id } = parseOrThrow(engineerIdParam, c.req.param())
      return c.json(await getEngineer(db, id))
    })
