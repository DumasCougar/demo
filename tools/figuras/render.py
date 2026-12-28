import bpy,sys,numpy as np,math
from mathutils import Vector
from motor import *
import ropa
G=ropa.garments()
S=bpy.context.scene
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
def mat(n,c,r=.6,sss=0,bump=0,scale=60,metal=0):
    m=bpy.data.materials.new(n); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; rgb=[(int(c[i:i+2],16)/255) for i in(1,3,5)]; lin=[x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in rgb]
    b.inputs['Base Color'].default_value=(*lin,1); b.inputs['Roughness'].default_value=r; b.inputs['Metallic'].default_value=metal
    if sss: b.inputs['Subsurface Weight'].default_value=sss; b.inputs['Subsurface Radius'].default_value=(.5,.18,.1); b.inputs['Subsurface Scale'].default_value=.25
    if bump:
        t=m.node_tree; nt=t.nodes.new('ShaderNodeTexNoise'); nt.inputs['Scale'].default_value=scale; bp=t.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=bump; bp.inputs['Distance'].default_value=.05
        tc=t.nodes.new('ShaderNodeTexCoord'); t.links.new(tc.outputs['Object'],nt.inputs['Vector']); t.links.new(nt.outputs['Fac'],bp.inputs['Height']); t.links.new(bp.outputs['Normal'],b.inputs['Normal'])
    return m
COL=dict(piel=('#C98F6C',.5,.12),camiseta=('#1B2C54',.85,0),pantalon=('#B08A57',.85,0),zapa=('#E9E4DA',.55,0),suela=('#C8975A',.6,0),calcetin=('#F1EEE6',.9,0),pelo=('#2B1D14',.8,0),ojo=('#E9E4DE',.25,0),iris=('#2A1A10',.2,0),ceja=('#2B1D14',.9,0))
class Escena:
    def __init__(s,w=400,h=300,samples=20):
        reset(); s.sc=sc=bpy.context.scene; s.ob={}
        sc.render.engine='CYCLES'; sc.cycles.samples=samples; sc.cycles.use_denoising=True; sc.cycles.denoiser='OPENIMAGEDENOISE'; sc.cycles.max_bounces=2; sc.cycles.use_adaptive_sampling=True; sc.cycles.adaptive_threshold=.06; sc.cycles.caustics_reflective=False; sc.cycles.caustics_refractive=False
        sc.render.use_persistent_data=True
        sc.render.resolution_x=w; sc.render.resolution_y=h; sc.render.film_transparent=True; sc.render.image_settings.file_format='PNG'; sc.render.image_settings.color_mode='RGBA'
        sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'; sc.view_settings.exposure=.35
        wd=bpy.data.worlds.new('w'); sc.world=wd; wd.use_nodes=True; wd.node_tree.nodes['Background'].inputs[0].default_value=(.85,.9,1,1); wd.node_tree.nodes['Background'].inputs[1].default_value=.55
        for k,g in G.items():
            me=bpy.data.meshes.new(k); me.from_pydata([tuple(x) for x in s.co(g['V'])],[],g['F']); me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
            o=bpy.data.objects.new(k,me); sc.collection.objects.link(o); c=COL[k]; me.materials.append(mat(k,c[0],c[1],c[2],.25 if k in('camiseta','pantalon') else .5 if k=='pelo' else 0, 14 if k=='pelo' else 90))
            if k in('camiseta','pantalon','zapa','calcetin'):
                m=o.modifiers.new('s','SOLIDIFY'); m.thickness=.06; m.offset=-1
            m=o.modifiers.new('u','SUBSURF'); m.levels=1; m.render_levels=1
            s.ob[k]=o
        # suelo que solo recoge sombra
        bpy.ops.mesh.primitive_plane_add(size=200); f=bpy.context.object; f.is_shadow_catcher=True; f.location.z=-.1; s.floor=f
        def area(loc,e,size,col):
            l=bpy.data.lights.new('l','AREA'); l.energy=e; l.size=size; l.color=col; o=bpy.data.objects.new('l',l); sc.collection.objects.link(o); s.lights.append((o,Vector(loc))); return o
        s.lights=[]; area((-7,-13,34),11500,16,(1,.96,.9)); area((22,-18,16),3600,16,(.86,.92,1)); area((-4,26,24),4200,12,(1,.97,.92))
        cd=bpy.data.cameras.new('c'); s.cam=bpy.data.objects.new('c',cd); sc.collection.objects.link(s.cam); sc.camera=s.cam; cd.lens=85; cd.clip_end=1000
        s.props=[]
    @staticmethod
    def co(V): V=np.asarray(V); return np.column_stack([V[:,2],V[:,0],V[:,1]])   # (adelante, izquierda, arriba) -> Blender x,y,z
    def pose(s,verts):
        for k,v in verts.items():
            me=s.ob[k].data; me.vertices.foreach_set('co',s.co(v).astype(np.float32).ravel()); me.update()
    def camera(s,az,el,lo,hi,pts,margin=1.06):
        # az: 0 = de perfil (mira a la derecha), 90 = de frente
        a=math.radians(az); e=math.radians(el); d=Vector((math.sin(a)*math.cos(e),-math.cos(a)*math.cos(e),math.sin(e)))
        q=(-d).to_track_quat('-Z','Y'); q=d.to_track_quat('Z','Y'); s.cam.rotation_euler=q.to_euler(); M=q.to_matrix().transposed(); P=np.array(pts)@np.array(M).T
        w,h=s.sc.render.resolution_x,s.sc.render.resolution_y; fx=36/85/2; fy=fx*h/w; dist=60
        for _ in range(12):   # encaje con perspectiva
            cx,cy=getattr(s,'c0',(None,None)) if False else ((P[:,0].min()+P[:,0].max())/2,(P[:,1].min()+P[:,1].max())/2)
            z=dist-P[:,2]; dist*=max(np.abs((P[:,0]-cx)/z/fx).max(),np.abs((P[:,1]-cy)/z/fy).max())*margin
        c=q.to_matrix()@Vector((cx,cy,dist)); s.cam.location=c
        t=q.to_matrix()@Vector((cx,cy,0))
        for o,l in s.lights:
            o.location=Vector((t.x,t.y,0))+l; o.rotation_euler=(o.location-Vector((t.x,t.y,5))).to_track_quat('Z','Y').to_euler()
    def shot(s,path): s.sc.render.filepath=path; bpy.ops.render.render(write_still=True)
def verts(p):
    R,X=solve(p); return {k:skin(R,X,g['V'],g['top'],g['tw']) for k,g in G.items()},R,X
def ground(vs,dy=None):
    if dy is None: dy=-min(vs['suela'][:,1].min(),vs['piel'][sorted({i for f in G['piel']['F'] for i in f})][:,1].min(),vs['pantalon'][:,1].min(),vs['camiseta'][:,1].min())
    return {k:v+[0,dy,0] for k,v in vs.items()},dy
