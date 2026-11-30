import { AnimationMixer, Group, Quaternion, Vector3 } from 'three'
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

function makeJockey(source, colors, materials) {
  const rider = clone(source)
  rider.scale.setScalar(.84)
  recolor(rider, {
    Kit_Teal: colors.silk,
    Helmet_Teal: colors.silk,
    Kit_Black: '#e7e0d0',
    Sneaker_White: '#282321',
    Sock_White: '#342a24',
  }, materials)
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

  return {
    rider,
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
  recolor(horse, { Coat: colors.coat, Hair: colors.mane, Cloth_Blue: colors.silk }, materials)

  const jockey = makeJockey(assets.jockey.scene, colors, materials)
  const saddle = new Group()
  saddle.position.set(0, .28, -.02)
  horse.getObjectByName('Spine').add(saddle)
  saddle.add(jockey.rider)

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
    },
    dispose() {
      mixer.stopAllAction()
      mixer.uncacheRoot(horse)
      materials.forEach(material => material.dispose())
    },
  }
}
