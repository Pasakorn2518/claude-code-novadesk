#!/usr/bin/env node
// PostToolUse hook (Edit|Write): จัดรูปแบบไฟล์ที่ Claude เพิ่งแก้ด้วย Prettier ของโปรเจกต์
// - ใช้ Prettier ใน node_modules ของโปรเจกต์เท่านั้น ไม่ดาวน์โหลดผ่าน npx ทุกครั้ง
// - ถ้าโปรเจกต์ไม่มี Prettier หรือเป็นไฟล์ประเภทอื่น ให้ข้ามไปเงียบ ๆ
// - Hook นี้ทำงานหลังแก้ไฟล์แล้ว จึงไม่บล็อกงาน ถ้าจัดรูปแบบไม่ผ่านจะแจ้งให้ Claude ทราบทาง stderr

import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join, extname } from 'node:path'

const EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json', '.css', '.scss', '.md', '.html', '.vue'])

const readStdin = async () => {
  let raw = ''
  for await (const chunk of process.stdin) raw += chunk
  return raw
}

const main = async () => {
  const input = JSON.parse(await readStdin())
  const filePath = input.tool_input?.file_path
  if (!filePath || !EXTENSIONS.has(extname(filePath).toLowerCase())) return

  const root = process.env.CLAUDE_PROJECT_DIR ?? input.cwd ?? process.cwd()
  const prettierBin = join(root, 'node_modules', 'prettier', 'bin', 'prettier.cjs')
  if (!existsSync(prettierBin)) return

  try {
    execFileSync(process.execPath, [prettierBin, '--write', '--log-level', 'warn', filePath], {
      cwd: root,
      stdio: ['ignore', 'ignore', 'pipe'],
      timeout: 20000
    })
  } catch (err) {
    const detail = err.stderr?.toString().trim() || err.message
    process.stderr.write(`Prettier จัดรูปแบบ ${filePath} ไม่สำเร็จ: ${detail}\n`)
  }
}

main().catch(() => {})
