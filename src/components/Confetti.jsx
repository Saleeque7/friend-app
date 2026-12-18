import { useEffect, useRef } from 'react'

const COLORS = ['#d90429', '#ffffff', '#ffd166', '#ef233c', '#f8f9fa', '#2a9d8f']

export default function Confetti() {
  const ref = useRef(null)

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas.getContext('2d')
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    let w, h
    const resize = () => {
      w = canvas.width = window.innerWidth * dpr
      h = canvas.height = window.innerHeight * dpr
    }
    resize()
    window.addEventListener('resize', resize)

    const parts = []
    const burst = (x, y, n, spread) => {
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * spread
        const v = (8 + Math.random() * 14) * dpr
        parts.push({
          x, y,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v,
          s: (5 + Math.random() * 7) * dpr,
          r: Math.random() * Math.PI,
          vr: (Math.random() - 0.5) * 0.3,
          c: COLORS[(Math.random() * COLORS.length) | 0],
          shape: Math.random() < 0.25 ? 'star' : Math.random() < 0.5 ? 'circle' : 'rect',
          life: 0,
        })
      }
    }
    burst(w / 2, h * 0.55, 160, Math.PI * 1.2)
    const side = setTimeout(() => {
      burst(0, h, 80, Math.PI * 0.5)
      burst(w, h, 80, Math.PI * 0.5)
    }, 350)

    const star = (x, y, r) => {
      ctx.beginPath()
      for (let i = 0; i < 10; i++) {
        const rr = i % 2 ? r * 0.45 : r
        const a = (i * Math.PI) / 5
        ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
      }
      ctx.closePath()
      ctx.fill()
    }

    let raf
    const loop = () => {
      ctx.clearRect(0, 0, w, h)
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i]
        p.life++
        p.vy += 0.32 * dpr
        p.vx *= 0.985
        p.vy *= 0.985
        p.x += p.vx
        p.y += p.vy
        p.r += p.vr
        if (p.y > h + 40 || p.life > 400) {
          parts.splice(i, 1)
          continue
        }
        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(p.r)
        ctx.fillStyle = p.c
        ctx.globalAlpha = Math.min(1, (400 - p.life) / 60)
        if (p.shape === 'rect') ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2)
        else if (p.shape === 'circle') {
          ctx.beginPath()
          ctx.arc(0, 0, p.s / 2.5, 0, Math.PI * 2)
          ctx.fill()
        } else star(0, 0, p.s / 1.6)
        ctx.restore()
      }
      raf = requestAnimationFrame(loop)
    }
    loop()
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(side)
      window.removeEventListener('resize', resize)
    }
  }, [])

  return <canvas ref={ref} className="confetti" aria-hidden />
}
