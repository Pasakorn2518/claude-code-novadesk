import { describe, expect, it } from 'vitest'
import { ENGINEER_STATUSES, type EngineerStatus } from '../../db/schema'
import { calcEtaMinutes, evaluateFit, haversineKm, rankSuggestions } from './eta'

// พิกัดจากหัวข้อ 10 ของสเปก
const OPD = { lat: 13.7645, lng: 100.5312 }
const ADMIN = { lat: 13.7652, lng: 100.5321 }
const SUKANYA = { lat: 13.721, lng: 100.529 }
const WICHAI = { lat: 13.7563, lng: 100.5418 }

describe('haversineKm (AC-2)', () => {
  it('คำนวณระยะจากสุกัญญาถึงอาคารผู้ป่วยนอกได้ประมาณ 4.8428 กม.', () => {
    expect(haversineKm(SUKANYA, OPD)).toBeCloseTo(4.8428, 3)
  })

  it('คำนวณระยะจากอาคารผู้ป่วยนอกถึงอาคารอำนวยการได้ประมาณ 0.1245 กม.', () => {
    expect(haversineKm(OPD, ADMIN)).toBeCloseTo(0.1245, 3)
  })

  it('คำนวณระยะจากตำแหน่งของวิชัยถึงอาคารอำนวยการได้ประมาณ 1.4411 กม.', () => {
    expect(haversineKm(WICHAI, ADMIN)).toBeCloseTo(1.4411, 3)
  })

  it('จุดเดียวกันได้ระยะ 0', () => {
    expect(haversineKm(OPD, OPD)).toBe(0)
  })

  it('สลับจุดเริ่มกับจุดปลายแล้วได้ระยะเท่าเดิม', () => {
    expect(haversineKm(SUKANYA, OPD)).toBeCloseTo(haversineKm(OPD, SUKANYA), 10)
  })

  it('ใช้รัศมีโลก 6371 กม. (ต่าง 1 องศา Latitude ได้ประมาณ 111.19 กม.)', () => {
    expect(haversineKm({ lat: 0, lng: 100 }, { lat: 1, lng: 100 })).toBeCloseTo(111.195, 2)
  })
})

describe('calcEtaMinutes (AC-2)', () => {
  it('ตัวอย่าง 1: ช่างว่าง ระยะ 4.8428 กม. ได้ 10 + 10 = 20 นาที', () => {
    expect(calcEtaMinutes({ distanceKm: 4.8428, engineerStatus: 'available' })).toBe(20)
  })

  it('ตัวอย่าง 2: ช่างกำลังเดินทาง ระยะ 0.1245 กม. ได้ 1 + 40 = 41 นาที', () => {
    expect(calcEtaMinutes({ distanceKm: 0.1245, engineerStatus: 'en_route' })).toBe(41)
  })

  it('ตัวอย่าง 2 ถ้าใช้ตำแหน่งช่างเอง ระยะ 1.4411 กม. ได้ 3 + 40 = 43 นาที', () => {
    expect(calcEtaMinutes({ distanceKm: 1.4411, engineerStatus: 'en_route' })).toBe(43)
  })

  it('ปัดขึ้นเฉพาะเวลาเดินทาง: 9.01 นาที เป็น 10 นาที', () => {
    // 4.505 กม. ÷ 30 × 60 = 9.01 นาที
    expect(calcEtaMinutes({ distanceKm: 4.505, engineerStatus: 'available' })).toBe(10 + 10)
  })

  it('ปัดขึ้นแม้เกินเพียงเล็กน้อย: 0.001 กม. เป็น 1 นาที', () => {
    expect(calcEtaMinutes({ distanceKm: 0.001, engineerStatus: 'available' })).toBe(1 + 10)
  })

  it.each([
    { distanceKm: 7.5, travel: 15 },
    { distanceKm: 15, travel: 30 },
    { distanceKm: 30, travel: 60 }
  ])('เวลาเดินทางเป็นจำนวนเต็มพอดี ($distanceKm กม.) ไม่ปัดเกิน', ({ distanceKm, travel }) => {
    expect(calcEtaMinutes({ distanceKm, engineerStatus: 'available' })).toBe(travel + 10)
  })

  it('ระยะ 0 ได้เฉพาะเวลาเตรียมตัว (ว่าง 10 นาที)', () => {
    expect(calcEtaMinutes({ distanceKm: 0, engineerStatus: 'available' })).toBe(10)
  })

  it('ระยะ 0 ของช่างที่ทำงานอื่นได้เฉพาะเวลาเตรียมตัว 40 นาที', () => {
    expect(calcEtaMinutes({ distanceKm: 0, engineerStatus: 'busy' })).toBe(40)
  })

  it.each<[EngineerStatus, number]>([
    ['available', 10],
    ['busy', 40],
    ['en_route', 40],
    ['onsite', 40]
  ])('เวลาเตรียมตัวของช่างสถานะ %s คือ %i นาที', (engineerStatus, prep) => {
    expect(calcEtaMinutes({ distanceKm: 0, engineerStatus })).toBe(prep)
  })

  it('ช่างที่ไม่ใช่ available ทุกสถานะที่ไปได้ (ยกเว้น off) ใช้เวลาเตรียมตัวเท่ากันที่ 40 นาที', () => {
    const working = ENGINEER_STATUSES.filter((s) => s !== 'available' && s !== 'off')
    const etas = working.map((engineerStatus) => calcEtaMinutes({ distanceKm: 3, engineerStatus }))
    expect(new Set(etas).size).toBe(1)
    expect(etas[0]).toBe(6 + 40)
  })
})

describe('evaluateFit (AC-4)', () => {
  it('ETA เท่ากับเวลาที่เหลือพอดี = ทัน SLA และไม่สาย', () => {
    expect(evaluateFit(30, 30)).toEqual({ fitsSla: true, lateByMinutes: 0 })
  })

  it('ETA น้อยกว่าเวลาที่เหลือ = ทัน SLA (ตัวอย่าง 1: ETA 20 เหลือ 30)', () => {
    expect(evaluateFit(20, 30)).toEqual({ fitsSla: true, lateByMinutes: 0 })
  })

  it('ETA เกินเวลาที่เหลือ 1 นาที = ไม่ทัน สาย 1 นาที', () => {
    expect(evaluateFit(31, 30)).toEqual({ fitsSla: false, lateByMinutes: 1 })
  })

  it('ตัวอย่าง 2: ETA 41 เหลือ 30 = ไม่ทัน สาย 11 นาที', () => {
    expect(evaluateFit(41, 30)).toEqual({ fitsSla: false, lateByMinutes: 11 })
  })

  it('เวลาที่เหลือติดลบ (เกิน SLA แล้ว) ไม่ทัน และ lateBy = ETA - remaining รวมเวลาที่เกินมาแล้ว', () => {
    expect(evaluateFit(20, -10)).toEqual({ fitsSla: false, lateByMinutes: 30 })
  })

  it('เวลาที่เหลือเป็น 0 ช่างที่ใช้เวลาเดินทางไม่ทัน และ lateBy เท่ากับ ETA', () => {
    expect(evaluateFit(15, 0)).toEqual({ fitsSla: false, lateByMinutes: 15 })
  })
})

type Item = {
  engineerId: string
  etaMinutes: number
  sameCustomer: boolean
  fitsSla: boolean
}

const item = (
  engineerId: string,
  etaMinutes: number,
  sameCustomer = false,
  fitsSla = true
): Item => ({ engineerId, etaMinutes, sameCustomer, fitsSla })

const ids = (items: Item[]) => items.map((i) => i.engineerId)

describe('rankSuggestions (AC-1, AC-3)', () => {
  it('เรียง ETA น้อยไปมากเมื่อไม่มีช่างของลูกค้ารายเดียวกัน', () => {
    const ranked = rankSuggestions([item('c', 45), item('a', 15), item('b', 20)])

    expect(ids(ranked)).toEqual(['a', 'b', 'c'])
  })

  it('ETA เท่ากันเรียงตาม engineerId', () => {
    const ranked = rankSuggestions([item('eng-c', 20), item('eng-a', 20), item('eng-b', 20)])

    expect(ids(ranked)).toEqual(['eng-a', 'eng-b', 'eng-c'])
  })

  it('ช่างลูกค้ารายเดียวกันที่ทัน SLA ถูกเลื่อนขึ้นก่อน แม้ ETA มากกว่า', () => {
    const ranked = rankSuggestions([item('fast', 15), item('same', 41, true, true)])

    expect(ids(ranked)).toEqual(['same', 'fast'])
  })

  it('ตัวอย่าง 2: ช่างลูกค้ารายเดียวกันที่ไม่ทัน SLA ไม่ถูกเลื่อนขึ้น (สุกัญญา 20 ก่อนวิชัย 41)', () => {
    const ranked = rankSuggestions([item('eng-wichai', 41, true, false), item('eng-sukanya', 20)])

    expect(ids(ranked)).toEqual(['eng-sukanya', 'eng-wichai'])
  })

  it('ช่างลูกค้ารายเดียวกันที่ไม่ทันเรียงรวมกับกลุ่มที่เหลือตาม ETA', () => {
    const ranked = rankSuggestions([
      item('late-same', 30, true, false),
      item('other-slow', 50),
      item('other-fast', 10)
    ])

    expect(ids(ranked)).toEqual(['other-fast', 'late-same', 'other-slow'])
  })

  it('ภายในกลุ่ม sameCustomer และทัน SLA เรียง ETA น้อยไปมาก แล้วตาม engineerId', () => {
    const ranked = rankSuggestions([
      item('s3', 50, true),
      item('s2', 30, true),
      item('s1', 30, true),
      item('x', 10)
    ])

    expect(ids(ranked)).toEqual(['s1', 's2', 's3', 'x'])
  })

  it('ช่างที่ไม่ใช่ลูกค้ารายเดียวกันแต่ทัน SLA ไม่ได้สิทธิ์ขึ้นก่อน', () => {
    const ranked = rankSuggestions([item('other', 10, false, true), item('same', 60, true, true)])

    expect(ids(ranked)).toEqual(['same', 'other'])
  })

  it('รายการว่างคืนรายการว่าง', () => {
    expect(rankSuggestions([])).toEqual([])
  })
})
