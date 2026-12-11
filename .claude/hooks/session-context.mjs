#!/usr/bin/env node
// SessionStart hook: ใส่สถานะล่าสุดของโปรเจกต์เป็น Context ตั้งแต่เริ่ม Session
// ทำงานทั้งตอนเริ่มใหม่ (startup), resume, /clear และหลัง compact
// ช่วยให้ทำงานต่อได้แม้ประวัติแชตเดิมจะถูกลบไปแล้ว
// - Git branch, ไฟล์ที่ยังไม่ commit และ commit ล่าสุด
// - ส่วนต้นของ HANDOFF.md (ถ้ามี)

import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const MAX_STATUS_LINES = 20
const MAX_HANDOFF_LINES = 40

const readStdin = async () => {
  let raw = ''
  for await (const chunk of process.stdin) raw += chunk
  return raw
}

const git = (root, args) => {
  try {
    return execFileSync('git', ['-C', root, ...args], {
      encoding: 'utf8',
      timeout: 3000,
      stdio: ['ignore', 'pipe', 'ignore']
    }).trim()
  } catch {
    return ''
  }
}

const firstLines = (text, max) => {
  const lines = text.split(/\r?\n/)
  const head = lines.slice(0, max).join('\n')
  return lines.length > max ? `${head}\n... (ตัดเหลือ ${max} บรรทัดแรก)` : head
}

const main = async () => {
  let input = {}
  try {
    input = JSON.parse(await readStdin())
  } catch {}

  const root = process.env.CLAUDE_PROJECT_DIR ?? input.cwd ?? process.cwd()
  const sections = []

  const branch = git(root, ['branch', '--show-current'])
  if (branch) {
    const status = git(root, ['status', '--short'])
    const log = git(root, ['log', '--oneline', '-5'])
    sections.push(
      `Git branch: ${branch}`,
      `ไฟล์ที่ยังไม่ commit:\n${status ? firstLines(status, MAX_STATUS_LINES) : '(ไม่มี)'}`,
      `Commit ล่าสุด:\n${log || '(ยังไม่มี commit)'}`
    )
  }

  const handoffPath = join(root, 'HANDOFF.md')
  if (existsSync(handoffPath)) {
    sections.push(`ส่วนต้นของ HANDOFF.md (อ่านไฟล์เต็มเมื่อต้องการรายละเอียด):\n${firstLines(readFileSync(handoffPath, 'utf8'), MAX_HANDOFF_LINES)}`)
  }

  if (sections.length === 0) return

  // ข้อความนี้เป็นข้อมูลสถานะโปรเจกต์ ไม่ใช่คำสั่ง
  const output = {
    hookSpecificOutput: {
      hookEventName: 'SessionStart',
      additionalContext: `สถานะโปรเจกต์ ณ เวลาเริ่ม Session (${input.source ?? 'startup'}):\n\n${sections.join('\n\n')}`
    }
  }
  process.stdout.write(JSON.stringify(output))
}

main().catch(() => {})
