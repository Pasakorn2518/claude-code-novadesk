import { describe, expect, it } from 'vitest'
import {
  THAI_MONTHS,
  formatThaiDate,
  formatThaiTime,
  priorityLabel,
  sortByCodeDesc,
  statusLabel,
  tierLabel,
  toCsv,
  toTicketRow,
  validateTicket
} from './ticket-utils'

// Characterization Test: บันทึกพฤติกรรมปัจจุบันของ legacy/ticket-utils.ts ไว้ก่อน Refactor
// กรณีที่ดูเหมือนบั๊กจะมีเครื่องหมาย "// พฤติกรรมเดิม" ห้ามแก้ค่าที่คาดหวังเพื่อให้ "ถูก"
// ถ้า Refactor แล้วเทสต์เหล่านี้เปลี่ยน ให้ตัดสินใจอย่างตั้งใจว่าจะรักษาหรือแก้พฤติกรรม

const now = '2026-12-03T07:00:00.000Z'
const minutesAgo = (m: number) => new Date(Date.parse(now) - m * 60_000).toISOString()

describe('THAI_MONTHS', () => {
  it('มี 12 เดือน เรียงจาก ม.ค. ถึง ธ.ค.', () => {
    expect(THAI_MONTHS).toHaveLength(12)
    expect(THAI_MONTHS[0]).toBe('ม.ค.')
    expect(THAI_MONTHS[8]).toBe('ก.ย.')
    expect(THAI_MONTHS[11]).toBe('ธ.ค.')
  })
})

describe('statusLabel', () => {
  it('แปลงสถานะทั้ง 6 เป็นข้อความไทย', () => {
    expect(statusLabel('new')).toBe('ใหม่')
    expect(statusLabel('acknowledged')).toBe('ตอบรับแล้ว')
    expect(statusLabel('in_progress')).toBe('กำลังแก้ไข')
    expect(statusLabel('en_route')).toBe('ช่างกำลังเดินทาง')
    expect(statusLabel('waiting_customer')).toBe('รอลูกค้า')
    expect(statusLabel('resolved')).toBe('แก้ไขแล้ว')
  })

  it('สถานะที่ไม่รู้จักคืนค่าเดิมกลับไปตรง ๆ', () => {
    // พฤติกรรมเดิม: ไม่มี Error และไม่มีข้อความสำรอง หน้าจอจะเห็นรหัสภาษาอังกฤษ
    expect(statusLabel('closed')).toBe('closed')
    expect(statusLabel(undefined)).toBeUndefined()
    expect(statusLabel('NEW')).toBe('NEW')
  })
})

describe('priorityLabel', () => {
  it('แปลง P1-P4 เป็นข้อความไทย', () => {
    expect(priorityLabel(1)).toBe('P1 วิกฤต')
    expect(priorityLabel(2)).toBe('P2 สูง')
    expect(priorityLabel(3)).toBe('P3 ปานกลาง')
    expect(priorityLabel(4)).toBe('P4 คำขอบริการ')
  })

  it('ยอมรับตัวเลขที่เป็นสตริง', () => {
    // พฤติกรรมเดิม: ใช้ == จึงเทียบแบบหลวม '1' ผ่านเหมือน 1
    expect(priorityLabel('1')).toBe('P1 วิกฤต')
    expect(priorityLabel('4')).toBe('P4 คำขอบริการ')
  })

  it('ค่านอกช่วงต่อเป็น P + ค่าที่ได้รับ', () => {
    // พฤติกรรมเดิม: ไม่ตรวจช่วง 1-4
    expect(priorityLabel(5)).toBe('P5')
    expect(priorityLabel(0)).toBe('P0')
    expect(priorityLabel(undefined)).toBe('Pundefined')
    expect(priorityLabel(null)).toBe('Pnull')
  })
})

describe('tierLabel', () => {
  it('แปลงระดับสัญญาเป็นชื่อแสดงผล', () => {
    expect(tierLabel('premium')).toBe('Premium')
    expect(tierLabel('standard')).toBe('Standard')
    expect(tierLabel('basic')).toBe('Basic')
  })

  it('ค่าที่ไม่รู้จักคืนค่าเดิมกลับไป', () => {
    // พฤติกรรมเดิม: แยกตัวพิมพ์เล็กใหญ่ 'Premium' ไม่ถูกแปลง
    expect(tierLabel('Premium')).toBe('Premium')
    expect(tierLabel('gold')).toBe('gold')
    expect(tierLabel(undefined)).toBeUndefined()
  })
})

describe('formatThaiDate', () => {
  it('สตริงวันที่ 10 ตัว (YYYY-MM-DD) ตีความเป็นเที่ยงคืนเวลาไทย แล้วแสดงเป็น พ.ศ.', () => {
    expect(formatThaiDate('2026-09-30')).toBe('30 ก.ย. 2569')
    expect(formatThaiDate('2026-01-01')).toBe('1 ม.ค. 2569')
  })

  it('ไม่เติมศูนย์หน้าวันที่', () => {
    expect(formatThaiDate('2026-12-05')).toBe('5 ธ.ค. 2569')
  })

  it('ISO แบบเต็มถูกแปลงเป็นเวลาไทย (UTC+7) ก่อนอ่านวันที่', () => {
    // 17:30 UTC ของ 3 ธ.ค. คือ 00:30 ของ 4 ธ.ค. ในไทย
    expect(formatThaiDate('2026-12-03T17:30:00.000Z')).toBe('4 ธ.ค. 2569')
    expect(formatThaiDate('2026-12-03T16:59:59.000Z')).toBe('3 ธ.ค. 2569')
  })

  it('รับ Date object และตัวเลข timestamp', () => {
    expect(formatThaiDate(new Date('2026-09-29T20:00:00.000Z'))).toBe('30 ก.ย. 2569')
    expect(formatThaiDate(Date.parse('2026-09-29T20:00:00.000Z'))).toBe('30 ก.ย. 2569')
  })

  it('ค่าว่างคืนสตริงว่าง', () => {
    expect(formatThaiDate('')).toBe('')
    expect(formatThaiDate(null)).toBe('')
    expect(formatThaiDate(undefined)).toBe('')
    // พฤติกรรมเดิม: timestamp 0 (1 ม.ค. 1970) เป็น falsy จึงคืนสตริงว่างแทนที่จะเป็น 1 ม.ค. 2513
    expect(formatThaiDate(0)).toBe('')
  })

  it('วันที่ที่อ่านไม่ได้ได้ข้อความ NaN แทนการโยน Error', () => {
    // พฤติกรรมเดิม: ไม่ตรวจความถูกต้องของวันที่
    expect(formatThaiDate('not-a-date')).toBe('NaN undefined NaN')
    expect(formatThaiDate('abcdefghij')).toBe('NaN undefined NaN')
  })

  it('สตริง 10 ตัวที่ไม่ใช่รูปแบบ YYYY-MM-DD ก็ถูกต่อ T00:00:00+07:00 แล้วอ่านไม่ได้', () => {
    // พฤติกรรมเดิม: เดารูปแบบจากความยาวสตริงเท่านั้น
    expect(formatThaiDate('30/09/2026')).toBe('NaN undefined NaN')
  })
})

describe('formatThaiTime', () => {
  it('แสดงเวลาไทยแบบ HH:mm', () => {
    expect(formatThaiTime('2026-12-03T06:00:00.000Z')).toBe('13:00')
    expect(formatThaiTime('2026-12-03T05:45:00.000Z')).toBe('12:45')
  })

  it('เติมศูนย์หน้าชั่วโมงและนาทีที่น้อยกว่า 10', () => {
    expect(formatThaiTime('2026-12-03T17:05:00.000Z')).toBe('00:05')
    expect(formatThaiTime('2026-12-03T02:09:00.000Z')).toBe('09:09')
  })

  it('ข้ามเที่ยงคืนตามเวลาไทย', () => {
    expect(formatThaiTime('2026-12-03T16:59:00.000Z')).toBe('23:59')
    expect(formatThaiTime('2026-12-03T17:00:00.000Z')).toBe('00:00')
  })

  it('ไม่ตัดวินาทีด้วยการปัด แต่ตัดทิ้ง', () => {
    expect(formatThaiTime('2026-12-03T06:00:59.999Z')).toBe('13:00')
  })

  it('ค่าว่างคืนสตริงว่าง', () => {
    expect(formatThaiTime('')).toBe('')
    expect(formatThaiTime(null)).toBe('')
    expect(formatThaiTime(undefined)).toBe('')
    // พฤติกรรมเดิม: timestamp 0 เป็น falsy
    expect(formatThaiTime(0)).toBe('')
  })

  it('เวลาที่อ่านไม่ได้ได้ NaN:NaN แทนการโยน Error', () => {
    // พฤติกรรมเดิม
    expect(formatThaiTime('not-a-date')).toBe('NaN:NaN')
  })

  it('สตริงวันที่ 10 ตัวถูกอ่านเป็น UTC ไม่ใช่เวลาไทย', () => {
    // พฤติกรรมเดิม: ต่างจาก formatThaiDate ที่ตีความเป็นเวลาไทย จึงได้ 07:00 ไม่ใช่ 00:00
    expect(formatThaiTime('2026-09-30')).toBe('07:00')
  })
})

describe('toTicketRow', () => {
  const baseRow = () => ({
    ticket: {
      id: 't-1',
      code: 'ND-2042',
      title: 'Wi-Fi ชั้น 3 หลุดบ่อย',
      priority: 2,
      status: 'acknowledged',
      requiresOnsite: 1,
      reportedAt: minutesAgo(60),
      acknowledgedAt: minutesAgo(50)
    },
    customer: { id: 'c-1', name: 'บริษัท ตัวอย่าง จำกัด', extra: 'ไม่ถูกส่งออก' },
    contract: { id: 'k-1', number: 'MA-2568-031', tier: 'premium', endDate: '2026-12-31' },
    engineer: { id: 'e-1', name: 'วิชัย', initials: 'วช', phone: 'ไม่ถูกส่งออก' }
  })

  it('ประกอบแถวพร้อมข้อความไทย วันที่ เวลา และ SLA', () => {
    const row = toTicketRow(baseRow(), now)

    expect(row).toEqual({
      id: 't-1',
      code: 'ND-2042',
      title: 'Wi-Fi ชั้น 3 หลุดบ่อย',
      priority: 2,
      priorityLabel: 'P2 สูง',
      status: 'acknowledged',
      statusLabel: 'ตอบรับแล้ว',
      requiresOnsite: true,
      reportedAt: minutesAgo(60),
      reportedAtText: '3 ธ.ค. 2569 13:00',
      customer: { id: 'c-1', name: 'บริษัท ตัวอย่าง จำกัด' },
      contract: { id: 'k-1', number: 'MA-2568-031', tier: 'premium', tierLabel: 'Premium' },
      engineer: { id: 'e-1', name: 'วิชัย', initials: 'วช' },
      sla: {
        stage: 'onsite',
        stageName: 'ถึงหน้างาน',
        state: 'ok',
        remainingMinutes: 60,
        usedPercent: 50,
        label: 'ถึงหน้างาน เหลือ 1 ชม.',
        target: 'SLA 2 ชม.'
      }
    })
  })

  it('คัดลอกเฉพาะฟิลด์ที่กำหนดของลูกค้าและช่าง', () => {
    const row = toTicketRow(baseRow(), now)

    expect(row.customer).not.toHaveProperty('extra')
    expect(row.engineer).not.toHaveProperty('phone')
  })

  it('ไม่มีช่างได้ engineer เป็น null', () => {
    const noEngineer = { ...baseRow(), engineer: undefined }
    const nullEngineer = { ...baseRow(), engineer: null }
    // พฤติกรรมเดิม: Join ที่ไม่เจอช่างอาจให้ออบเจ็กต์ที่ id เป็น null ก็นับว่าไม่มีช่าง
    const emptyEngineer = { ...baseRow(), engineer: { id: null, name: null, initials: null } }

    expect(toTicketRow(noEngineer, now).engineer).toBeNull()
    expect(toTicketRow(nullEngineer, now).engineer).toBeNull()
    expect(toTicketRow(emptyEngineer, now).engineer).toBeNull()
  })

  it('requiresOnsite แปลงเป็น boolean', () => {
    const base = baseRow()
    const falsy = { ...base, ticket: { ...base.ticket, requiresOnsite: 0 } }
    const missing = { ...base, ticket: { ...base.ticket, requiresOnsite: undefined } }
    const truthy = { ...base, ticket: { ...base.ticket, requiresOnsite: true } }

    expect(toTicketRow(falsy, now).requiresOnsite).toBe(false)
    expect(toTicketRow(missing, now).requiresOnsite).toBe(false)
    expect(toTicketRow(truthy, now).requiresOnsite).toBe(true)
  })

  it('Ticket ที่แก้ไขแล้วได้ SLA แบบ "แก้ไขแล้ว"', () => {
    const base = baseRow()
    const row = toTicketRow({ ...base, ticket: { ...base.ticket, status: 'resolved' } }, now)

    expect(row.statusLabel).toBe('แก้ไขแล้ว')
    expect(row.sla).toEqual({
      stage: null,
      stageName: '',
      state: 'ok',
      remainingMinutes: 0,
      usedPercent: 100,
      label: 'แก้ไขแล้ว',
      target: ''
    })
  })

  it('เกินเวลาได้ state เป็น breach และ label เป็นเกิน', () => {
    const base = baseRow()
    const late = { ...base.ticket, reportedAt: minutesAgo(130), acknowledgedAt: minutesAgo(120) }
    const row = toTicketRow({ ...base, ticket: late }, now)

    expect(row.sla.state).toBe('breach')
    expect(row.sla.label).toBe('ถึงหน้างาน เกิน 10 นาที')
  })

  it('ไม่ส่ง now จะใช้เวลาปัจจุบันของเครื่อง', () => {
    const base = baseRow()
    const justNow = { ...base.ticket, reportedAt: new Date().toISOString() }
    const row = toTicketRow({ ...base, ticket: justNow })

    expect(row.sla.stage).toBe('onsite')
    expect(row.sla.state).toBe('ok')
  })

  it('reportedAt ที่เป็นค่าว่างได้ข้อความวันที่เป็นช่องว่างเดี่ยว', () => {
    // พฤติกรรมเดิม: ต่อสตริงว่างสองส่วนกับช่องว่าง ไม่ตัดช่องว่างท้าย
    const base = baseRow()
    const row = toTicketRow({ ...base, ticket: { ...base.ticket, reportedAt: null } }, now)

    expect(row.reportedAtText).toBe(' ')
  })

  it('ระดับสัญญาที่ไม่รู้จักโยน TypeError', () => {
    // พฤติกรรมเดิม: calcSla อ่านเป้าหมายจากตารางโดยไม่ตรวจว่ามีระดับสัญญานั้น
    const base = baseRow()
    const bad = { ...base, contract: { ...base.contract, tier: 'gold' } }

    expect(() => toTicketRow(bad, now)).toThrow(TypeError)
  })

  it('ไม่มี contract หรือ ticket ใน row โยน TypeError', () => {
    // พฤติกรรมเดิม: ไม่ตรวจโครงสร้าง row
    const { contract: _contract, ...withoutContract } = baseRow()

    expect(() => toTicketRow(withoutContract, now)).toThrow(TypeError)
    expect(() => toTicketRow({}, now)).toThrow(TypeError)
  })
})

describe('validateTicket', () => {
  const valid = {
    title: 'เครื่องพิมพ์ชั้น 2 ใช้งานไม่ได้',
    customerId: 'c-1',
    contractId: 'k-1',
    priority: 3
  }

  it('ข้อมูลครบถูกต้องไม่มี Error', () => {
    expect(validateTicket(valid)).toEqual([])
  })

  it('ไม่มีข้อมูลเลยได้ Error ข้อเดียว', () => {
    expect(validateTicket(null)).toEqual(['ไม่มีข้อมูล'])
    expect(validateTicket(undefined)).toEqual(['ไม่มีข้อมูล'])
  })

  it('ออบเจ็กต์ว่างได้ Error ทุกฟิลด์ตามลำดับ', () => {
    expect(validateTicket({})).toEqual([
      'ต้องระบุเรื่อง',
      'ต้องระบุลูกค้า',
      'ต้องระบุสัญญา',
      'ต้องระบุระดับความสำคัญ'
    ])
  })

  it('เรื่องที่เป็นช่องว่างล้วนถือว่าไม่ได้ระบุ', () => {
    expect(validateTicket({ ...valid, title: '   ' })).toEqual(['ต้องระบุเรื่อง'])
    expect(validateTicket({ ...valid, title: '' })).toEqual(['ต้องระบุเรื่อง'])
  })

  it('เรื่องยาวเกิน 200 ตัวอักษรผิด แต่ 200 ตัวพอดีผ่าน', () => {
    expect(validateTicket({ ...valid, title: 'ก'.repeat(200) })).toEqual([])
    expect(validateTicket({ ...valid, title: 'ก'.repeat(201) })).toEqual([
      'เรื่องยาวเกิน 200 ตัวอักษร'
    ])
  })

  it('ความยาวนับก่อนตัดช่องว่าง', () => {
    // พฤติกรรมเดิม: ใช้ title.length ไม่ใช่ title.trim().length
    expect(validateTicket({ ...valid, title: ' ' + 'ก'.repeat(200) })).toEqual([
      'เรื่องยาวเกิน 200 ตัวอักษร'
    ])
  })

  it('priority นอกช่วง 1-4 ผิด', () => {
    expect(validateTicket({ ...valid, priority: 0 })).toEqual(['ระดับความสำคัญต้องเป็น 1-4'])
    expect(validateTicket({ ...valid, priority: 5 })).toEqual(['ระดับความสำคัญต้องเป็น 1-4'])
    expect(validateTicket({ ...valid, priority: 1 })).toEqual([])
    expect(validateTicket({ ...valid, priority: 4 })).toEqual([])
  })

  it('priority เป็น null ถือว่าไม่ได้ระบุ', () => {
    // พฤติกรรมเดิม: ใช้ == undefined จึงจับ null ด้วย
    expect(validateTicket({ ...valid, priority: null })).toEqual(['ต้องระบุระดับความสำคัญ'])
  })

  it('priority ที่เป็นทศนิยมหรือสตริงตัวเลขผ่านการตรวจ', () => {
    // พฤติกรรมเดิม: ตรวจแค่ช่วง ไม่ตรวจว่าเป็นจำนวนเต็มหรือชนิดข้อมูล
    expect(validateTicket({ ...valid, priority: 2.5 })).toEqual([])
    expect(validateTicket({ ...valid, priority: '2' })).toEqual([])
    expect(validateTicket({ ...valid, priority: '0' })).toEqual(['ระดับความสำคัญต้องเป็น 1-4'])
  })

  it('priority ที่ไม่ใช่ตัวเลขผ่านการตรวจ', () => {
    // พฤติกรรมเดิม: เทียบกับ NaN ได้ false ทั้งสองฝั่ง จึงไม่มี Error
    expect(validateTicket({ ...valid, priority: 'สูง' })).toEqual([])
  })

  it('เรื่องที่ไม่ใช่สตริงโยน TypeError', () => {
    // พฤติกรรมเดิม: เรียก .trim() โดยไม่ตรวจชนิด
    expect(() => validateTicket({ ...valid, title: 123 })).toThrow(TypeError)
  })

  it('สะสม Error หลายข้อพร้อมกัน', () => {
    expect(validateTicket({ title: 'ก'.repeat(201), priority: 9 })).toEqual([
      'เรื่องยาวเกิน 200 ตัวอักษร',
      'ต้องระบุลูกค้า',
      'ต้องระบุสัญญา',
      'ระดับความสำคัญต้องเป็น 1-4'
    ])
  })
})

describe('toCsv', () => {
  const header = 'code,title,customer,contract,tier,priority,status,sla\n'
  const makeRow = (overrides: Record<string, unknown> = {}) => ({
    code: 'ND-2042',
    title: 'Wi-Fi หลุดบ่อย',
    customer: { name: 'บริษัท ตัวอย่าง จำกัด' },
    contract: { number: 'MA-2568-031', tier: 'premium' },
    priority: 2,
    status: 'acknowledged',
    sla: { label: 'ถึงหน้างาน เหลือ 1 ชม.' },
    ...overrides
  })

  it('รายการว่างได้เฉพาะหัวตาราง', () => {
    expect(toCsv([])).toBe(header)
  })

  it('หนึ่งแถวต่อหนึ่งบรรทัด ปิดท้ายด้วย newline', () => {
    expect(toCsv([makeRow()])).toBe(
      header +
        'ND-2042,"Wi-Fi หลุดบ่อย",บริษัท ตัวอย่าง จำกัด,MA-2568-031,premium,2,acknowledged,ถึงหน้างาน เหลือ 1 ชม.\n'
    )
  })

  it('คงลำดับแถวตามที่ส่งมา', () => {
    const csv = toCsv([makeRow({ code: 'ND-2' }), makeRow({ code: 'ND-1' })])

    expect(csv.split('\n').slice(1, 3).map((l) => l.split(',')[0])).toEqual(['ND-2', 'ND-1'])
  })

  it('ครอบ title ด้วยเครื่องหมายคำพูดและ escape เครื่องหมายคำพูดภายใน', () => {
    const csv = toCsv([makeRow({ title: 'จอ "Dell" เสีย, ต้องเปลี่ยน' })])

    expect(csv).toContain(',"จอ ""Dell"" เสีย, ต้องเปลี่ยน",')
  })

  it('ไม่ escape ฟิลด์อื่นนอกจาก title', () => {
    // พฤติกรรมเดิม: ชื่อลูกค้าที่มีคอมมา "บริษัท เอ, จำกัด" ทำให้จำนวนคอลัมน์เพี้ยน
    const csv = toCsv([makeRow({ customer: { name: 'บริษัท เอ, จำกัด' } })])
    const line = csv.split('\n')[1] as string

    expect(line).toContain(',บริษัท เอ, จำกัด,')
    expect(line.split(',').length).toBeGreaterThan(8)
  })

  it('ค่าที่ขึ้นต้นด้วย = หรือ + ไม่ถูกป้องกัน CSV injection', () => {
    // พฤติกรรมเดิม: ส่งออกตามที่เป็น
    const csv = toCsv([makeRow({ title: '=1+1', customer: { name: '=HYPERLINK("x")' } })])

    expect(csv).toContain(',"=1+1",=HYPERLINK("x"),')
  })

  it('title ที่ไม่ใช่สตริงถูกแปลงเป็นสตริง', () => {
    expect(toCsv([makeRow({ title: 42 })])).toContain(',"42",')
    // พฤติกรรมเดิม: null กลายเป็นคำว่า null
    expect(toCsv([makeRow({ title: null })])).toContain(',"null",')
  })

  it('ขึ้นบรรทัดใหม่ใน title ไม่ถูกจัดการ', () => {
    // พฤติกรรมเดิม: อยู่ในเครื่องหมายคำพูดจึงเป็น CSV ที่ถูกต้องตามมาตรฐาน แต่ไม่ได้ตั้งใจ
    expect(toCsv([makeRow({ title: 'บรรทัด 1\nบรรทัด 2' })])).toContain('"บรรทัด 1\nบรรทัด 2"')
  })

  it('ฟิลด์ที่ขาดโยน TypeError หรือพิมพ์เป็น undefined', () => {
    // พฤติกรรมเดิม: อ่าน customer.name โดยไม่ตรวจ ถ้า customer หาย โยน Error
    expect(() => toCsv([makeRow({ customer: undefined })])).toThrow(TypeError)
    // ฟิลด์ระดับบนที่หายถูกพิมพ์เป็นคำว่า undefined
    expect(toCsv([makeRow({ status: undefined })])).toContain(',undefined,')
  })
})

describe('sortByCodeDesc', () => {
  it('เรียงรหัสจากมากไปน้อย', () => {
    const rows = [{ code: 'ND-2001' }, { code: 'ND-2003' }, { code: 'ND-2002' }]

    expect(sortByCodeDesc(rows).map((r) => r.code)).toEqual(['ND-2003', 'ND-2002', 'ND-2001'])
  })

  it('เทียบเป็นข้อความ ND-999 จึงมาก่อน ND-1000', () => {
    // พฤติกรรมเดิม: เป็นบั๊กเดียวกับที่เคยแก้ในการสร้างรหัส Ticket (commit 92614ba)
    const rows = [{ code: 'ND-1000' }, { code: 'ND-999' }, { code: 'ND-1001' }]

    expect(sortByCodeDesc(rows).map((r) => r.code)).toEqual(['ND-999', 'ND-1001', 'ND-1000'])
  })

  it('แก้ array ที่ส่งเข้ามาโดยตรงและคืน array เดิม', () => {
    // พฤติกรรมเดิม: sort ทำงานแบบ in-place ไม่ได้สร้างสำเนา
    const rows = [{ code: 'ND-1' }, { code: 'ND-3' }, { code: 'ND-2' }]
    const result = sortByCodeDesc(rows)

    expect(result).toBe(rows)
    expect(rows.map((r) => r.code)).toEqual(['ND-3', 'ND-2', 'ND-1'])
  })

  it('รหัสซ้ำคงลำดับเดิมของแถวที่รหัสเท่ากัน', () => {
    const rows = [
      { code: 'ND-5', n: 1 },
      { code: 'ND-5', n: 2 },
      { code: 'ND-6', n: 3 }
    ]

    expect(sortByCodeDesc(rows).map((r) => r.n)).toEqual([3, 1, 2])
  })

  it('array ว่างคืน array ว่าง', () => {
    expect(sortByCodeDesc([])).toEqual([])
  })
})
