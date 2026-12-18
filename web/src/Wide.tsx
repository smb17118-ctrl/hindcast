import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

type Calendar = { first: number; selected: number; count: number }

// System scrollbars can disappear on touch screens. Expose both edges without
// trapping keyboard focus, moving the page, or changing the selected example.
export function Wide({
  title,
  children,
  calendar,
  className = 'scroll',
}: {
  title: string
  children: ReactNode
  calendar?: Calendar
  className?: string
}) {
  const view = useRef<HTMLDivElement>(null)
  const id = useId()
  const [edges, set] = useState({ left: false, right: false })
  const [visible, show] = useState('')
  const { first, selected, count } = calendar ?? {}
  const width = useRef(0)
  const measureAfterMove = useRef<() => void>(() => {})
  useLayoutEffect(() => {
    const el = view.current!
    const content = el.firstElementChild!
    const canvas = el.querySelector('canvas')
    const ticks = el.querySelectorAll<HTMLElement>('.axis div > span')
    const fixed = () =>
      el.querySelector('.country-list, tr > th:first-child')?.getBoundingClientRect().width ?? 0
    const measure = () => {
      const left = el.scrollLeft > 0.5
      const right = el.scrollWidth - el.clientWidth - el.scrollLeft > 0.5
      set((old) => (old.left === left && old.right === right ? old : { left, right }))
      width.current = el.clientWidth - fixed()
      if (canvas && first !== undefined && count && canvas.clientWidth) {
        const step = canvas.clientWidth / count
        const start = Math.max(0, Math.ceil(el.scrollLeft / step - 0.5))
        const end = Math.min(count - 1, Math.floor((el.scrollLeft + width.current) / step - 0.5))
        show(first + start + '–' + (first + end))
        // A clipped year like "19" is ambiguous. Only draw complete labels.
        const edge = el.getBoundingClientRect().right
        const fits = Array.from(ticks, (tick) => {
          const box = tick.getBoundingClientRect()
          return box.left >= edge - width.current - 0.5 && box.right <= edge + 0.5
        })
        ticks.forEach((tick, i) => {
          tick.style.visibility = fits[i] ? '' : 'hidden'
        })
      }
    }
    const fit = () => {
      if (canvas && selected !== undefined && count) {
        const step = canvas.clientWidth / count
        const space = el.clientWidth - fixed()
        const x = (selected + 0.5) * step
        if (x - step / 2 < el.scrollLeft || x + step / 2 > el.scrollLeft + space) {
          el.scrollLeft = Math.max(0, x - space / 2)
        }
      }
      measure()
    }
    measureAfterMove.current = measure
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(el)
    observer.observe(content)
    el.addEventListener('scroll', measure)
    return () => {
      observer.disconnect()
      el.removeEventListener('scroll', measure)
    }
  }, [first, selected, count])
  const move = (direction: number) => {
    if (direction < 0 ? !edges.left : !edges.right) return
    const el = view.current!
    let step = Math.max(44, Math.floor(width.current * 0.85))
    // Don't step right over a partly visible column on narrow screens.
    const headers = Array.from(el.querySelectorAll('thead th'))
    if (headers.length > 1) {
      const first = headers[0].getBoundingClientRect().right
      const offsets = headers
        .slice(1)
        .map((h) => direction * (h.getBoundingClientRect().left - first))
      const next = Math.min(...offsets.filter((d) => d > 1))
      if (next <= width.current) step = next
    }
    el.scrollLeft += direction * step
    // A rapid second activation can arrive before the native scroll event.
    measureAfterMove.current()
  }
  return (
    <div className="wide">
      {(edges.left || edges.right) && (
        <div className="scroll-tools" role="group" aria-label={title}>
          <button
            type="button"
            aria-controls={id}
            aria-label={calendar ? 'Show earlier years' : 'Show columns to the left'}
            aria-disabled={!edges.left}
            onClick={() => move(-1)}
          >
            ←
          </button>
          <span>{calendar ? visible : 'Scroll for more columns'}</span>
          <button
            type="button"
            aria-controls={id}
            aria-label={calendar ? 'Show later years' : 'Show columns to the right'}
            aria-disabled={!edges.right}
            onClick={() => move(1)}
          >
            →
          </button>
        </div>
      )}
      <div ref={view} id={id} className={className} tabIndex={0} role="region" aria-label={title}>
        {children}
      </div>
    </div>
  )
}
