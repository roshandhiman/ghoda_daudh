import { useEffect, useRef, useState } from 'react'
import {
  ACESFilmicToneMapping, AmbientLight, Box3, BufferAttribute, BufferGeometry, CanvasTexture,
  DirectionalLight, HemisphereLight, PCFShadowMap, PerspectiveCamera, Points, PointsMaterial,
  Scene, Vector3, WebGLRenderer,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { COURSE_LENGTH, LANE_GAP, makeCourse } from './course'
import { createRunner } from './rider'

export const SILKS = [
  { silk: '#ef5e48', coat: '#fff0e8', mane: '#eee4dc' },
  { silk: '#62c3cc', coat: '#b6abb0', mane: '#abaeb5' },
  { silk: '#ebbd55', coat: '#ffd6ac', mane: '#efc498' },
  { silk: '#bd9bec', coat: '#dbc2b8', mane: '#e6e1da' },
  { silk: '#86c480', coat: '#d1bc9c', mane: '#ddc4a5' },
  { silk: '#e68aa5', coat: '#eab099', mane: '#d3c0c4' },
  { silk: '#fa9248', coat: '#ffe3b8', mane: '#f6dcc8' },
  { silk: '#98aefe', coat: '#bdc0c8', mane: '#cad0d8' },
]

const parade = [
  { id: 'parade-1', position: 4.4, lane: 1 },
  { id: 'parade-2', position: 2.7, lane: 2 },
  { id: 'parade-3', position: 3.4, lane: 3 },
]

let loadingAssets
function loadAssets() {
  if (!loadingAssets) {
    const loader = new GLTFLoader()
    loadingAssets = Promise.all(['thoroughbred', 'jockey', 'oak', 'pine'].map(name =>
      loader.loadAsync(import.meta.env.BASE_URL + 'models/' + name + '.glb'),
    )).then(([horse, jockey, oak, pine]) => ({
      horse, jockey, oak, pine,
      treeHeights: [oak, pine].map(model => new Box3().setFromObject(model.scene).getSize(new Vector3()).y),
    })).catch(error => {
      loadingAssets = null
      throw error
    })
  }
  return loadingAssets
}

function makeDust(scene) {
  const slots = new Float32Array(120 * 3)
  const geometry = new BufferGeometry()
  const coordinates = new BufferAttribute(slots, 3)
  geometry.setAttribute('position', coordinates)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 32
  const context = canvas.getContext('2d')
  const gradient = context.createRadialGradient(16, 16, 1, 16, 16, 16)
  gradient.addColorStop(0, 'rgba(255,255,255,.6)')
  gradient.addColorStop(1, 'rgba(255,255,255,0)')
  context.fillStyle = gradient
  context.fillRect(0, 0, 32, 32)
  const points = new Points(geometry, new PointsMaterial({
    color: '#e1ab7a', size: .68, transparent: true, depthWrite: false, map: new CanvasTexture(canvas),
  }))
  points.frustumCulled = false
  scene.add(points)
  const grains = []
  let spawnIn = 0
  return (dt, active) => {
    spawnIn -= dt
    if (spawnIn <= 0 && active.length && grains.length + active.length <= coordinates.count) {
      for (const { group } of active) {
        grains.push({ x: group.position.x - .9, z: group.position.z + (Math.random() - .5) * .5, age: 0 })
      }
      spawnIn = .055
    }
    for (const grain of grains) grain.age += dt
    while (grains[0]?.age > .65) grains.shift()
    grains.forEach(({ x, z, age }, i) => coordinates.setXYZ(i, x - age * .9, .12 + age * .36, z))
    geometry.setDrawRange(0, grains.length)
    coordinates.needsUpdate = true
  }
}

function disposeScene(scene) {
  const geometries = new Set()
  const materials = new Set()
  const textures = new Set()
  scene.traverse(node => {
    if (node.geometry) geometries.add(node.geometry)
    if (node.material) materials.add(node.material)
  })
  for (const material of materials) {
    if (material.map && material.userData.ownsMap !== false) textures.add(material.map)
    material.dispose()
  }
  for (const geometry of geometries) geometry.dispose()
  for (const texture of textures) texture.dispose()
}

function runScene(host, current, assets, onFirstFrame) {
  const scene = new Scene()
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  renderer.domElement.setAttribute('aria-hidden', 'true')
  host.appendChild(renderer.domElement)

  const camera = new PerspectiveCamera(43, 1, .095, 530)
  const sun = new DirectionalLight('#ffe8b9', 2.35)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 11, bottom: -11, near: .5, far: 50 })
  sun.shadow.normalBias = .045
  sun.shadow.bias = -.00012
  sun.shadow.intensity = .65
  scene.add(new HemisphereLight('#e1effc', '#775744', 2.2), new AmbientLight('#ffebd2', .23), sun, sun.target)
  makeCourse(scene, assets)
  const updateDust = makeDust(scene)

  const resize = () => {
    const { clientWidth: width, clientHeight: height } = host
    if (!width || !height) return
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
  }
  resize()
  const observer = new ResizeObserver(resize)
  observer.observe(host)

  const runners = new Map()
  const cameraGoal = new Vector3()
  const cameraOffset = new Vector3()
  const cameraLook = new Vector3()
  const lookGoal = new Vector3()
  let last = performance.now()
  let firstFrame = true
  let previousPreview = null
  let frame

  const render = now => {
    const elapsed = Math.max(0, (now - last) / 1000)
    const dt = Math.min(.15, elapsed)
    last = now
    const { horses, racing, aerial } = current.current
    const preview = horses.length === 0
    const entries = preview ? parade : horses
    if (preview !== previousPreview) {
      for (const runner of runners.values()) {
        runner.group.removeFromParent()
        runner.dispose()
      }
      runners.clear()
    }
    let packFront = -12
    const moving = []
    for (const [idx, horse] of entries.entries()) {
      let runner = runners.get(horse.id)
      const x = horse.position / 100 * COURSE_LENGTH
      if (!runner) {
        runner = createRunner(assets, SILKS[idx], idx)
        runner.group.position.set(x, 0, (idx - (entries.length - 1) / 2) * LANE_GAP)
        runners.set(horse.id, runner)
        scene.add(runner.group)
      }
      const target = !preview && !racing && x === 0 ? 0 : Math.max(runner.group.position.x, x)
      runner.group.position.x += (target - runner.group.position.x) * (1 - Math.exp(-elapsed * 13))
      const running = racing && (!horse.finished || target - runner.group.position.x > .45)
      runner.update(dt, running)
      if (running) moving.push(runner)
      packFront = Math.max(packFront, runner.group.position.x)
    }
    updateDust(dt, moving)
    const mobile = camera.aspect < 1.05
    const wideField = entries.length > 5
    if (preview) {
      const drift = Math.sin(now * .00023) * 1.4
      cameraGoal.set(4.7 + drift, 3.15, mobile ? 9.1 : 7.9)
      lookGoal.set(-.8, 1.3, .04)
    } else if (aerial) {
      cameraGoal.set(10, 16, mobile ? 21 : 16)
      lookGoal.set(-2, 0, -1)
    } else {
      cameraGoal.set(5, wideField ? 5.2 : 3.85, mobile ? 14 : wideField ? 13.4 : 10.4)
      lookGoal.set(-1.8, 1, -.2)
    }
    const blend = preview !== previousPreview ? 1 : 1 - Math.exp(-dt * 4.5)
    cameraOffset.lerp(cameraGoal, blend)
    cameraLook.lerp(lookGoal, blend)
    camera.position.set(packFront + cameraOffset.x, cameraOffset.y, cameraOffset.z)
    camera.lookAt(packFront + cameraLook.x, cameraLook.y, cameraLook.z)
    previousPreview = preview

    sun.position.set(packFront - 7, 14, 5.7)
    sun.target.position.set(packFront, 0, 0)
    renderer.render(scene, camera)
    if (firstFrame) {
      firstFrame = false
      onFirstFrame()
    }
    frame = requestAnimationFrame(render)
  }
  frame = requestAnimationFrame(render)

  return () => {
    cancelAnimationFrame(frame)
    observer.disconnect()
    for (const runner of runners.values()) {
      runner.group.removeFromParent()
      runner.dispose()
    }
    disposeScene(scene)
    sun.shadow.dispose()
    renderer.dispose()
    renderer.domElement.remove()
  }
}

export default function RaceScene({ horses, racing, aerial }) {
  const host = useRef(null)
  const current = useRef({ horses, racing, aerial })
  const [status, setStatus] = useState('loading')
  current.current = { horses, racing, aerial }

  useEffect(() => {
    let cancelled = false
    let dispose
    loadAssets().then(assets => {
      if (cancelled) return
      dispose = runScene(host.current, current, assets, () => setStatus('ready'))
    }).catch(error => {
      if (!cancelled) {
        console.error('Could not open the 3D track:', error)
        setStatus('unavailable')
      }
    })
    return () => {
      cancelled = true
      dispose?.()
    }
  }, [])

  return (
    <div className="scene-root" data-scene={status}>
      <div className="scene-canvas" ref={host} />
      {status !== 'ready' && (
        <div className="scene-placeholder" role="status">
          {status === 'loading' ? 'Preparing the 3D course…' : '3D view unavailable. Race standings are still live.'}
        </div>
      )}
    </div>
  )
}
