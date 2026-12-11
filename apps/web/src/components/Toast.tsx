import { useEffect } from 'react'

const DURATION_MS = 6000

/** Toast มุมขวาล่าง ปิดเองใน 6 วินาที (role="status" ให้ Screen reader อ่านออกเสียง) */
export const Toast = ({ message, onClose }: { message: string | null; onClose: () => void }) => {
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(onClose, DURATION_MS)
    return () => clearTimeout(timer)
  }, [message, onClose])

  return (
    <div role="status" className="pointer-events-none fixed right-8 bottom-6 z-10">
      {message && (
        <p className="rounded-md bg-ink px-4 py-3 font-medium text-surface shadow-lg">{message}</p>
      )}
    </div>
  )
}
