# meadow cards: four strips 0.72 x 0.36 m of scanned clumps, seen from the side under a soft sky and a low sun (so the
# blades keep their own light and the roots their shade): green, with seed heads, half dry, in flower
import sys;sys.path.insert(0,'.')
from common import *
from PIL import Image
rng=np.random.default_rng(int(os.environ.get('SEED',4)));W_,H_=1024,512
bpy.ops.wm.read_factory_settings(use_empty=True);s=bpy.context.scene;OB={}
def load(a,pref):
    d=os.path.join(PH,'src',a);f=[z for z in os.listdir(d) if z.endswith('.blend')][0]
    with bpy.data.libraries.load(os.path.abspath(os.path.join(d,f))) as (sr,t):t.objects=[n for n in sr.objects if any(n==p for p in pref)]
    for o in t.objects:OB[o.name]=o
def texs(a):
    d=os.path.join(PH,'src',a,'textures');return {k:os.path.join(d,f) for f in os.listdir(d) for k in('dry_diff','diff','alpha') if k in f and not(k=='diff' and 'dry' in f)}
def mat(n,img,alpha):
    m=bpy.data.materials.new(n);m.use_nodes=True;t=m.node_tree;t.nodes.clear();o=t.nodes.new('ShaderNodeOutputMaterial');i=t.nodes.new('ShaderNodeTexImage');i.image=bpy.data.images.load(img)
    d=t.nodes.new('ShaderNodeBsdfDiffuse');tr=t.nodes.new('ShaderNodeBsdfTranslucent');a=t.nodes.new('ShaderNodeMixShader');a.inputs[0].default_value=.3;t.links.new(i.outputs[0],d.inputs[0]);t.links.new(i.outputs[0],tr.inputs[0]);t.links.new(d.outputs[0],a.inputs[1]);t.links.new(tr.outputs[0],a.inputs[2])
    x=t.nodes.new('ShaderNodeBsdfTransparent');z=t.nodes.new('ShaderNodeMixShader')
    if alpha:ai=t.nodes.new('ShaderNodeTexImage');ai.image=bpy.data.images.load(alpha);ai.image.colorspace_settings.name='Non-Color';t.links.new(ai.outputs[0],z.inputs[0])
    else:t.links.new(i.outputs['Alpha'],z.inputs[0])
    t.links.new(x.outputs[0],z.inputs[1]);t.links.new(a.outputs[0],z.inputs[2]);t.links.new(z.outputs[0],o.inputs[0]);return m
G1=[f'grass_medium_01_{k}_LOD1' for k in('mid_a','mid_b','mid_c','large_a','large_b','large_c','small_a','small_b','small_c')];TL=[f'grass_medium_01_tall_{k}_LOD0' for k in 'abc'];G2=[f'grass_medium_02_{k}' for k in 'abcde']
DN=[f'dandelion_01_{k}_LOD0' for k in 'abcdef'];CE=[f'celandine_01_{k}_LOD1' for k in 'abcdef']
load('grass_medium_01',G1+TL);load('grass_medium_02',G2);load('dandelion_01',DN);load('celandine_01',CE)
print('have',len(OB),sorted(OB))
t1,t2,td,tc=[texs(a) for a in('grass_medium_01','grass_medium_02','dandelion_01','celandine_01')];print({k:os.path.basename(v) for k,v in t2.items()})
MG=mat('g',t1['diff'],t1.get('alpha'));MD=mat('d',t1['dry_diff'],t1.get('alpha'));MG2=mat('g2',t2['diff'],t2.get('alpha'));MD2=mat('d2',t2.get('dry_diff',t2['diff']),t2.get('alpha'));MF=mat('f',td['diff'],td.get('alpha'));MC=mat('c',tc['diff'],tc.get('alpha'))
def put(n,x,y,sc,m,live):
    o=OB[n].copy();o.data=OB[n].data.copy();o.parent=None;o.matrix_world.identity();o.data.materials.clear();o.data.materials.append(m)
    for p in o.data.polygons:p.material_index=0
    s.collection.objects.link(o);o.hide_render=False;o.location=(x,y,-.004);o.rotation_euler=(rng.normal(0,.1),rng.normal(0,.1),rng.uniform(0,6.28));o.scale=(sc,)*3;live.append(o)
s.render.engine='CYCLES';s.cycles.samples=int(os.environ.get('SPP',40));s.cycles.use_denoising=False;s.cycles.transparent_max_bounces=48;s.render.film_transparent=True;s.render.resolution_x=W_;s.render.resolution_y=H_;s.view_settings.view_transform='Standard';s.render.image_settings.color_mode='RGBA';s.render.filter_size=.9
w=bpy.data.worlds.new('w');s.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1);w.node_tree.nodes['Background'].inputs[1].default_value=.6
l=bpy.data.lights.new('s','SUN');l.energy=2.4;l.angle=.25;lo=bpy.data.objects.new('s',l);lo.rotation_euler=(.75,.35,0);s.collection.objects.link(lo)
g=bpy.data.meshes.new('gr');g.from_pydata([(-3,-3,0),(3,-3,0),(3,3,0),(-3,3,0)],[],[(0,1,2,3)]);go=bpy.data.objects.new('gr',g);gm=bpy.data.materials.new('gm');gm.use_nodes=True;gm.node_tree.nodes['Principled BSDF'].inputs[0].default_value=(.03,.03,.015,1);g.materials.append(gm);go.visible_camera=False;s.collection.objects.link(go)
c=bpy.data.cameras.new('c');c.type='ORTHO';c.ortho_scale=.72;co=bpy.data.objects.new('c',c);p=.14;co.rotation_euler=(np.pi/2-p,0,0);co.location=(0,-3*np.cos(p),.18*1.0+3*np.sin(p));s.collection.objects.link(co);s.camera=co
have=lambda L:[n for n in L if n in OB]
A=np.zeros((H_*2,W_*2,4),np.uint8);st=[]
from scipy import ndimage as nd
for t in range(4):
    live=[];dryp=(.12,.3,.75,.15)[t];n=(46,40,44,36)[t]
    for k in range(n):
        x=rng.uniform(-.3,.3);e=1-.45*(abs(x)/.3)**3;q=rng.random();y=rng.uniform(-.13,.13);dry=rng.random()<dryp
        if q<.62:put(rng.choice(have(G1)),x,y,rng.uniform(.95,1.45)*e,MD if dry else MG,live)
        else:put(rng.choice(have(G2)),x,y,rng.uniform(.5,.8)*e,MD2 if dry else MG2,live)
    for k in range((3,13,8,3)[t]):x=rng.uniform(-.28,.28);put(rng.choice(have(TL)),x,rng.uniform(-.1,.1),rng.uniform(.8,1.02),MD if rng.random()<dryp+.25 else MG,live)
    if t==3:
        for k in range(5):put(rng.choice(have(DN)),rng.uniform(-.27,.27),rng.uniform(-.14,.02),rng.uniform(1.0,1.35),MF,live)
        for k in range(4):put(rng.choice(have(CE)),rng.uniform(-.27,.27),rng.uniform(-.14,.05),rng.uniform(.9,1.2),MC,live)
    s.render.filepath=os.path.abspath(f'g{t}.png');bpy.ops.render.render(write_still=True)
    im=np.asarray(Image.open(f'g{t}.png').convert('RGBA')).astype(np.float32);al=im[...,3];i=nd.distance_transform_edt(al<200,return_distances=False,return_indices=True);cc=im[i[0],i[1],:3];m=al>128;st.append(((cc[m]/255)**2.2).mean(0));al[:2]=0;al[:,:2]=0;al[:,-2:]=0
    X=(t&1)*W_;Y=(1-(t>>1))*H_;A[Y:Y+H_,X:X+W_,:3]=cc;A[Y:Y+H_,X:X+W_,3]=al
    for o in live:bpy.data.objects.remove(o)
    print('tile',t,'cover',m.mean().round(2),'top',round(1-np.flatnonzero(m.any(1))[0]/H_,2),'lin',st[-1].round(3))
Image.fromarray(A).save('grass.png')
b=Image.new('RGB',(W_*2,H_*2),(150,165,185));q=Image.fromarray(A);b.paste(q,(0,0),q);b.save('sg.png')
