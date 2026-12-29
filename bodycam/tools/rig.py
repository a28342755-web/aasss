"""Rocketbox biped helpers: every avatar shares one rest pose; bone X runs along the bone, +Z rotation flexes a finger."""
import math
import bpy
from mathutils import Matrix, Quaternion, Vector

rad = math.radians
FORWARD, DOWN = Vector((0, -1, 0)), Vector((0, 0, -1))

# Grip in gun space: origin = web of the shooting hand, -Y muzzle, +Z up, +X shooter's left. Metres and degrees.
GRIP = dict(
    R=dict(pitch=20, yaw=-6, roll=-6, off=(-.050, -.016, -.030), pole=(-.6, .1, -1)),
    L=dict(pitch=40, yaw=14, roll=4, off=(-.026, .044, -.054), pole=(.65, .1, -1)),
    fingersR=dict(Finger1=(2, 24, 16), Finger2=(62, 80, 46), Finger3=(66, 80, 48), Finger4=(68, 80, 48), Finger0=(-6, 4, 4)),
    fingersL=dict(Finger1=(50, 64, 36), Finger2=(54, 66, 38), Finger3=(58, 66, 38), Finger4=(60, 66, 40), Finger0=(-4, 2, 2)),
    sideways={'R Finger1': -10, 'R Finger0': -14, 'L Finger0': -6})

def frame(x, z):
    x = x.normalized(); y = z.cross(x).normalized()
    return Matrix((x, y, x.cross(y))).transposed()

def set_world(arm, pb, R):
    Mi = arm.matrix_world.inverted()
    s = Matrix([v.normalized() for v in Mi.to_3x3().transposed()]).transposed()
    pb.matrix = Matrix.Translation(pb.head.copy()) @ (s @ R).to_4x4()
    bpy.context.view_layer.update()

def head(arm, n): return arm.matrix_world @ arm.pose.bones['Bip01 ' + n].head

def arm_ik(arm, s, T, R, pole, share=.55):
    U, F, H = (arm.pose.bones[f'Bip01 {s} {b}'] for b in ('UpperArm', 'Forearm', 'Hand'))
    a = head(arm, f'{s} UpperArm'); f = head(arm, f'{s} Forearm')
    L1, L2 = (f - a).length, (head(arm, f'{s} Hand') - f).length
    d = T - a; D = min(d.length, (L1 + L2) * .998); u = d.normalized()
    c = max(-1, min(1, (L1 * L1 + D * D - L2 * L2) / (2 * L1 * D)))
    p = (pole - u * pole.dot(u)).normalized()
    e = a + u * L1 * c + p * L1 * math.sqrt(1 - c * c); t = a + u * D
    x1, x2 = (e - a).normalized(), (t - e).normalized(); z = x2.cross(x1).normalized()
    set_world(arm, U, frame(x1, z)); Rf = frame(x2, z)
    hz = R.col[2]; hz = (hz - x2 * hz.dot(x2)).normalized()
    # the hand's rest roll against the forearm is 91 degrees; share the rest of the wrist twist with the forearm
    twist = math.atan2(Rf.col[2].cross(hz).dot(x2), Rf.col[2].dot(hz)) - (1 if s == 'R' else -1) * rad(91)
    twist = (twist + math.pi) % (2 * math.pi) - math.pi
    set_world(arm, F, Matrix.Rotation(twist * share, 3, x2) @ Rf); set_world(arm, H, R)

def two_hand_pose(arm, web, pitch=0.0, yaw=0.0, g=GRIP):
    """Hold a pistol whose grip web sits at `web`, muzzle pitched up by `pitch` and turned left by `yaw` degrees."""
    G = Matrix.Rotation(rad(yaw), 3, 'Z') @ Matrix.Rotation(rad(-pitch), 3, 'X')
    for pb in arm.pose.bones: pb.rotation_mode = 'QUATERNION'
    for s in 'RL':
        p, sg = g[s], 1 if s == 'R' else -1
        x = Matrix.Rotation(rad(p['yaw']) * sg, 3, 'Z') @ (Matrix.Rotation(rad(p['pitch']), 3, 'X') @ FORWARD)
        palm = Vector((sg, 0, 0)); palm = (palm - x * palm.dot(x)).normalized()
        R = Matrix.Rotation(rad(p['roll']) * sg, 3, x) @ frame(x, x.cross(palm)); thumb = R.col[2] * sg
        T = R.col[0] * p['off'][0] + Vector((p['off'][1], 0, 0)) + thumb * p['off'][2]
        arm_ik(arm, s, web + G @ T, G @ R, Vector(p['pole']))
        for f, angles in g['fingers' + s].items():
            for i, a in enumerate(angles):
                pb = arm.pose.bones[f'Bip01 {s} {f}{i or ""}']
                side = g['sideways'].get(f'{s} {f}', 0) if i == 0 else 0
                pb.rotation_quaternion = Quaternion((0, 0, 1), rad(a)) @ Quaternion((0, 1, 0), rad(side))
    bpy.context.view_layer.update()
