// ชนิดข้อมูลและตัวช่วยเรียก NovaDesk API (Vite ส่งต่อ /api ไปที่พอร์ต 3000)

export type ContractTier = 'premium' | 'standard' | 'basic'
export type TicketStatus =
  'new' | 'acknowledged' | 'in_progress' | 'en_route' | 'waiting_customer' | 'resolved'
export type SlaState = 'ok' | 'risk' | 'breach' | 'paused'
export type TicketChannel = 'phone' | 'email' | 'line' | 'portal'

export type Customer = { id: string; name: string }
export type Contract = {
  id: string
  number: string
  customerId: string
  tier: ContractTier
  startDate: string
  endDate: string
}

export type TicketListItem = {
  id: number
  code: string
  title: string
  priority: 1 | 2 | 3 | 4
  status: TicketStatus
  statusLabel: string
  requiresOnsite: boolean
  customer: { id: string; name: string }
  contract: { id: string; number: string; tier: ContractTier; tierLabel: string }
  engineer: { id: string; name: string; initials: string } | null
  sla: { state: SlaState; label: string; target: string; usedPercent: number }
}

type ApiError = { error: { code: string; message: string } }

// เครือข่ายล้มเหลว (เช่น API ไม่ทำงาน) ให้ข้อความไทย ส่วน AbortError ปล่อยผ่านเพราะผู้เรียกตรวจเอง
const request = async (path: string, init: RequestInit): Promise<Response> => {
  try {
    return await fetch(path, init)
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new Error('เชื่อมต่อ API ไม่ได้ ตรวจอินเทอร์เน็ตหรือสถานะระบบ แล้วลองใหม่อีกครั้ง', { cause: error })
  }
}

export const getJson = async <T>(path: string, signal?: AbortSignal): Promise<T> => {
  const res = await request(path, { signal })
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as ApiError | null
    throw new Error(body?.error.message ?? `เรียก ${path} ไม่สำเร็จ (${res.status})`)
  }
  return (await res.json()) as T
}

export const postJson = async <T>(
  path: string,
  body: unknown,
  signal?: AbortSignal
): Promise<T> => {
  const res = await request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal
  })
  if (!res.ok) {
    const error = (await res.json().catch(() => null)) as ApiError | null
    throw new Error(error?.error.message ?? `บันทึกไม่สำเร็จ (${res.status}) ลองใหม่อีกครั้ง`)
  }
  return (await res.json()) as T
}

export type TicketEvent = {
  id: number
  kind: 'system' | 'customer_message' | 'agent_reply' | 'internal_note'
  author: string
  body: string
  createdAt: string
}

export type TicketDetail = {
  id: number
  code: string
  title: string
  priority: 1 | 2 | 3 | 4
  status: TicketStatus
  channel: TicketChannel | null
  requiresOnsite: boolean
  reportedAt: string
  acknowledgedAt: string | null
  onsiteAt: string | null
  customer: { id: string; name: string; contactName: string }
  contract: Contract
  site: { id: string; name: string } | null
  engineer: { id: string; name: string; initials: string } | null
  sla: {
    stage: 'ack' | 'onsite' | 'resolve' | null
    stageName: string
    state: SlaState
    remainingMinutes: number
    usedPercent: number
    label: string
    target: string
  }
  events: TicketEvent[]
}

export type EngineerSuggestion = {
  engineerId: string
  name: string
  initials: string
  team: 'network' | 'server' | 'onsite'
  status: 'available' | 'busy' | 'en_route' | 'onsite'
  etaMinutes: number
  distanceKm: number
  origin: 'engineer' | 'site'
  sameCustomer: boolean
  fitsSla: boolean
  lateByMinutes: number
}

export type EngineerSuggestions = {
  ticket: { code: string; onsiteRemainingMinutes: number | null }
  items: EngineerSuggestion[]
}
