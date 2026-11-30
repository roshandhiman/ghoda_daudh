import {
  AnimationMixer, CylinderGeometry, Group, InstancedMesh, LatheGeometry, Mesh,
  MeshStandardMaterial, Object3D, Quaternion, Vector2, Vector3,
} from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'

const parentRotation = new Quaternion()
const riderRotation = new Quaternion()
const seek = new Vector3()
const restAxis = new Vector3()

function aim(bone, child, frame, x, y, z) {
  bone.parent.getWorldQuaternion(parentRotation).invert()
  frame.getWorldQuaternion(riderRotation)
  seek.set(x, y, z).normalize().applyQuaternion(riderRotation).applyQuaternion(parentRotation)
  restAxis.copy(child.position).normalize()
  bone.quaternion.setFromUnitVectors(restAxis, seek)
}

function recolor(root, colors, materials) {
  root.traverse(mesh => {
    if (!mesh.isMesh) return
    mesh.castShadow = true
    if (!(mesh.material.name in colors)) return
    mesh.material = mesh.material.clone()
    mesh.material.color.set(colors[mesh.material.name])
    materials.push(mesh.material)
  })
}

function tintCoat(horse) {
  horse.traverse(mesh => {
    if (!mesh.isMesh || mesh.material.name !== 'Coat') return
    mesh.material.roughness = .47
    mesh.material.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
        #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
          float tone = dot(vColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          float coatLight = mix(0.16, 1.28, smoothstep(0.003, 0.034, tone));
          float marking = smoothstep(0.12, 0.42, tone);
          vec3 markedFur = vec3(0.81, 0.76, 0.68) * clamp(tone * 1.5, 0.48, 1.0);
          diffuseColor.rgb = mix(diffuseColor.rgb * coatLight, markedFur, marking);
          #ifdef USE_COLOR_ALPHA
            diffuseColor.a *= vColor.a;
          #endif
        #endif
      `)
    }
  })
}

function addBoots(limbs, materials, geometries) {
  const profile = [
    [.037, -.39], [.043, -.375], [.047, -.32], [.061, -.23], [.072, -.12],
    [.074, -.06], [.074, -.043], [.064, -.034],
  ].map(([radius, height]) => new Vector2(radius, height))
  const geometry = new LatheGeometry(profile, 16)
  const leather = new MeshStandardMaterial({ color: '#231a18', roughness: .58 })
  geometries.push(geometry)
  materials.push(leather)
  for (const { shin } of limbs) {
    const boot = new Mesh(geometry, leather)
    boot.position.z = -.018
    boot.castShadow = true
    shin.add(boot)
  }
}

function makeReins(group, jaw, hands, materials, geometries) {
  const segments = 6
  const geometry = new CylinderGeometry(.010, .010, 1, 6)
  const leather = new MeshStandardMaterial({ color: '#231713', roughness: .71 })
  const reins = new InstancedMesh(geometry, leather, segments * hands.length)
  reins.frustumCulled = false
  geometries.push(geometry)
  materials.push(leather)
  group.add(reins)

  const anchor = new Vector3()
  const grip = new Vector3()
  const last = new Vector3()
  const next = new Vector3()
  const direction = new Vector3()
  const unit = new Vector3()
  const up = new Vector3(0, 1, 0)
  const part = new Object3D()

  return () => {
    for (const [index, hand] of hands.entries()) {
      const side = index === 0 ? -1 : 1
      jaw.localToWorld(anchor.set(side * .115, -.16, .24))
      group.worldToLocal(anchor)
      group.worldToLocal(hand.getWorldPosition(grip))
      last.copy(grip)
      for (let step = 1; step <= segments; step++) {
        const t = step / segments
        next.lerpVectors(grip, anchor, t)
        const sag = Math.sin(t * Math.PI)
        next.y -= sag * .064
        next.x += sag * side * .058
        direction.subVectors(next, last)
        part.position.lerpVectors(last, next, .5)
        part.quaternion.setFromUnitVectors(up, unit.copy(direction).normalize())
        part.scale.y = direction.length() + .006
        part.updateMatrix()
        reins.setMatrixAt(index * segments + step - 1, part.matrix)
        last.copy(next)
      }
    }
    reins.instanceMatrix.needsUpdate = true
  }
}

function makeJockey(source, colors, materials, geometries) {
  const rider = clone(source)
  rider.scale.setScalar(.84)
  recolor(rider, {
    Kit_Teal: colors.silk,
    Helmet_Teal: colors.silk,
    Kit_Black: '#e7e0d0',
    Sneaker_White: '#282321',
    Sock_White: '#28201b',
    Helmet_White: '#f7e4c5',
  }, materials)
  rider.traverse(mesh => {
    if (mesh.isMesh && ['Steel', 'Strap_Black'].includes(mesh.material.name)) mesh.visible = false
  })
  const bone = name => rider.getObjectByName(name)
  const hips = bone('Hips')
  const spine = bone('Spine')
  const chest = bone('Chest')
  const neck = bone('Neck')
  const head = bone('Head')
  const limbs = [-1, 1].map(side => {
    const name = side > 0 ? 'L' : 'R'
    return {
      side,
      thigh: bone('UpperLeg_' + name), shin: bone('LowerLeg_' + name), foot: bone('Foot_' + name),
      arm: bone('UpperArm_' + name), forearm: bone('LowerArm_' + name), hand: bone('Hand_' + name),
    }
  })

  addBoots(limbs, materials, geometries)

  return {
    rider,
    hands: limbs.map(limb => limb.hand),
    pose(stride, speed) {
      const rise = Math.sin(stride) * speed
      const reach = Math.cos(stride) * speed
      rider.position.set(0, -.475 + rise * .06, -.03 + reach * .023)
      aim(hips, spine, rider, 0, .6 - speed * .17, .68 + speed * .12 + reach * .045)
      aim(spine, chest, rider, 0, .64 - speed * .17, .76 + reach * .06)
      aim(chest, neck, rider, 0, .71 - speed * .18, .7 + reach * .1)
      aim(neck, head, rider, 0, 1, .2 + reach * .2)
      head.rotation.x = -.38 + rise * .08
      for (const { side, thigh, shin, foot, arm, forearm, hand } of limbs) {
        aim(thigh, shin, rider, side * .48, -.67 - rise * .11, .54 + reach * .08)
        aim(shin, foot, rider, side * .07, -.68, -.72 - rise * .09)
        foot.rotation.x = -.57 + reach * .14
        aim(arm, forearm, rider, side * .13, -.62, -.22 + reach * .09)
        aim(forearm, hand, rider, -side * .12, -.31 + rise * .1, .93)
        hand.rotation.x = -.14
      }
    },
  }
}

export function createRunner(assets, colors, index) {
  const group = new Group()
  group.rotation.y = Math.PI / 2
  const horse = clone(assets.horse.scene)
  group.add(horse)
  const materials = []
  const geometries = []
  recolor(horse, { Coat: colors.coat, Hair: colors.mane, Cloth_Blue: colors.silk }, materials)

  tintCoat(horse)

  const jockey = makeJockey(assets.jockey.scene, colors, materials, geometries)
  const saddle = new Group()
  saddle.position.set(0, .28, -.02)
  horse.getObjectByName('Spine').add(saddle)
  saddle.add(jockey.rider)
  const updateReins = makeReins(group, horse.getObjectByName('Jaw'), jockey.hands, materials, geometries)

  const mixer = new AnimationMixer(horse)
  const idle = mixer.clipAction(assets.horse.animations.find(clip => clip.name === 'Idle'))
  const gallop = mixer.clipAction(assets.horse.animations.find(clip => clip.name === 'Gallop'))
  idle.play()
  idle.time = index * .21 % idle.getClip().duration
  gallop.play().setEffectiveWeight(0)
  gallop.time = index * .137 % gallop.getClip().duration
  gallop.setEffectiveTimeScale(.95 + index * .017)
  let gait = 0

  return {
    group,
    update(dt, running) {
      gait += ((running ? 1 : 0) - gait) * (1 - Math.exp(-dt * 8))
      idle.setEffectiveWeight(1 - gait)
      gallop.setEffectiveWeight(gait)
      mixer.update(dt)
      jockey.pose(gallop.time / gallop.getClip().duration * Math.PI * 2, gait)
      updateReins()
    },
    dispose() {
      mixer.stopAllAction()
      mixer.uncacheRoot(horse)
      materials.forEach(material => material.dispose())
      geometries.forEach(geometry => geometry.dispose())
    },
  }
}
