import type { Db } from './client'
import {
  alertRules,
  contracts,
  customers,
  engineers,
  holidays,
  sites,
  ticketEvents,
  tickets,
  type NewTicket
} from './schema'

// ข้อมูลตั้งต้นของ NovaDesk (ข้อมูลสมมติทั้งหมด ชื่อลูกค้า ช่าง และเลขสัญญาไม่ใช่ของจริง)
// - seedReference: ลูกค้า สัญญา หน้างาน ช่าง วันหยุด (ใช้ทั้ง npm run db:reset และเทสต์)
// - seedDev: Ticket ที่เวลานับถอยหลังจาก "ตอนนี้" เพื่อให้หน้าคิวงานมีสถานะ SLA ครบทุกแบบทุกครั้งที่ Reset

export const CUSTOMERS = [
  {
    id: 'cus-napalai-logis',
    name: 'บจ. นภาลัยโลจิสติกส์',
    contactName: 'ศุภชัย แสงทอง',
    contactPhone: '02-555-0101'
  },
  {
    id: 'cus-vejthara',
    name: 'รพ.เวชธารา',
    contactName: 'อรทัย พูลผล',
    contactPhone: '02-555-0142'
  },
  {
    id: 'cus-sriaksorn',
    name: 'บจ. ศรีอักษรการพิมพ์',
    contactName: 'วรรณา ศรีอักษร',
    contactPhone: '02-555-0177'
  },
  {
    id: 'cus-weerawat-law',
    name: 'สนง.กฎหมายวีรวัฒน์',
    contactName: 'วีรวัฒน์ ธรรมรักษ์',
    contactPhone: '02-555-0190'
  },
  {
    id: 'cus-pruksa-foods',
    name: 'บจ. พฤกษาฟู้ดส์',
    contactName: 'ประเสริฐ ใบเขียว',
    contactPhone: '034-555-012'
  },
  {
    id: 'cus-chaopraya-school',
    name: 'โรงเรียนเจ้าพระยาวิทยา',
    contactName: 'สมศรี ริมน้ำ',
    contactPhone: '02-555-0233'
  }
]

export const CONTRACTS = [
  {
    id: 'ma-2569-003',
    number: 'MA-2569-003',
    customerId: 'cus-napalai-logis',
    tier: 'premium',
    startDate: '2026-01-01',
    endDate: '2026-12-31'
  },
  {
    id: 'ma-2569-014',
    number: 'MA-2569-014',
    customerId: 'cus-vejthara',
    tier: 'premium',
    startDate: '2026-04-01',
    endDate: '2027-03-31'
  },
  {
    id: 'ma-2569-021',
    number: 'MA-2569-021',
    customerId: 'cus-sriaksorn',
    tier: 'standard',
    startDate: '2026-06-01',
    endDate: '2027-05-31'
  },
  {
    id: 'ma-2569-027',
    number: 'MA-2569-027',
    customerId: 'cus-weerawat-law',
    tier: 'basic',
    startDate: '2026-07-01',
    endDate: '2027-06-30'
  },
  {
    id: 'ma-2569-008',
    number: 'MA-2569-008',
    customerId: 'cus-pruksa-foods',
    tier: 'standard',
    startDate: '2026-02-01',
    endDate: '2027-01-31'
  },
  // สัญญาที่สิ้นสุดแล้ว ใช้ทดสอบกรณีรับแจ้งเหตุด้วยสัญญาหมดอายุ
  {
    id: 'ma-2568-031',
    number: 'MA-2568-031',
    customerId: 'cus-pruksa-foods',
    tier: 'basic',
    startDate: '2025-10-01',
    endDate: '2026-09-30'
  },
  {
    id: 'ma-2569-030',
    number: 'MA-2569-030',
    customerId: 'cus-chaopraya-school',
    tier: 'basic',
    startDate: '2026-08-01',
    endDate: '2027-07-31'
  }
] satisfies (typeof contracts.$inferInsert)[]

export const SITES = [
  {
    id: 'site-napalai-rangsit',
    customerId: 'cus-napalai-logis',
    name: 'คลังสินค้ารังสิต',
    address: 'ถนนพหลโยธิน ตำบลประชาธิปัตย์ อำเภอธัญบุรี ปทุมธานี',
    lat: 14.0208,
    lng: 100.615
  },
  {
    id: 'site-napalai-bangna',
    customerId: 'cus-napalai-logis',
    name: 'สำนักงานใหญ่ บางนา',
    address: 'ถนนบางนา-ตราด แขวงบางนา เขตบางนา กรุงเทพฯ',
    lat: 13.668,
    lng: 100.634
  },
  {
    id: 'site-vejthara-opd',
    customerId: 'cus-vejthara',
    name: 'อาคารผู้ป่วยนอก',
    address: 'ถนนพระรามที่ 6 แขวงทุ่งพญาไท เขตราชเทวี กรุงเทพฯ',
    lat: 13.7645,
    lng: 100.5312
  },
  {
    id: 'site-vejthara-admin',
    customerId: 'cus-vejthara',
    name: 'อาคารอำนวยการ',
    address: 'ถนนพระรามที่ 6 แขวงทุ่งพญาไท เขตราชเทวี กรุงเทพฯ',
    lat: 13.7652,
    lng: 100.5321
  },
  {
    id: 'site-sriaksorn-hq',
    customerId: 'cus-sriaksorn',
    name: 'สำนักงานใหญ่ บางซื่อ',
    address: 'ถนนประชาราษฎร์สาย 2 แขวงบางซื่อ เขตบางซื่อ กรุงเทพฯ',
    lat: 13.8101,
    lng: 100.5302
  },
  {
    id: 'site-sriaksorn-chonburi',
    customerId: 'cus-sriaksorn',
    name: 'สาขาชลบุรี',
    address: 'ถนนสุขุมวิท ตำบลบ้านสวน อำเภอเมืองชลบุรี ชลบุรี',
    lat: 13.3611,
    lng: 100.9847
  },
  {
    id: 'site-weerawat-sathorn',
    customerId: 'cus-weerawat-law',
    name: 'สำนักงาน สาทร',
    address: 'ถนนสาทรเหนือ แขวงสีลม เขตบางรัก กรุงเทพฯ',
    lat: 13.721,
    lng: 100.529
  },
  {
    id: 'site-pruksa-factory',
    customerId: 'cus-pruksa-foods',
    name: 'โรงงานสมุทรสาคร',
    address: 'ถนนพระราม 2 ตำบลท่าทราย อำเภอเมืองสมุทรสาคร สมุทรสาคร',
    lat: 13.5475,
    lng: 100.274
  },
  {
    id: 'site-pruksa-hq',
    customerId: 'cus-pruksa-foods',
    name: 'สำนักงานใหญ่ พระราม 9',
    address: 'ถนนพระราม 9 แขวงห้วยขวาง เขตห้วยขวาง กรุงเทพฯ',
    lat: 13.757,
    lng: 100.565
  },
  {
    id: 'site-chaopraya-main',
    customerId: 'cus-chaopraya-school',
    name: 'อาคารเรียนหลัก',
    address: 'ถนนรัตนาธิเบศร์ ตำบลบางกระสอ อำเภอเมืองนนทบุรี นนทบุรี',
    lat: 13.8621,
    lng: 100.5144
  }
]

// สำนักงาน NovaDesk (จุดเริ่มต้นของช่างที่อยู่ประจำสำนักงาน)
const OFFICE = { lat: 13.7466, lng: 100.5393 }

export const ENGINEERS = [
  {
    id: 'eng-wichai',
    name: 'วิชัย สายทอง',
    initials: 'วส',
    team: 'network',
    status: 'en_route',
    lat: 13.7563,
    lng: 100.5418,
    currentSiteId: 'site-vejthara-opd'
  },
  {
    id: 'eng-thanakorn',
    name: 'ธนกร รุ่งเรือง',
    initials: 'ธร',
    team: 'network',
    status: 'onsite',
    lat: 14.0208,
    lng: 100.615,
    currentSiteId: 'site-napalai-rangsit'
  },
  {
    id: 'eng-sukanya',
    name: 'สุกัญญา กล้าหาญ',
    initials: 'สก',
    team: 'network',
    status: 'available',
    lat: 13.721,
    lng: 100.529,
    currentSiteId: null
  },
  {
    id: 'eng-pimchanok',
    name: 'พิมพ์ชนก วงศ์ใหญ่',
    initials: 'พว',
    team: 'network',
    status: 'available',
    ...OFFICE,
    currentSiteId: null
  },
  {
    id: 'eng-piyanuch',
    name: 'ปิยะนุช ศรีสวัสดิ์',
    initials: 'ปศ',
    team: 'server',
    status: 'busy',
    ...OFFICE,
    currentSiteId: null
  },
  {
    id: 'eng-anan',
    name: 'อนันต์ ใจดี',
    initials: 'อจ',
    team: 'server',
    status: 'busy',
    ...OFFICE,
    currentSiteId: null
  },
  {
    id: 'eng-kittipong',
    name: 'กิตติพงษ์ มั่นคง',
    initials: 'กม',
    team: 'server',
    status: 'off',
    ...OFFICE,
    currentSiteId: null
  },
  {
    id: 'eng-malee',
    name: 'มาลี ทองดี',
    initials: 'มท',
    team: 'onsite',
    status: 'en_route',
    lat: 13.6531,
    lng: 100.4062,
    currentSiteId: 'site-pruksa-factory'
  },
  {
    id: 'eng-somchai',
    name: 'สมชาย พงษ์ไพร',
    initials: 'สพ',
    team: 'onsite',
    status: 'available',
    ...OFFICE,
    currentSiteId: null
  },
  {
    id: 'eng-narong',
    name: 'ณรงค์ แก้วกล้า',
    initials: 'ณก',
    team: 'onsite',
    status: 'off',
    ...OFFICE,
    currentSiteId: null
  }
] satisfies (typeof engineers.$inferInsert)[]

// วันหยุดราชการที่วันที่คงที่ (ข้อมูลประกอบการฝึก ตรวจประกาศจริงก่อนใช้งานจริง)
// ถ้าตรงกับเสาร์หรืออาทิตย์ จะเพิ่มวันหยุดชดเชยในวันจันทร์ถัดไป
const FIXED_HOLIDAYS: Array<[string, string]> = [
  ['01-01', 'วันขึ้นปีใหม่'],
  ['04-06', 'วันจักรี'],
  ['04-13', 'วันสงกรานต์'],
  ['04-14', 'วันสงกรานต์'],
  ['04-15', 'วันสงกรานต์'],
  ['05-01', 'วันแรงงานแห่งชาติ'],
  ['05-04', 'วันฉัตรมงคล'],
  ['06-03', 'วันเฉลิมพระชนมพรรษาสมเด็จพระราชินี'],
  ['07-28', 'วันเฉลิมพระชนมพรรษาพระบาทสมเด็จพระเจ้าอยู่หัว'],
  ['08-12', 'วันแม่แห่งชาติ'],
  ['10-13', 'วันนวมินทรมหาราช'],
  ['10-23', 'วันปิยมหาราช'],
  ['12-05', 'วันพ่อแห่งชาติ'],
  ['12-10', 'วันรัฐธรรมนูญ'],
  ['12-31', 'วันสิ้นปี']
]

export const buildHolidays = (years: number[]) => {
  const result = new Map<string, string>()
  for (const year of years) {
    for (const [monthDay, name] of FIXED_HOLIDAYS) {
      const date = `${year}-${monthDay}`
      result.set(date, name)
      const weekday = new Date(`${date}T00:00:00Z`).getUTCDay()
      if (weekday === 0 || weekday === 6) {
        const substitute = new Date(`${date}T00:00:00Z`)
        substitute.setUTCDate(substitute.getUTCDate() + (weekday === 6 ? 2 : 1))
        let key = substitute.toISOString().slice(0, 10)
        while (result.has(key)) {
          substitute.setUTCDate(substitute.getUTCDate() + 1)
          key = substitute.toISOString().slice(0, 10)
        }
        result.set(key, `ชดเชย${name}`)
      }
    }
  }
  return [...result.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, name]) => ({ date, name }))
}

// กฎการแจ้งเตือนตาม Mockup 03-sla-dashboard
export const ALERT_RULES = [
  {
    id: 'rule-quarter-left',
    title: 'เหลือเวลา 25% ของ SLA ขั้นใดก็ได้',
    description: 'แจ้งช่างผู้รับผิดชอบทาง LINE',
    enabled: true,
    position: 1
  },
  {
    id: 'rule-travel-too-long',
    title: 'เวลาเดินทางของช่างเกินเวลาที่เหลือก่อนถึงหน้างาน',
    description: 'แจ้งหัวหน้าทีมให้ส่งช่างคนอื่น',
    enabled: true,
    position: 2
  },
  {
    id: 'rule-breach',
    title: 'เกิน SLA',
    description: 'แจ้งหัวหน้าทีมและผู้ดูแลลูกค้า (Account)',
    enabled: true,
    position: 3
  },
  {
    id: 'rule-p1-premium-no-engineer',
    title: 'P1 ของสัญญา Premium ยังไม่มีช่างเกิน 10 นาที',
    description: 'แจ้งทุกคนในทีม',
    enabled: false,
    position: 4
  }
] satisfies (typeof alertRules.$inferInsert)[]

export const seedReference = async (db: Db) => {
  await db.insert(customers).values(CUSTOMERS)
  await db.insert(contracts).values(CONTRACTS)
  await db.insert(sites).values(SITES)
  await db.insert(engineers).values(ENGINEERS)
  await db.insert(holidays).values(buildHolidays([2026, 2027]))
  await db.insert(alertRules).values(ALERT_RULES)
}

type SeedTicket = Omit<NewTicket, 'reportedAt' | 'acknowledgedAt' | 'onsiteAt' | 'resolvedAt'> & {
  /** รับแจ้งเมื่อกี่นาทีก่อน "ตอนนี้" */
  reportedAgo: number
  /** ตอบรับหลังรับแจ้งกี่นาที */
  ackAfter?: number
  onsiteAfter?: number
  resolvedAfter?: number
}

// Ticket ที่ยังไม่ปิด (เลข 4 หลักทั้งหมด)
const OPEN_TICKETS: SeedTicket[] = [
  {
    code: 'ND-2044',
    customerId: 'cus-napalai-logis',
    contractId: 'ma-2569-003',
    siteId: 'site-napalai-bangna',
    title: 'ขอเพิ่มบัญชี VPN ให้พนักงานใหม่ 5 คน',
    priority: 4,
    status: 'in_progress',
    engineerId: 'eng-piyanuch',
    reportedAgo: 1440,
    ackAfter: 10
  },
  {
    code: 'ND-2043',
    customerId: 'cus-chaopraya-school',
    contractId: 'ma-2569-030',
    siteId: 'site-chaopraya-main',
    title: 'โปรเจกเตอร์ห้องประชุมใหญ่เชื่อมต่อ HDMI ไม่ได้',
    priority: 3,
    status: 'new',
    requiresOnsite: true,
    reportedAgo: 30
  },
  {
    code: 'ND-2042',
    customerId: 'cus-vejthara',
    contractId: 'ma-2569-014',
    siteId: 'site-vejthara-opd',
    title: 'Wi-Fi ชั้น 3 อาคารผู้ป่วยนอกใช้งานไม่ได้',
    description:
      'Wi-Fi ชั้น 3 อาคารผู้ป่วยนอกใช้ไม่ได้ทั้งชั้น ไฟที่ Access Point กะพริบสีส้มทุกตัว พยาบาลบันทึกข้อมูลผู้ป่วยผ่านแท็บเล็ตไม่ได้',
    priority: 2,
    status: 'acknowledged',
    requiresOnsite: true,
    reportedAgo: 95,
    ackAfter: 7
  },
  {
    code: 'ND-2041',
    customerId: 'cus-sriaksorn',
    contractId: 'ma-2569-021',
    siteId: 'site-sriaksorn-hq',
    title: 'เครื่องพิมพ์ฝ่ายผลิตพิมพ์ผ่านเครือข่ายไม่ได้',
    priority: 2,
    status: 'acknowledged',
    requiresOnsite: true,
    reportedAgo: 60,
    ackAfter: 12
  },
  {
    code: 'ND-2040',
    customerId: 'cus-sriaksorn',
    contractId: 'ma-2569-021',
    siteId: 'site-sriaksorn-chonburi',
    title: 'VPN Site-to-Site ไปสาขาชลบุรีหลุด',
    priority: 1,
    status: 'new',
    requiresOnsite: true,
    reportedAgo: 24
  },
  {
    code: 'ND-2039',
    customerId: 'cus-napalai-logis',
    contractId: 'ma-2569-003',
    siteId: 'site-napalai-bangna',
    title: 'พื้นที่ดิสก์ File Server เหลือน้อยกว่า 10%',
    priority: 3,
    status: 'in_progress',
    engineerId: 'eng-anan',
    reportedAgo: 200,
    ackAfter: 9
  },
  {
    code: 'ND-2038',
    customerId: 'cus-vejthara',
    contractId: 'ma-2569-014',
    siteId: 'site-vejthara-admin',
    title: 'Storage แจ้งเตือน RAID Degraded ดิสก์ลูกที่ 3 เสีย',
    priority: 2,
    status: 'en_route',
    requiresOnsite: true,
    engineerId: 'eng-wichai',
    reportedAgo: 130,
    ackAfter: 8
  },
  {
    code: 'ND-2037',
    customerId: 'cus-weerawat-law',
    contractId: 'ma-2569-027',
    siteId: 'site-weerawat-sathorn',
    title: 'ขอสร้างอีเมลพนักงานใหม่ 2 คน',
    priority: 4,
    status: 'acknowledged',
    reportedAgo: 600,
    ackAfter: 45
  },
  {
    code: 'ND-2036',
    customerId: 'cus-vejthara',
    contractId: 'ma-2569-014',
    siteId: 'site-vejthara-admin',
    title: 'Backup ระบบ PACS ทำงานช้ากว่าปกติ',
    priority: 2,
    status: 'in_progress',
    engineerId: 'eng-anan',
    reportedAgo: 280,
    ackAfter: 11
  },
  {
    code: 'ND-2035',
    customerId: 'cus-weerawat-law',
    contractId: 'ma-2569-027',
    siteId: 'site-weerawat-sathorn',
    title: 'Switch ห้องบัญชีไม่จ่ายไฟ PoE ให้โทรศัพท์ IP',
    priority: 3,
    status: 'acknowledged',
    requiresOnsite: true,
    engineerId: 'eng-sukanya',
    reportedAgo: 1320,
    ackAfter: 90
  },
  {
    code: 'ND-2034',
    customerId: 'cus-pruksa-foods',
    contractId: 'ma-2569-008',
    siteId: 'site-pruksa-factory',
    title: 'กล้องวงจรปิดในโรงงานออฟไลน์ 4 ตัว',
    priority: 2,
    status: 'en_route',
    requiresOnsite: true,
    engineerId: 'eng-malee',
    reportedAgo: 170,
    ackAfter: 20
  },
  {
    code: 'ND-2033',
    customerId: 'cus-chaopraya-school',
    contractId: 'ma-2569-030',
    siteId: 'site-chaopraya-main',
    title: 'UPS ห้อง Server ส่งเสียงเตือนต่อเนื่อง',
    priority: 2,
    status: 'waiting_customer',
    requiresOnsite: true,
    pausedReason: 'รอลูกค้าเปิดห้อง Server',
    reportedAgo: 400,
    ackAfter: 60
  },
  {
    code: 'ND-2032',
    customerId: 'cus-sriaksorn',
    contractId: 'ma-2569-021',
    siteId: 'site-sriaksorn-hq',
    title: 'อัปเดตแพตช์ความปลอดภัย Windows Server เครื่อง AD',
    priority: 3,
    status: 'in_progress',
    engineerId: 'eng-anan',
    reportedAgo: 700,
    ackAfter: 25
  },
  {
    code: 'ND-2031',
    customerId: 'cus-pruksa-foods',
    contractId: 'ma-2569-008',
    siteId: 'site-pruksa-hq',
    title: 'Backup Job ของเครื่อง ERP ล้มเหลว 2 คืนติดกัน',
    priority: 2,
    status: 'in_progress',
    engineerId: 'eng-piyanuch',
    reportedAgo: 900,
    ackAfter: 18
  },
  {
    code: 'ND-2030',
    customerId: 'cus-napalai-logis',
    contractId: 'ma-2569-003',
    siteId: 'site-napalai-rangsit',
    title: 'Wi-Fi ในคลังสินค้าหลุดเป็นช่วง เครื่องสแกนบาร์โค้ดใช้ไม่ได้',
    priority: 2,
    status: 'acknowledged',
    requiresOnsite: true,
    reportedAgo: 50,
    ackAfter: 6
  },
  {
    code: 'ND-2027',
    customerId: 'cus-pruksa-foods',
    contractId: 'ma-2569-008',
    siteId: 'site-pruksa-hq',
    title: 'อัปเดต Firmware Firewall สำนักงานใหญ่',
    priority: 3,
    status: 'waiting_customer',
    engineerId: 'eng-wichai',
    pausedReason: 'รออนุมัติ Downtime',
    reportedAgo: 1500,
    ackAfter: 20
  },
  {
    code: 'ND-2019',
    customerId: 'cus-napalai-logis',
    contractId: 'ma-2569-003',
    siteId: 'site-napalai-rangsit',
    title: 'Firewall สาขารังสิตรีบูตเองซ้ำทุก 20 นาที',
    priority: 1,
    status: 'in_progress',
    requiresOnsite: true,
    engineerId: 'eng-thanakorn',
    reportedAgo: 385,
    ackAfter: 5,
    onsiteAfter: 95
  }
]

// หัวข้อของ Ticket ที่ปิดแล้วในช่วง 30 วัน (ใช้สรุปอัตราทำได้ตาม SLA ในวันที่ 3)
const RESOLVED_TITLES = [
  'เครื่องคอมพิวเตอร์ฝ่ายบัญชีเปิดไม่ติด',
  'ขอติดตั้งโปรแกรมสแกนเอกสาร',
  'อินเทอร์เน็ตสาขาช้าผิดปกติ',
  'รีเซ็ตรหัสผ่านอีเมลผู้บริหาร',
  'Access Point ห้องประชุมไม่จ่ายสัญญาณ',
  'ใบรับรอง SSL ของเว็บภายในใกล้หมดอายุ',
  'Server ฐานข้อมูลใช้ CPU สูงต่อเนื่อง',
  'ขอเพิ่มสิทธิ์เข้าโฟลเดอร์แชร์ฝ่ายขาย',
  'เครื่องพิมพ์ใบเสร็จหน้าร้านไม่พิมพ์',
  'สาย LAN ห้องเรียนชั้น 2 ขาด'
]

const minutesBefore = (now: Date, minutes: number) =>
  new Date(now.getTime() - minutes * 60_000).toISOString()

const minutesAfter = (iso: string, minutes: number) =>
  new Date(new Date(iso).getTime() + minutes * 60_000).toISOString()

const toRow = (ticket: SeedTicket, now: Date): NewTicket => {
  const { reportedAgo, ackAfter, onsiteAfter, resolvedAfter, ...rest } = ticket
  const reportedAt = minutesBefore(now, reportedAgo)
  return {
    ...rest,
    reportedAt,
    acknowledgedAt: ackAfter === undefined ? null : minutesAfter(reportedAt, ackAfter),
    onsiteAt: onsiteAfter === undefined ? null : minutesAfter(reportedAt, onsiteAfter),
    resolvedAt: resolvedAfter === undefined ? null : minutesAfter(reportedAt, resolvedAfter)
  }
}

/** Ticket ที่ปิดแล้ว ND-1990 ถึง ND-2026 (ยกเว้นเลขที่ยังเปิดอยู่) กระจายในช่วง 30 วันที่ผ่านมา */
const resolvedTickets = (): SeedTicket[] => {
  const openCodes = new Set(OPEN_TICKETS.map((t) => t.code))
  const result: SeedTicket[] = []
  for (let n = 1990; n <= 2026; n++) {
    const code = `ND-${n}`
    if (openCodes.has(code)) continue
    const i = n - 1990
    const contract = CONTRACTS[i % CONTRACTS.length]!
    const active = contract.id === 'ma-2568-031' ? CONTRACTS[4]! : contract
    const site = SITES.find((s) => s.customerId === active.customerId)!
    const requiresOnsite = i % 3 === 0
    // ทุก 7 รายการมี 1 รายการที่แก้ไขเกินเวลา เพื่อให้รายงาน SLA มีข้อมูลเกิน
    const late = i % 7 === 3
    result.push({
      code,
      customerId: active.customerId,
      contractId: active.id,
      siteId: site.id,
      title: RESOLVED_TITLES[i % RESOLVED_TITLES.length]!,
      priority: (i % 4) + 1,
      status: 'resolved',
      requiresOnsite,
      engineerId: ENGINEERS[i % ENGINEERS.length]!.id,
      reportedAgo: (30 - Math.floor(i * 0.75)) * 1440 + 120,
      ackAfter: late ? 40 : 10,
      onsiteAfter: requiresOnsite ? (late ? 300 : 90) : undefined,
      resolvedAfter: late ? 2000 : 240
    })
  }
  return result
}

export const seedTickets = async (db: Db, list: SeedTicket[], now: Date) => {
  const rows = await db
    .insert(tickets)
    .values(list.map((t) => toRow(t, now)))
    .returning()
  await db.insert(ticketEvents).values(
    rows.map((row) => ({
      ticketId: row.id,
      kind: 'system' as const,
      author: 'ระบบ',
      body: `รับแจ้งเหตุ ${row.code}`,
      createdAt: row.reportedAt
    }))
  )
  return rows
}

/** ข้อมูลสำหรับเครื่องพัฒนา (npm run db:reset) */
export const seedDev = async (db: Db, now = new Date()) => {
  await seedReference(db)
  const rows = await seedTickets(db, [...resolvedTickets(), ...OPEN_TICKETS], now)

  // บทสนทนาของ ND-2042 ตาม Mockup 02-ticket-detail.png
  const nd2042 = rows.find((row) => row.code === 'ND-2042')
  if (nd2042) {
    await db.insert(ticketEvents).values([
      {
        ticketId: nd2042.id,
        kind: 'customer_message',
        author: 'อรทัย พูลผล (หัวหน้าไอที รพ.เวชธารา)',
        body: 'Wi-Fi ชั้น 3 อาคารผู้ป่วยนอกใช้ไม่ได้ทั้งชั้น ไฟที่ Access Point กะพริบสีส้มทุกตัว พยาบาลบันทึกข้อมูลผู้ป่วยผ่านแท็บเล็ตไม่ได้\nตอนนี้ให้ใช้เครื่องคอมพิวเตอร์ที่เคาน์เตอร์แทนไปก่อน ขอช่างเข้ามาดูด่วนค่ะ',
        createdAt: nd2042.reportedAt
      },
      {
        ticketId: nd2042.id,
        kind: 'system',
        author: 'ระบบ',
        body: 'ปิยะนุช ศรีสวัสดิ์ ตอบรับ (ภายใน SLA ตอบรับ 15 นาที) และเริ่มตรวจจากระยะไกล',
        createdAt: nd2042.acknowledgedAt ?? nd2042.reportedAt
      },
      {
        ticketId: nd2042.id,
        kind: 'internal_note',
        author: 'ปิยะนุช ศรีสวัสดิ์',
        body: 'ตรวจจาก Wireless Controller แล้ว AP ชั้น 3 ทั้ง 6 ตัวขาดการเชื่อมต่อพร้อมกัน น่าจะเป็น PoE Switch ในตู้ Rack ชั้น 3 ต้องส่งช่างไปหน้างานพร้อม Switch สำรอง',
        createdAt: minutesAfter(nd2042.reportedAt, 45)
      }
    ])
  }

  return { tickets: rows.length }
}
