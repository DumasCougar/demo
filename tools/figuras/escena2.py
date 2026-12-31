"""Uso: escena2.py hoja [nombres]  |  escena2.py final parte/total"""
import sys,os,json,time,re,unicodedata
from render import *
import poses
from mathutils import Matrix
def slug(n): return re.sub(r'[^a-z0-9]+','-',unicodedata.normalize('NFD',n.lower()).encode('ascii','ignore').decode()).strip('-')
VIS=sorted({i for f in G['piel']['F'] for i in f})
def bodies(ex,i):
    p=poses.pose(ex,i)
    if 'tors' in p:      # torsión: la pelvis gira sobre el eje del cuerpo y el pecho se queda
        import motor
        k=p['tors']; a=78*k
        R0=motor.rx(-90); tw=motor.ry(a) ; Rp=R0@tw
        th=Rp@np.array([0,-np.cos(np.radians(105)),np.sin(np.radians(105))]); 
        for s,q in(('L',1),('R',-1)):
            hip=np.array([0,1.3+.35*np.sin(np.radians(a)),0])+Rp@np.array([q*1.1,0,0]); kn=hip+Rp@np.array([0,.26,.966])*TH; an=kn+Rp@np.array([0,-.97,-.26])*SH
            p['l'+s]=dict(f=tuple(an),p=tuple(kn-(hip+an)/2),fd=tuple(Rp@np.array([0,-.35,.94])),fu=tuple(Rp@np.array([0,.94,.35])),toe=0)
        p['P']=(0,1.3+.35*np.sin(np.radians(a)),0); p['RpM']=Rp; p['t']=-90; p['c']=-90; p['tw']=0
    vs,R,Xx=verts(p)
    lo=min(vs['suela'][:,1].min(),vs['piel'][VIS][:,1].min(),vs['pantalon'][:,1].min(),vs['camiseta'][:,1].min())
    if p.get('free'): vs,_=ground(vs,-lo+p.get('air',0)); off=-lo+p.get('air',0)
    elif p.get('air') and not any(k[0]=='barra' for k in ex['props']): vs,_=ground(vs,p['air']); off=p['air']
    else: off=0
    return vs,{s:Xx['wrist.'+s]+[0,off,0] for s in 'LR'},lo
class Props:
    def __init__(s,e): s.e=e; s.o=[]; s.m=dict(oro=mat('oro','#C8975A',.55),mad=mat('mad','#D9B98A',.6),pared=mat('par','#E9E2D3',.9),hier=mat('h','#2B3556',.35,metal=.6),tela=mat('tela','#8A5A34',.8),mat=mat('est','#9FB0C9',.9),goma=mat('g','#C8553D',.5))
    def box(s,c,d,m,bev=.12,rot=None):   # c,d en (x,y,z) del cuerpo
        bpy.ops.mesh.primitive_cube_add(size=1); o=bpy.context.object; o.location=(c[2],c[0],c[1]); o.scale=(d[2],d[0],d[1]); bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
        b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=3; o.data.materials.append(s.m[m]); s.o.append(o); return o
    def cyl(s,a,b,r,m):
        a=Vector((a[2],a[0],a[1]));b=Vector((b[2],b[0],b[1])); bpy.ops.mesh.primitive_cylinder_add(radius=r,depth=(b-a).length,vertices=20); o=bpy.context.object; o.location=(a+b)/2; o.rotation_euler=(b-a).to_track_quat('Z','Y').to_euler(); bpy.ops.object.shade_smooth(); o.data.materials.append(s.m[m]); s.o.append(o); return o
    def clear(s):
        for o in s.o: bpy.data.objects.remove(o,do_unlink=True)
        s.o=[]
    def build(s,ex,W,floorish):
        for k in ex['props']:
            n=k[0]
            if n=='silla':
                z=k[1]; s.box((0,4.2,z),(4.4,.4,4.2),'mad'); 
                for x in(-1.9,1.9):
                    for q in(-1.8,1.8): s.cyl((x,0,z+q),(x,4.1,z+q),.17,'hier')
                if not ex.get('sinresp'):
                    for x in(-1.9,1.9): s.cyl((x,4.2,z-1.9),(x,9.3,z-2.5),.15,'hier')
                    s.box((0,8.2,z-2.4),(4.2,2.0,.3),'mad')
            if n=='banco':
                s.box((0,k[2]-.25,k[1]),(7,.5,3.2),'mad')
                for x in(-3,3): s.box((x,(k[2]-.5)/2,k[1]),(.4,k[2]-.5,2.6),'hier')
            if n=='cajon': s.box((0,k[2]/2,k[1]+.2),(4.4,k[2],3.6),'mad')
            if n=='mesa':
                z=k[1]; s.box((0,k[2]-.25,z),(9,.5,7.6),'mad')
                for x in(-4,4):
                    for q in(-3.3,3.3): s.cyl((x,0,z+q),(x,k[2]-.4,z+q),.22,'hier')
            if n=='pared': s.box((0,8.2,k[1]+.25),(11,16.4,.5),'pared',.05)
            if n=='barra':
                s.cyl((-5.2,k[1],0),(5.2,k[1],0),.17,'hier')
                for x in(-5.2,5.2): s.cyl((x,0,0),(x,k[1]+.3,0),.24,'hier'); s.box((x,.12,0),(.7,.24,5),'hier')
            if n=='mochila':
                c=(W['L']+W['R'])/2+[0,-1.0,.15]; y=c[1]
                s.box((0,y-2.0,c[2]),(2.5,3.0,1.7),'tela',.45); s.box((0,y-2.4,c[2]+.95),(1.8,1.5,.5),'oro',.2)
                for q in 'LR': s.cyl((W[q][0]*.75,y+.15,c[2]),(W[q][0]*.75,y-.7,c[2]),.1,'tela')
                s.cyl((-.75,y+.15,c[2]),(.75,y+.15,c[2]),.13,'tela')
            if n=='bandamanos': s.cyl(W['L']+[0,0,.0],W['R'],.12,'goma')
            if n=='banda':
                s.cyl((0,0,10.5),(0,14,10.5),.2,'hier'); s.box((0,.12,10.5),(3.6,.24,3.6),'hier')
                for q in 'LR': w=W[q]; s.cyl((w[0],w[1],w[2]+.75),(0,12.2,10.3),.09,'goma'); s.cyl((w[0],w[1]-.55,w[2]+.8),(w[0],w[1]+.55,w[2]+.8),.17,'hier')
        if floorish: s.box((0,-.05,floorish[1]),(6.6,.12,floorish[0]),'mat',.05)
def prep(e,name,frames):
    ex=poses.X[name]; allv=[bodies(ex,i) for i in frames]
    return ex,allv
def frame_pts(e,allv,ex):
    P=[]
    for vs,W,_ in allv: P+= [e.co(vs[k]) for k in('camiseta','pantalon','suela','pelo')]+[e.co(vs['piel'][VIS[::9]])]
    P=np.vstack(P)
    if ex.get('crop'): a,b=ex['crop']; P=P[(P[:,2]>a)]
    else: P=np.vstack([P,[[P[:,0].mean(),0,0]]])
    for k in ex['props']:
        if k[0]=='silla': P=np.vstack([P,[[k[1]-2.4,-2,0],[k[1]-2.6,2,9.2]]])
        if k[0]=='barra': P=np.vstack([P,[[0,-4.6,k[1]+.2],[0,4.6,k[1]+.2]]])
        if k[0]=='banda': P=np.vstack([P,[[10.6,0,13]]])
        if k[0]=='mesa': P=np.vstack([P,[[k[1]+3.9,0,0]]])
        if k[0]=='banco': P=np.vstack([P,[[k[1]+1.2,-3,0]]])
    return P
def esterilla(allv,ex):
    top=max(v['camiseta'][:,1].max() for v,_,_ in allv)
    if top>9.5 or ex['props']: return None
    z=np.concatenate([np.r_[v['suela'][:,2],v['pelo'][:,2],v['camiseta'][:,2]] for v,_,_ in allv]+[np.r_[W['L'][2]+1.5,W['R'][2]+1.5] for _,W,_ in allv]); return (z.max()-z.min()+1.4,(z.max()+z.min())/2)
if __name__=='__main__':
    names=list(poses.X)
    if sys.argv[1]=='hoja':
        sel=[n for n in names if len(sys.argv)<3 or any(a.lower() in n.lower() for a in sys.argv[2:])]
        e=Escena(240,180,4); e.sc.cycles.denoising_quality='FAST'; e.sc.cycles.denoising_prefilter='NONE'
        for o in e.ob.values():
            for m in o.modifiers:
                if m.type=='SUBSURF': m.render_levels=0
        pr=Props(e); os.makedirs('hoja',exist_ok=True)
        for n in sel:
            ex=poses.X[n]; N=ex['n']; fr=[0,N//4,N//2] if ex['mode']=='cyc' else [0,(N-1)//2,N-1]
            ex,av=prep(e,n,fr); mat_=esterilla(av,ex); pts=frame_pts(e,av,ex); e.camera(ex['az'],ex['el'],0,0,pts)
            print(n,'min y',[round(float(a[2]),2) for a in av])
            for j,(vs,W,_) in enumerate(av): pr.clear(); pr.build(ex,W,mat_); e.pose(vs); e.shot(f'/home/claude/fig/hoja/{slug(n)}_{j}.png')

    else:
        a,b=[int(x) for x in sys.argv[2].split('/')]
        if len(sys.argv)>3: names=sys.argv[3].split('|')   # solo estas
        e=Escena(400,300,8); e.sc.cycles.denoising_quality='FAST'; e.sc.cycles.denoising_prefilter='NONE'; pr=Props(e); os.makedirs('final',exist_ok=True)
        for n in names[a::b]:
            ex=poses.X[n]; t=time.time(); ex,av=prep(e,n,range(ex['n'])); mat_=esterilla(av,ex); e.camera(ex['az'],ex['el'],0,0,frame_pts(e,av,ex))
            dyn=any(k[0] in('mochila','banda','bandamanos') for k in ex['props']); pr.clear(); pr.build(ex,av[0][1],mat_)
            for j,(vs,W,_) in enumerate(av):
                f=f'/home/claude/fig/final/{slug(n)}_{j:02d}.png'
                if os.path.exists(f): continue
                if dyn and j: pr.clear(); pr.build(ex,W,mat_)
                e.pose(vs); e.shot(f)
            print('HECHO',n,ex['n'],round(time.time()-t),flush=True)
