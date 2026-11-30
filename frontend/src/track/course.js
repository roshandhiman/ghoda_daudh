import {
  BackSide, BoxGeometry, BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, Fog, FrontSide, Group, InstancedMesh,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, RepeatWrapping,
  ShaderMaterial, SphereGeometry, SRGBColorSpace, Vector3,
} from 'three'

export const COURSE_LENGTH = 236
export const LANE_GAP = 1.92
export const TRACK_EDGE = 8.75

const dummy = new Object3D()

function random(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function surfaceTexture(grass) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const context = canvas.getContext('2d')
  const paint = context.createImageData(256, 256)
  const rng = random(grass ? 24 : 66)
  const base = grass ? [87, 128, 61] : [165, 113, 74]
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const offset = (y * 256 + x) * 4
      const variation = (rng() - .5) * 39 +
        Math.sin(x / 256 * Math.PI * 4 + Math.sin(y / 256 * Math.PI * 6)) * 2 +
        (grass ? 0 : Math.sin(y / 256 * Math.PI * 6) * 3)
      paint.data[offset] = base[0] + variation
      paint.data[offset + 1] = base[1] + variation
      paint.data[offset + 2] = base[2] + variation
      paint.data[offset + 3] = 255
    }
  }
  context.putImageData(paint, 0, 0)
  if (grass) {
    for (let i = 0; i < 1500; i++) {
      const x = rng() * 256
      const y = rng() * 256
      context.strokeStyle = rng() > .55 ? '#8d9f5c80' : '#40532270'
      context.beginPath()
      context.moveTo(x, y)
      context.lineTo(x + rng() * 3 - 1.5, y - rng() * 5)
      context.stroke()
    }
  }
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.anisotropy = 8
  return texture
}

function box(group, width, height, depth, material, x, y, z) {
  const mesh = new Mesh(new BoxGeometry(width, height, depth), material)
  mesh.position.set(x, y, z)
  mesh.receiveShadow = true
  group.add(mesh)
  return mesh
}

function sign(text, { width = 2.1, height = .7, ink = '#fff1c9', background = '#142a21' } = {}) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 192
  const context = canvas.getContext('2d')
  context.fillStyle = background
  context.fillRect(0, 0, 512, 192)
  context.strokeStyle = '#dfbc72'
  context.lineWidth = 5
  context.strokeRect(12, 12, 488, 168)
  context.fillStyle = ink
  context.font = 'bold 78px Georgia'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText(text, 256, 100, 445)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  return new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({ map, side: DoubleSide }))
}

function makeRails(world) {
  const positions = []
  for (const side of [-1, 1]) {
    for (let x = -16; x <= COURSE_LENGTH + 20; x += 3.4) positions.push([x, side * TRACK_EDGE])
  }
  const paint = new MeshStandardMaterial({ color: '#ece2c5', roughness: .82 })
  for (const [width, height, depth, centerY] of [[.12, 1.07, .15, .48], [3.42, .11, .11, .48], [3.42, .15, .14, .89]]) {
    const rails = new InstancedMesh(new BoxGeometry(width, height, depth), paint, positions.length)
    positions.forEach(([x, z], i) => {
      dummy.position.set(x + (width > 1 ? 1.7 : 0), centerY, z)
      dummy.updateMatrix()
      rails.setMatrixAt(i, dummy.matrix)
    })
    rails.receiveShadow = true
    world.add(rails)
  }
}

function makeFinish(world) {
  const cream = new MeshStandardMaterial({ color: '#e1bd75' })
  const green = new MeshStandardMaterial({ color: '#203c2e' })
  const gateHeight = 5.45
  for (const [x, name] of [[0, 'START'], [COURSE_LENGTH, 'FINISH']]) {
    for (const z of [-TRACK_EDGE, TRACK_EDGE]) {
      box(world, .32, gateHeight, .36, green, x, gateHeight / 2, z)
      box(world, .44, .15, .48, cream, x, gateHeight + .07, z)
      box(world, .49, .27, .52, cream, x, .19, z)
    }
    box(world, .34, .34, TRACK_EDGE * 2, green, x, gateHeight - .10, 0)
    for (const direction of [-1, 1]) {
      const board = sign(name, { width: 3.45, height: .82 })
      board.material.side = FrontSide
      board.position.set(x + direction * .19, gateHeight - .15, 0)
      board.rotation.y = direction * Math.PI / 2
      world.add(board)
    }
  }

  const tiles = Math.ceil(TRACK_EDGE * 2 / .55)
  const tileWidth = TRACK_EDGE * 2 / tiles
  const line = new InstancedMesh(new PlaneGeometry(.36, tileWidth), new MeshBasicMaterial(), tiles * 4)
  for (let i = 0; i < line.count; i++) {
    const column = i % 2
    const row = Math.floor(i / 2) % tiles
    dummy.rotation.set(-Math.PI / 2, 0, 0)
    dummy.position.set((i < tiles * 2 ? 0 : COURSE_LENGTH) + (column - .5) * .36, .014, (row + .5) * tileWidth - TRACK_EDGE)
    dummy.updateMatrix()
    line.setMatrixAt(i, dummy.matrix)
    line.setColorAt(i, new Color((column + row) % 2 ? '#f4e5c8' : '#292322'))
  }
  dummy.rotation.set(0, 0, 0)
  world.add(line)
}

function makeMarkers(world) {
  const post = new MeshStandardMaterial({ color: '#314837' })
  for (let marker = 1; marker < 10; marker++) {
    const x = COURSE_LENGTH * marker / 10
    for (const side of [-1, 1]) {
      const z = side * (TRACK_EDGE + .28)
      box(world, .15, 1.55, .16, post, x, .78, z)
      const board = sign(`${marker * 100} m`, { width: 1.38, height: .48 })
      board.material.side = FrontSide
      board.position.set(x, 1.62, z - side * .11)
      board.rotation.y = side > 0 ? Math.PI : 0
      world.add(board)
    }
  }

  const dashGap = 5.7
  const dashes = Math.floor(COURSE_LENGTH / dashGap)
  const markers = new InstancedMesh(new PlaneGeometry(2.75, .047), new MeshBasicMaterial({
    color: '#e8c19b', transparent: true, opacity: .42,
  }), 7 * dashes)
  for (let i = 0; i < markers.count; i++) {
    dummy.rotation.x = -Math.PI / 2
    dummy.position.set(i % dashes * dashGap + 3, .01, (Math.floor(i / dashes) - 3) * LANE_GAP)
    dummy.updateMatrix()
    markers.setMatrixAt(i, dummy.matrix)
  }
  dummy.rotation.x = 0
  world.add(markers)
}

function hillHeight(x, z) {
  const edge = Math.max(Math.abs(z) - 43, Math.abs(x) - COURSE_LENGTH / 2 - 64)
  const ridges = 1.13 + Math.sin(x * .024 + z * .019) * .37 +
    Math.cos(x * .053 - z * .025) * .28 + Math.sin(x * .11 + z * .037) * .12
  return Math.min(1.2, Math.max(0, edge / 82)) * ridges * 18 - .26
}

function makeHills(world) {
  const geometry = new PlaneGeometry(860, 650, 115, 88)
  geometry.rotateX(-Math.PI / 2)
  const positions = geometry.getAttribute('position')
  const colors = []
  const light = new Color('#749e52')
  const dark = new Color('#3a6745')
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i)
    const z = positions.getZ(i)
    const height = hillHeight(x, z)
    positions.setXYZ(i, x + COURSE_LENGTH / 2, height, z)
    const color = dark.clone().lerp(light, Math.max(0, 1 - height / 33))
    colors.push(color.r, color.g, color.b)
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  const mesh = new Mesh(geometry, new MeshStandardMaterial({ vertexColors: true, roughness: 1 }))
  world.add(mesh)
}

function makeVerge(world) {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute([
    -.12, 0, .02, -.04, 0, .02, -.19, .34, -.08,
    -.02, 0, 0, .08, 0, 0, .06, .46, .10,
    .08, 0, -.02, .16, 0, -.02, .25, .27, -.14,
  ], 3))
  geometry.computeVertexNormals()
  const tufts = new InstancedMesh(geometry, new MeshStandardMaterial({
    side: DoubleSide, color: '#698548', roughness: 1,
  }), 2 * Math.floor((COURSE_LENGTH + 38) / .53))
  const rng = random(81)
  for (let i = 0; i < tufts.count; i++) {
    const side = i % 2 === 0 ? 1 : -1
    const x = -19 + Math.floor(i / 2) * .53 + rng() * .66
    const z = side * (TRACK_EDGE + .36 + rng() * 3.1)
    dummy.position.set(x, -.022, z)
    dummy.rotation.set(0, rng() * 6.3, 0)
    dummy.scale.setScalar(.29 + rng() * .72)
    dummy.updateMatrix()
    tufts.setMatrixAt(i, dummy.matrix)
    tufts.setColorAt(i, new Color().setScalar(.7 + rng() * .51))
  }
  dummy.scale.setScalar(1)
  dummy.rotation.set(0, 0, 0)
  world.add(tufts)
}

function makeTreeShadows(world, trees) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 48
  const ctx = canvas.getContext('2d')
  const gradient = ctx.createRadialGradient(24, 24, 3, 24, 24, 24)
  gradient.addColorStop(0, '#2638239e')
  gradient.addColorStop(.64, '#26382355')
  gradient.addColorStop(1, '#26382300')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 48, 48)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  const geometry = new PlaneGeometry(1, 1)
  geometry.rotateX(-Math.PI / 2)
  const shadows = new InstancedMesh(geometry, new MeshBasicMaterial({
    map, transparent: true, depthWrite: false, opacity: .77, polygonOffset: true, polygonOffsetFactor: -1,
  }), trees.length)
  trees.forEach(([x, z, size], i) => {
    dummy.position.set(x + size * .26, -.02, z - size * .21)
    dummy.scale.set(size * 1.2, 1, size * .75)
    dummy.rotation.y = -.45
    dummy.updateMatrix()
    shadows.setMatrixAt(i, dummy.matrix)
  })
  dummy.scale.setScalar(1)
  dummy.rotation.y = 0
  world.add(shadows)
}

function makeForest(world, assets) {
  const rng = random(902)
  const positions = [[], []]
  for (let x = -39; x <= COURSE_LENGTH + 51; x += 6.8) {
    for (const side of [-1, 1]) {
      positions[rng() > .42 ? 0 : 1].push([x + rng() * 3.5, side * (32 + rng() * 7), 4.6 + rng() * 4.2, rng() * 6])
      positions[rng() > .32 ? 1 : 0].push([x + rng() * 5.3, side * (43 + rng() * 12), 6.1 + rng() * 5.2, rng() * 6])
    }
  }
  for (const x of [-33, COURSE_LENGTH + 33]) {
    for (let z = -13; z <= 13; z += 4) positions[1].push([x + rng() * 4, z, 5 + rng() * 3.5, rng() * 6])
  }
  makeTreeShadows(world, positions.flat().filter(([, z]) => Math.abs(z) < 41))

  const treeGroup = new Group()
  world.add(treeGroup)
  for (const [index, model] of [assets.oak, assets.pine].entries()) {
    model.scene.updateMatrixWorld(true)
    const parts = []
    model.scene.traverse(node => { if (node.isMesh) parts.push(node) })
    const height = assets.treeHeights[index]
    const zones = new Map()
    for (const position of positions[index]) {
      const zone = Math.floor(position[0] / 24)
      if (!zones.has(zone)) zones.set(zone, [])
      zones.get(zone).push(position)
    }
    for (const node of parts) {
      // Bake the model frame once. Instance transforms then use course coordinates.
      const geometry = node.geometry.clone().applyMatrix4(node.matrixWorld)
      const material = node.material.clone()
      material.userData.ownsMap = false
      for (const zone of zones.values()) {
        const trees = new InstancedMesh(geometry, material, zone.length)
        zone.forEach(([x, z, size, turn], i) => {
          const ground = Math.max(-.026, hillHeight(x - COURSE_LENGTH / 2, z) - .18)
          dummy.position.set(x, ground, z)
          dummy.rotation.y = turn
          dummy.scale.setScalar(size / height)
          dummy.updateMatrix()
          trees.setMatrixAt(i, dummy.matrix)
          trees.setColorAt(i, new Color().setScalar(.63 + rng() * .17))
        })
        trees.computeBoundingSphere()
        treeGroup.add(trees)
      }
    }
  }
  dummy.rotation.y = 0
  dummy.scale.setScalar(1)
}

export function makeCourse(scene, assets) {
  scene.fog = new Fog('#b5d9c5', 36, 155)
  const sky = new Mesh(new SphereGeometry(460, 36, 20), new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: {
      zenith: { value: new Color('#52a5d0') },
      horizon: { value: new Color('#cde4df') },
      sun: { value: new Vector3(-.37, .39, -.67).normalize() },
    },
    vertexShader: `
      varying vec3 vPosition;
      void main() {
        vPosition = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vPosition;
      uniform vec3 zenith;
      uniform vec3 horizon;
      uniform vec3 sun;
      float cloudNoise(vec2 p) {
        vec2 base = floor(p);
        vec2 cell = smoothstep(0.0, 1.0, fract(p));
        vec4 seed = vec4(dot(base, vec2(49.0, 112.0)));
        vec4 hash = fract(sin(seed + vec4(0.0, 49.0, 112.0, 161.0)) * 43758.54);
        return mix(mix(hash.x, hash.y, cell.x), mix(hash.z, hash.w, cell.x), cell.y);
      }
      void main() {
        vec3 ray = normalize(vPosition);
        float height = pow(clamp(ray.y + 0.08, 0.0, 1.0), .47);
        float light = max(dot(ray, sun), 0.0);
        float glow = pow(light, 20.0) * .25 + pow(light, 900.0) * 1.3;
        vec2 coords = ray.xz * vec2(2.7, 4.5) / max(ray.y + .25, .10);
        float billows = .7 * cloudNoise(coords) + .3 * cloudNoise(coords * 2.05);
        float cloud = smoothstep(.58, .83, billows) * smoothstep(.02, .22, ray.y);
        vec3 sky = mix(horizon, zenith, height) + vec3(glow, glow * .72, glow * .33);
        gl_FragColor = vec4(mix(sky, vec3(0.95, 0.98, 1.0), cloud * .86), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  }))
  sky.position.x = COURSE_LENGTH / 2
  sky.renderOrder = -10
  scene.add(sky)

  const world = new Group()
  scene.add(world)
  makeHills(world)
  const grass = surfaceTexture(true)
  grass.repeat.set(116, 34)
  const lawn = new Mesh(new PlaneGeometry(COURSE_LENGTH + 120, 115), new MeshStandardMaterial({ map: grass, roughness: 1 }))
  lawn.rotation.x = -Math.PI / 2
  lawn.position.set(COURSE_LENGTH / 2, -.026, 0)
  lawn.receiveShadow = true
  world.add(lawn)

  const dirt = surfaceTexture(false)
  dirt.repeat.set(102, 5)
  const track = new Mesh(new PlaneGeometry(COURSE_LENGTH + 37, TRACK_EDGE * 2), new MeshStandardMaterial({ map: dirt, roughness: 1 }))
  track.rotation.x = -Math.PI / 2
  track.position.x = COURSE_LENGTH / 2
  track.receiveShadow = true
  world.add(track)
  makeRails(world)
  makeVerge(world)
  makeMarkers(world)
  makeFinish(world)
  makeForest(world, assets)
}
