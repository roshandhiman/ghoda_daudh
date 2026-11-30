import { MathUtils } from 'three'

export const CAMERA_VIEWS = [
  { id: 'trackside', label: 'Trackside', yaw: .48, pitch: .22, zoom: 1 },
  { id: 'rear', label: 'Rear', yaw: -Math.PI / 2 + .12, pitch: .20, zoom: 1.07 },
  { id: 'front', label: 'Front', yaw: Math.PI / 2 - .12, pitch: .20, zoom: 1.07 },
  { id: 'top', label: 'Top', yaw: 0, pitch: 1.555, zoom: 1.34 },
  { id: 'left', label: 'Left', yaw: Math.PI - .13, pitch: .23, zoom: 1 },
  { id: 'right', label: 'Right', yaw: .13, pitch: .23, zoom: 1 },
  { id: 'orbit', label: 'Orbit' },
]

const presets = new Map(CAMERA_VIEWS.map(view => [view.id, view]))
const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle))

export function createRaceCamera(camera, host, onOrbit) {
  const goal = { ...presets.get('trackside') }
  let yaw = goal.yaw
  let pitch = goal.pitch
  let radius
  let pointer
  let mode = 'trackside'
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

  function orbit() {
    if (mode !== 'orbit') {
      // Start from the visible angle if a preset transition is still in progress.
      goal.yaw = yaw
      goal.pitch = pitch
      mode = 'orbit'
    }
    onOrbit()
  }

  function turn(horizontal, vertical) {
    orbit()
    goal.yaw = wrap(goal.yaw + horizontal)
    goal.pitch = MathUtils.clamp(goal.pitch + vertical, .11, 1.555)
  }

  function zoom(amount) {
    orbit()
    goal.zoom = MathUtils.clamp(goal.zoom * Math.exp(amount), .38, 2.2)
  }

  function pointerDown(event) {
    if (event.button !== 0 || pointer) return
    host.focus({ preventScroll: true })
    host.setPointerCapture(event.pointerId)
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY }
    host.dataset.dragging = 'true'
  }

  function pointerMove(event) {
    if (event.pointerId !== pointer?.id) return
    const x = event.clientX - pointer.x
    const y = event.clientY - pointer.y
    if (x || y) turn(-x * .007, y * .007)
    pointer.x = event.clientX
    pointer.y = event.clientY
  }

  function pointerEnd(event) {
    if (event.pointerId !== pointer?.id) return
    if (host.hasPointerCapture(event.pointerId)) host.releasePointerCapture(event.pointerId)
    pointer = undefined
    delete host.dataset.dragging
  }

  function wheel(event) {
    if (document.activeElement !== host) return
    event.preventDefault()
    const units = event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? 170 : 1
    zoom(MathUtils.clamp(event.deltaY * units, -250, 250) * .0014)
  }

  function keydown(event) {
    switch (event.key) {
      case 'ArrowLeft': turn(.14, 0); break
      case 'ArrowRight': turn(-.14, 0); break
      case 'ArrowUp': turn(0, .11); break
      case 'ArrowDown': turn(0, -.11); break
      case '+': case '=': zoom(-.15); break
      case '-': zoom(.15); break
      default: return
    }
    event.preventDefault()
  }

  const listeners = {
    pointerdown: pointerDown, pointermove: pointerMove, pointerup: pointerEnd,
    pointercancel: pointerEnd, lostpointercapture: pointerEnd, keydown,
  }
  for (const [name, listener] of Object.entries(listeners)) host.addEventListener(name, listener)
  host.addEventListener('wheel', wheel, { passive: false })

  return {
    update(view, dt, center, entries, spread, preview) {
      if (view !== mode) {
        mode = view
        if (view !== 'orbit') Object.assign(goal, presets.get(view))
      }
      const scale = Math.max(1, Math.min(1.36, 1.23 / camera.aspect))
      const base = (preview ? 9.5 : entries > 5 ? 14.8 : 12.1) + Math.min(spread * .27, 4.5)
      const targetRadius = base * goal.zoom * scale
      const ease = reducedMotion.matches || radius === undefined ? 1 : 1 - Math.exp(-dt * (mode === 'orbit' ? 14 : 6))
      radius = radius === undefined ? targetRadius : MathUtils.lerp(radius, targetRadius, ease)
      yaw = wrap(yaw + wrap(goal.yaw - yaw) * ease)
      pitch = MathUtils.lerp(pitch, goal.pitch, ease)
      // Keep low-angle orbit shots inside the tree-lined clearing.
      const flat = Math.min(Math.cos(pitch) * radius, 25.5)
      const height = preview ? 1.26 : 1.12
      camera.position.set(center + Math.sin(yaw) * flat, height + Math.sin(pitch) * radius, Math.cos(yaw) * flat)
      camera.lookAt(center, height, 0)
    },
    dispose() {
      for (const [name, listener] of Object.entries(listeners)) host.removeEventListener(name, listener)
      host.removeEventListener('wheel', wheel)
    },
  }
}
