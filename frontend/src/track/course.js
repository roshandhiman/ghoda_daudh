import {
  BoxGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, Fog, FrontSide, Group, InstancedMesh,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, RepeatWrapping,
  ShaderMaterial, SphereGeometry, SRGBColorSpace, Vector3,
} from 'three'

export const COURSE_LENGTH = 180
export const LANE_GAP = 1.55
export const TRACK_EDGE = 7.05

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
  const base = grass ? [106, 129, 65] : [165, 116, 77]
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const offset = (y * 256 + x) * 4
      const variation = (rng() - .5) * 39 +
        Math.sin(x / 256 * Math.PI * 4 + Math.sin(y / 256 * Math.PI * 6)) * 2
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
  for (const [x, name] of [[0, 'START'], [COURSE_LENGTH, 'FINISH']]) {
    for (const z of [-TRACK_EDGE, TRACK_EDGE]) {
      box(world, .32, 3.85, .36, green, x, 1.9, z)
      box(world, .44, .15, .48, cream, x, 3.92, z)
      box(world, .49, .27, .52, cream, x, .19, z)
    }
    box(world, .34, .34, TRACK_EDGE * 2, green, x, 3.78, 0)
    for (const direction of [-1, 1]) {
      const board = sign(name, { width: 3.45, height: .82 })
      board.material.side = FrontSide
      board.position.set(x + direction * .19, 3.73, 0)
      board.rotation.y = direction * Math.PI / 2
      world.add(board)
    }
  }

  const line = new InstancedMesh(new PlaneGeometry(.33, .55), new MeshBasicMaterial(), 100)
  for (let i = 0; i < 100; i++) {
    const tile = i % 50
    dummy.rotation.set(-Math.PI / 2, 0, 0)
    dummy.position.set((i < 50 ? 0 : COURSE_LENGTH) + (tile % 2 ? -.165 : .165), .014, Math.floor(tile / 2) * .55 - 6.6)
    dummy.updateMatrix()
    line.setMatrixAt(i, dummy.matrix)
    line.setColorAt(i, new Color((tile + Math.floor(tile / 2)) % 2 ? '#e8dec5' : '#35342b'))
  }
  dummy.rotation.set(0, 0, 0)
  world.add(line)
}

function makeMarkers(world) {
  const post = new MeshStandardMaterial({ color: '#314837' })
  for (let marker = 1; marker < 10; marker++) {
    const x = COURSE_LENGTH * marker / 10
    const z = -TRACK_EDGE - .25
    box(world, .14, 1.58, .16, post, x, .79, z)
    const board = sign(`${marker * 100} m`, { width: 1.34, height: .47 })
    board.position.set(x, 1.6, z + .12)
    world.add(board)
  }

  const markers = new InstancedMesh(new PlaneGeometry(2.6, .035), new MeshBasicMaterial({
    color: '#cba583', transparent: true, opacity: .45,
  }), 7 * 35)
  for (let i = 0; i < markers.count; i++) {
    dummy.rotation.x = -Math.PI / 2
    dummy.position.set(i % 35 * 5.1 + 3, .01, (Math.floor(i / 35) - 3) * LANE_GAP)
    dummy.updateMatrix()
    markers.setMatrixAt(i, dummy.matrix)
  }
  dummy.rotation.x = 0
  world.add(markers)
}

function makeHills(world) {
  const geometry = new PlaneGeometry(650, 380, 92, 56)
  geometry.rotateX(-Math.PI / 2)
  const positions = geometry.getAttribute('position')
  const colors = []
  const light = new Color('#728957')
  const dark = new Color('#445e48')
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i)
    const z = positions.getZ(i) - 155
    const foothills = 1 + Math.sin(x * .027 + z * .018) * .58 + Math.cos(x * .061 - z * .02) * .19
    const height = Math.min(1, Math.max(0, (-z - 30) / 72)) * foothills * 15 - .25
    positions.setXYZ(i, x + 92, height, z)
    const color = dark.clone().lerp(light, Math.max(0, 1 - height / 33))
    colors.push(color.r, color.g, color.b)
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  const mesh = new Mesh(geometry, new MeshStandardMaterial({ vertexColors: true, roughness: 1 }))
  world.add(mesh)
}

function makeForest(world, assets) {
  const rng = random(902)
  const positions = [[], []]
  for (let x = -36; x <= COURSE_LENGTH + 47; x += 5.8) {
    positions[x % 3 > 1 ? 1 : 0].push([x + rng() * 2, -11 - rng() * 6, 4.4 + rng() * 3.8, rng() * 6])
    positions[1].push([x + rng() * 4, -24 - rng() * 9, 6.5 + rng() * 4.6, rng() * 6])
    if (rng() > .24) positions[0].push([x + rng() * 3, 17 + rng() * 8, 4.8 + rng() * 4, rng() * 6])
  }
  for (const x of [-23, COURSE_LENGTH + 24]) {
    for (let z = -9; z <= 15; z += 4) positions[1].push([x, z, 5 + rng() * 3.5, rng() * 6])
  }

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
          dummy.position.set(x, 0, z)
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
  scene.fog = new Fog('#c9d2b2', 26, 117)
  const sky = new Mesh(new SphereGeometry(400, 32, 16), new ShaderMaterial({
    side: DoubleSide,
    depthWrite: false,
    uniforms: {
      zenith: { value: new Color('#5899b6') },
      horizon: { value: new Color('#e0ddbc') },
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
      void main() {
        vec3 ray = normalize(vPosition);
        float height = pow(clamp(ray.y, 0.0, 1.0), .6);
        float glow = pow(max(dot(ray, sun), 0.0), 14.0) * .32;
        gl_FragColor = vec4(mix(horizon, zenith, height) + vec3(glow, glow * .68, glow * .3), 1.0);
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
  grass.repeat.set(98, 30)
  const lawn = new Mesh(new PlaneGeometry(285, 75), new MeshStandardMaterial({ map: grass, roughness: 1 }))
  lawn.rotation.x = -Math.PI / 2
  lawn.position.set(COURSE_LENGTH / 2, -.026, 5)
  lawn.receiveShadow = true
  world.add(lawn)

  const dirt = surfaceTexture(false)
  dirt.repeat.set(84, 6)
  const track = new Mesh(new PlaneGeometry(COURSE_LENGTH + 37, TRACK_EDGE * 2), new MeshStandardMaterial({ map: dirt, roughness: 1 }))
  track.rotation.x = -Math.PI / 2
  track.position.x = COURSE_LENGTH / 2
  track.receiveShadow = true
  world.add(track)
  makeRails(world)
  makeMarkers(world)
  makeFinish(world)
  makeForest(world, assets)
}
