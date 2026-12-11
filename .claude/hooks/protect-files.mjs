#!/usr/bin/env node
// PreToolUse hook (Edit|Write): กันไม่ให้ Claude แก้ไฟล์สำคัญของโปรเจกต์
// - ไฟล์ข้อมูลลับ .env และ .env.* (ยกเว้น .env.example)
// - Lockfile ที่ต้องเปลี่ยนผ่าน package manager เท่านั้น
// - Migration ที่มีอยู่แล้ว (สร้างไฟล์ Migration ใหม่ได้ แต่ห้ามแก้ของเดิม)
// ตั้งค่า onFailure: "block" ไว้ใน settings.json ถ้าสคริปต์นี้พัง การแก้ไขจะถูกบล็อกแทนการปล่อยผ่าน

import { existsSync } from 'node:fs'
import { relative, isAbsolute } from 'node:path'

const MIGRATION_DIRS = ['db/migrations/', 'prisma/migrations/', 'migrations/']
const LOCKFILES = ['package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lockb']

const readStdin = async () => {
  let raw = ''
  for await (const chunk of process.stdin) raw += chunk
  return raw
}

const deny = (reason) => {
  const output = {
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: reason
    }
  }
  process.stdout.write(JSON.stringify(output))
  process.exit(0)
}

const main = async () => {
  const input = JSON.parse(await readStdin())
  const filePath = input.tool_input?.file_path
  if (!filePath) process.exit(0)

  const root = process.env.CLAUDE_PROJECT_DIR ?? input.cwd ?? process.cwd()
  // บน Windows file_path ใช้ \ จึงแปลงเป็น / ก่อนเทียบรูปแบบ
  const rel = relative(root, filePath).replaceAll('\\', '/')
  const name = rel.split('/').pop()

  if (/^\.env(\..+)?$/.test(name) && name !== '.env.example') {
    deny(`ห้ามแก้ไฟล์ข้อมูลลับ ${rel} ให้แจ้งผู้ใช้ว่าต้องเพิ่มค่าอะไร แล้วให้ผู้ใช้แก้เอง`)
  }

  // ไฟล์อยู่นอกโปรเจกต์ ให้ระบบ Permission ปกติเป็นผู้ตัดสิน
  if (rel.startsWith('..') || isAbsolute(rel)) process.exit(0)

  if (LOCKFILES.includes(name)) {
    deny(`ห้ามแก้ ${name} โดยตรง ให้ใช้คำสั่งของ package manager เช่น npm install แทน`)
  }

  const inMigrations = MIGRATION_DIRS.some((dir) => rel.startsWith(dir) || rel.includes(`/${dir}`))
  if (inMigrations && existsSync(filePath)) {
    deny(`ห้ามแก้ Migration ที่มีอยู่แล้ว (${rel}) ให้สร้าง Migration ใหม่แทน`)
  }

  process.exit(0)
}

main().catch((err) => {
  // อ่าน input ไม่ได้ ให้บล็อกไว้ก่อนด้วย Exit Code 2 และบอกเหตุผลทาง stderr
  process.stderr.write(`protect-files hook error: ${err.message}\n`)
  process.exit(2)
})
