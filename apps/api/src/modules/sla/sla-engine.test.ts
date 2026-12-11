import { describe, expect, it } from 'vitest'
import { buildHolidays } from '../../db/seed'
import {
  breachedStages,
  businessMinutesBetween,
  calcSla,
  formatDuration,
  type SlaTicket
} from './sla-engine'

// เวลาทั้งหมดในเทสต์เขียนเป็นเวลาไทย (UTC+7) เพื่อให้อ่านตรงกับสัญญา
const th = (date: string, time: string) => new Date(`${date}T${time}:00+07:00`)

// 2569 (2026): ศ. 4 ธ.ค., ส. 5 ธ.ค. (วันพ่อ), จ. 7 ธ.ค. (ชดเชยวันพ่อ), พฤ. 10 ธ.ค. (รัฐธรรมนูญ)
const holidays = new Set(buildHolidays([2026, 2027]).map((h) => h.date))

const ticket = (over: Partial<SlaTicket> & Pick<SlaTicket, 'reportedAt'>): SlaTicket => ({
  tier: 'premium',
  priority: 2,
  requiresOnsite: false,
  status: 'new',
  pausedReason: null,
  acknowledgedAt: null,
  onsiteAt: null,
  resolvedAt: null,
  ...over
})

describe('businessMinutesBetween (08:30-17:30 จันทร์-ศุกร์ ไม่นับวันหยุด)', () => {
  const cases: Array<[string, Date, Date, number]> = [
    ['ในเวลาทำการวันเดียวกัน', th('2026-12-03', '09:00'), th('2026-12-03', '10:00'), 60],
    ['เริ่มก่อนเปิดทำการ นับตั้งแต่ 08:30', th('2026-12-03', '07:00'), th('2026-12-03', '09:30'), 60],
    ['สิ้นสุดหลังปิดทำการ นับถึง 17:30', th('2026-12-03', '17:00'), th('2026-12-03', '20:00'), 30],
    ['ข้ามคืน', th('2026-12-02', '16:30'), th('2026-12-03', '09:30'), 120],
    ['เต็มหนึ่งวันทำการ = 540 นาที', th('2026-12-03', '00:00'), th('2026-12-03', '23:59'), 540],
    ['ข้ามเสาร์-อาทิตย์', th('2026-12-11', '16:30'), th('2026-12-14', '09:30'), 120],
    ['ข้ามวันหยุดราชการ (พฤ. 10 ธ.ค.)', th('2026-12-09', '16:30'), th('2026-12-11', '09:30'), 120],
    ['ข้ามวันหยุดชดเชย (จ. 7 ธ.ค.)', th('2026-12-04', '16:30'), th('2026-12-08', '09:30'), 120],
    ['เริ่มและจบในวันหยุด = 0', th('2026-12-05', '10:00'), th('2026-12-06', '15:00'), 0],
    ['เวลาย้อนหลัง = 0', th('2026-12-03', '10:00'), th('2026-12-03', '09:00'), 0]
  ]
  it.each(cases)('%s', (_name, from, to, expected) => {
    expect(businessMinutesBetween(from, to, holidays)).toBe(expected)
  })
})

describe('formatDuration (ไม่เกิน 2 หน่วย ระบุ "ทำการ" เมื่อนับเฉพาะเวลาทำการ)', () => {
  const cases: Array<[number, boolean, string]> = [
    [6, false, '6 นาที'],
    [75, false, '1 ชม. 15 นาที'],
    [360, false, '6 ชม.'],
    [45, true, '45 นาที'],
    [120, true, '2 ชม. ทำการ'],
    [135, true, '2 ชม. 15 นาที ทำการ'],
    [540, true, '1 วันทำการ'],
    [600, true, '1 วันทำการ 1 ชม.'],
    [1080, true, '2 วันทำการ'],
    [1620, true, '3 วันทำการ']
  ]
  it.each(cases)('%i นาที (ทำการ=%s) → %s', (minutes, business, expected) => {
    expect(formatDuration(minutes, business)).toBe(expected)
  })
})

describe('calcSla: Premium (24 ชม. ทุกวัน นับนาฬิกาปกติ)', () => {
  const now = th('2026-12-03', '14:00')

  it('ตอบรับ เหลือ 10 นาที', () => {
    const sla = calcSla(ticket({ reportedAt: '2026-12-03T06:55:00.000Z' }), holidays, now)
    expect(sla).toMatchObject({
      stage: 'ack',
      state: 'ok',
      remainingMinutes: 10,
      label: 'ตอบรับ เหลือ 10 นาที',
      target: 'SLA 15 นาที'
    })
  })

  it.each([
    [11, 4, 'ok'],
    [12, 3, 'risk'], // 3 จาก 15 ต่ำกว่า 25%
    [15, 0, 'breach'],
    [20, -5, 'breach']
  ])('ตอบรับ รับแจ้งเมื่อ %i นาทีก่อน → เหลือ %i = %s', (ago, remaining, state) => {
    const reportedAt = new Date(now.getTime() - ago * 60_000).toISOString()
    expect(calcSla(ticket({ reportedAt }), holidays, now)).toMatchObject({
      remainingMinutes: remaining,
      state
    })
  })

  it('เกินเวลาแสดงคำว่า "เกิน"', () => {
    const sla = calcSla(ticket({ reportedAt: '2026-12-03T06:40:00.000Z' }), holidays, now)
    expect(sla.label).toBe('ตอบรับ เกิน 5 นาที')
  })

  it('นับเวลาเสาร์-อาทิตย์และนอกเวลาทำการด้วย', () => {
    const sla = calcSla(
      ticket({ reportedAt: th('2026-12-05', '10:00').toISOString() }),
      holidays,
      th('2026-12-05', '10:30')
    )
    expect(sla).toMatchObject({ state: 'breach', remainingMinutes: -15 })
  })

  it('ถึงหน้างาน เหลือ 1 ชม. 15 นาที จาก SLA 2 ชม.', () => {
    const sla = calcSla(
      ticket({
        requiresOnsite: true,
        status: 'acknowledged',
        reportedAt: '2026-12-03T06:15:00.000Z',
        acknowledgedAt: '2026-12-03T06:20:00.000Z'
      }),
      holidays,
      now
    )
    expect(sla).toMatchObject({
      stage: 'onsite',
      state: 'ok',
      remainingMinutes: 75,
      label: 'ถึงหน้างาน เหลือ 1 ชม. 15 นาที',
      target: 'SLA 2 ชม.'
    })
  })

  it('ถึงหน้างาน เหลือ 30 จาก 120 (พอดี 25%) ใกล้เกิน', () => {
    const sla = calcSla(
      ticket({
        requiresOnsite: true,
        acknowledgedAt: '2026-12-03T05:35:00.000Z',
        reportedAt: '2026-12-03T05:30:00.000Z'
      }),
      holidays,
      now
    )
    expect(sla).toMatchObject({ stage: 'onsite', state: 'risk', remainingMinutes: 30 })
  })

  it('แก้ไขเสร็จ 6 ชม. เมื่อไม่ต้องไปหน้างาน', () => {
    const sla = calcSla(
      ticket({
        status: 'in_progress',
        reportedAt: '2026-12-03T03:00:00.000Z',
        acknowledgedAt: '2026-12-03T03:10:00.000Z'
      }),
      holidays,
      now
    )
    expect(sla).toMatchObject({
      stage: 'resolve',
      remainingMinutes: 120,
      target: 'SLA 6 ชม.'
    })
  })

  it('ผ่านขั้นถึงหน้างานแล้ว ขั้นถัดไปคือแก้ไขเสร็จ', () => {
    const sla = calcSla(
      ticket({
        requiresOnsite: true,
        reportedAt: '2026-12-03T05:00:00.000Z',
        acknowledgedAt: '2026-12-03T05:05:00.000Z',
        onsiteAt: '2026-12-03T06:00:00.000Z'
      }),
      holidays,
      now
    )
    expect(sla.stage).toBe('resolve')
  })
})

describe('calcSla: Standard (จ.-ศ. 08:30-17:30 นับเฉพาะเวลาทำการ)', () => {
  const standard = { tier: 'standard' } as const

  it('ตอบรับ ข้ามคืน: รับแจ้ง พ. 16:30 ตอนนี้ พฤ. 09:00 ใช้ไป 90 นาทีทำการ เกิน 1 ชม.', () => {
    const sla = calcSla(
      ticket({ ...standard, reportedAt: th('2026-12-02', '16:30').toISOString() }),
      holidays,
      th('2026-12-03', '09:00')
    )
    expect(sla).toMatchObject({
      state: 'breach',
      remainingMinutes: -60,
      label: 'ตอบรับ เกิน 1 ชม. ทำการ',
      target: 'SLA 30 นาที'
    })
  })

  it('ตอบรับ ข้ามเสาร์-อาทิตย์และวันหยุดชดเชย ไม่นับเวลาที่ไม่ใช่วันทำการ', () => {
    const sla = calcSla(
      ticket({ ...standard, reportedAt: th('2026-12-04', '16:30').toISOString() }),
      holidays,
      th('2026-12-08', '09:00')
    )
    expect(sla.remainingMinutes).toBe(-60)
  })

  it('ตอบรับ นอกเวลาทำการเวลาไม่เดิน (รับแจ้งเสาร์ ตอนนี้อาทิตย์ = ยังเหลือเต็ม 30 นาที)', () => {
    const sla = calcSla(
      ticket({ ...standard, reportedAt: th('2026-12-05', '10:00').toISOString() }),
      holidays,
      th('2026-12-06', '10:00')
    )
    expect(sla).toMatchObject({ state: 'ok', remainingMinutes: 30 })
  })

  it('ถึงหน้างาน 4 ชม. ทำการ เหลือ 1 ชม. ทำการ (พอดี 25%) ใกล้เกิน', () => {
    const sla = calcSla(
      ticket({
        ...standard,
        requiresOnsite: true,
        reportedAt: th('2026-12-03', '08:30').toISOString(),
        acknowledgedAt: th('2026-12-03', '08:40').toISOString()
      }),
      holidays,
      th('2026-12-03', '11:30')
    )
    expect(sla).toMatchObject({
      stage: 'onsite',
      state: 'risk',
      remainingMinutes: 60,
      label: 'ถึงหน้างาน เหลือ 1 ชม. ทำการ',
      target: 'SLA 4 ชม. ทำการ'
    })
  })

  it('แก้ไขเสร็จ 1 วันทำการ เหลือ 5 ชม. ทำการ', () => {
    const sla = calcSla(
      ticket({
        ...standard,
        status: 'in_progress',
        reportedAt: th('2026-12-03', '14:00').toISOString(),
        acknowledgedAt: th('2026-12-03', '14:10').toISOString()
      }),
      holidays,
      th('2026-12-04', '09:00')
    )
    expect(sla).toMatchObject({
      stage: 'resolve',
      state: 'ok',
      remainingMinutes: 300,
      label: 'แก้ไขเสร็จ เหลือ 5 ชม. ทำการ',
      target: 'SLA 1 วันทำการ'
    })
  })
})

describe('calcSla: Basic (จ.-ศ. 08:30-17:30 นับเฉพาะเวลาทำการ)', () => {
  const basic = { tier: 'basic' } as const

  it('ตอบรับ 2 ชม. ทำการ ข้ามสุดสัปดาห์ เหลือ 30 นาที (พอดี 25%) ใกล้เกิน', () => {
    const sla = calcSla(
      ticket({ ...basic, reportedAt: th('2026-12-11', '16:30').toISOString() }),
      holidays,
      th('2026-12-14', '09:00')
    )
    expect(sla).toMatchObject({
      state: 'risk',
      remainingMinutes: 30,
      label: 'ตอบรับ เหลือ 30 นาที',
      target: 'SLA 2 ชม. ทำการ'
    })
  })

  it('ถึงหน้างาน 1 วันทำการ', () => {
    const sla = calcSla(
      ticket({
        ...basic,
        requiresOnsite: true,
        reportedAt: th('2026-12-03', '08:30').toISOString(),
        acknowledgedAt: th('2026-12-03', '09:00').toISOString()
      }),
      holidays,
      th('2026-12-03', '14:00')
    )
    expect(sla).toMatchObject({ stage: 'onsite', remainingMinutes: 210, target: 'SLA 1 วันทำการ' })
  })

  it('แก้ไขเสร็จ 3 วันทำการ เหลือ 1 วันทำการ', () => {
    const sla = calcSla(
      ticket({
        ...basic,
        status: 'in_progress',
        reportedAt: th('2026-12-14', '09:00').toISOString(),
        acknowledgedAt: th('2026-12-14', '10:00').toISOString()
      }),
      holidays,
      th('2026-12-16', '09:00')
    )
    expect(sla).toMatchObject({
      stage: 'resolve',
      state: 'ok',
      remainingMinutes: 540,
      label: 'แก้ไขเสร็จ เหลือ 1 วันทำการ',
      target: 'SLA 3 วันทำการ'
    })
  })
})

describe('calcSla: คำขอบริการ (P4)', () => {
  it.each(['premium', 'standard', 'basic'] as const)(
    '%s ข้ามขั้นถึงหน้างาน แก้ไขเสร็จภายใน 3 วันทำการ',
    (tier) => {
      const sla = calcSla(
        ticket({
          tier,
          priority: 4,
          requiresOnsite: true,
          status: 'acknowledged',
          reportedAt: th('2026-12-02', '14:00').toISOString(),
          acknowledgedAt: th('2026-12-02', '14:10').toISOString()
        }),
        holidays,
        th('2026-12-03', '14:00')
      )
      expect(sla).toMatchObject({
        stage: 'resolve',
        remainingMinutes: 1080,
        label: 'แก้ไขเสร็จ เหลือ 2 วันทำการ',
        target: 'SLA 3 วันทำการ'
      })
    }
  )

  it('ยังไม่ตอบรับ ขั้นแรกคือตอบรับตามระดับสัญญา', () => {
    const sla = calcSla(
      ticket({ priority: 4, reportedAt: '2026-12-03T06:55:00.000Z' }),
      holidays,
      th('2026-12-03', '14:00')
    )
    expect(sla).toMatchObject({ stage: 'ack', remainingMinutes: 10 })
  })
})

describe('calcSla: หยุดนับและปิดงาน', () => {
  it('รอลูกค้า = หยุดนับ แสดงเหตุผล', () => {
    const sla = calcSla(
      ticket({
        status: 'waiting_customer',
        pausedReason: 'รออนุมัติ Downtime',
        reportedAt: th('2026-12-03', '10:00').toISOString(),
        acknowledgedAt: th('2026-12-03', '10:05').toISOString()
      }),
      holidays,
      th('2026-12-03', '14:00')
    )
    expect(sla).toMatchObject({ state: 'paused', label: 'หยุดนับ', target: 'รออนุมัติ Downtime' })
  })

  it('รอลูกค้าไม่ระบุเหตุผล ใช้ "รอลูกค้า"', () => {
    const sla = calcSla(
      ticket({ status: 'waiting_customer', reportedAt: th('2026-12-03', '10:00').toISOString() }),
      holidays,
      th('2026-12-03', '14:00')
    )
    expect(sla.target).toBe('รอลูกค้า')
  })

  it('แก้ไขแล้ว ไม่มีขั้นถัดไป', () => {
    const sla = calcSla(
      ticket({ status: 'resolved', reportedAt: th('2026-12-03', '10:00').toISOString() }),
      holidays,
      th('2026-12-03', '14:00')
    )
    expect(sla).toMatchObject({ stage: null, state: 'ok', label: 'แก้ไขแล้ว' })
  })
})

describe('breachedStages (ใช้นับ "ทำได้ตาม SLA" และ "เกิน SLA แยกตามลูกค้า")', () => {
  const now = th('2026-12-03', '14:00')

  it('Premium ตอบรับช้า 20 นาที', () => {
    const t = ticket({
      status: 'resolved',
      reportedAt: th('2026-12-02', '10:00').toISOString(),
      acknowledgedAt: th('2026-12-02', '10:20').toISOString(),
      resolvedAt: th('2026-12-02', '12:00').toISOString()
    })
    expect(breachedStages(t, holidays, now)).toEqual(['ack'])
  })

  it('Standard ตอบรับข้ามสุดสัปดาห์ แต่ใช้เวลาทำการ 90 นาที ถือว่าช้า', () => {
    const t = ticket({
      tier: 'standard',
      status: 'resolved',
      reportedAt: th('2026-12-04', '16:30').toISOString(),
      acknowledgedAt: th('2026-12-08', '09:00').toISOString(),
      resolvedAt: th('2026-12-08', '10:00').toISOString()
    })
    expect(breachedStages(t, holidays, now)).toContain('ack')
  })

  it('Standard ตอบรับทันภายใน 20 นาที ไม่มีขั้นที่เกิน', () => {
    const t = ticket({
      tier: 'standard',
      status: 'resolved',
      reportedAt: th('2026-12-04', '16:30').toISOString(),
      acknowledgedAt: th('2026-12-04', '16:50').toISOString(),
      resolvedAt: th('2026-12-04', '17:10').toISOString()
    })
    expect(breachedStages(t, holidays, now)).toEqual([])
  })

  it('ยังไม่ปิดแต่ขั้นปัจจุบันเกินแล้ว นับว่าเกิน', () => {
    const t = ticket({ reportedAt: th('2026-12-03', '13:00').toISOString() })
    expect(breachedStages(t, holidays, now)).toEqual(['ack'])
  })

  it('คำขอบริการ P4 ไม่นับขั้นถึงหน้างาน', () => {
    const t = ticket({
      priority: 4,
      requiresOnsite: true,
      status: 'resolved',
      reportedAt: th('2026-12-02', '10:00').toISOString(),
      acknowledgedAt: th('2026-12-02', '10:05').toISOString(),
      resolvedAt: th('2026-12-03', '10:00').toISOString()
    })
    expect(breachedStages(t, holidays, now)).toEqual([])
  })
})
