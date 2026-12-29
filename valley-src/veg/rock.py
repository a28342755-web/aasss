# rocks: six scanned mossy boulders, decimated, set to unit radius and the collision ellipsoid's height (their feet drawn down into the ground, for slopes); one shared photo texture
import sys,pickle;sys.path.insert(0,'.')
from common import *
import bmesh
openblend('rock_moss_set_01');OUT={};k=0
for o in sorted([o for o in bpy.data.objects if o.type=='MESH'],key=lambda o:o.name):
    ob=o.copy();ob.data=o.data.copy();bpy.context.scene.collection.objects.link(ob);ob.parent=None;ob.matrix_world.identity()
    ob.data.calc_loop_triangles();n0=len(ob.data.loop_triangles)
    for tgt,tag in((900,''),(110,'lo')):
        for md in list(ob.modifiers):ob.modifiers.remove(md)
        md=ob.modifiers.new('d','DECIMATE');md.ratio=min(1,tgt/n0);md.use_collapse_triangulate=True
        me=bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()));V,L,U,T,M,mt=arrays(me);nr=np.empty(len(me.loops)*3,np.float32);me.corner_normals.foreach_get('vector',nr);nr=nr.reshape(-1,3)
        P=V[L][T.ravel()];N=nr[T.ravel()];UV=U[T.ravel()]
        key=np.c_[np.round(P*5000),np.round(N*50),np.round(UV*4096)];_,f,inv=np.unique(key,axis=0,return_index=True,return_inverse=True);P=P[f];N=N[f];UV=UV[f];I=inv.reshape(-1)
        if tag=='':lo,hi=P.min(0),P.max(0);c=(lo+hi)/2;s=2/((hi-lo)[0]+(hi-lo)[1])*1.05;zz=(hi-lo)[2]*s
        Q=(P-np.array([c[0],c[1],lo[2]]))*s;Q[:,2]=np.clip(Q[:,2],0,None);t=Q[:,2]/Q[:,2].max();Q[:,2]=.14+t*.79-.62*np.clip(1-t/.16,0,1);ao=np.clip(.42+.75*np.clip(t,0,1)**.6,.4,1);OUT[f'r{k}{tag}']=dict(rock=(Q,N,UV,I,ao));print(o.name,'tris',n0,'->',len(I)//3,'verts',len(Q),'height',round(float(zz),2),mt)
    k+=1
pickle.dump(OUT,open('rock.pkl','wb'))
