import numpy as np
from motor import V0,FACES,H,TOP,TW,WM,BN
def quads(g): return [f for n,f in FACES if n==g]
def normals(V,F):
    n=np.zeros_like(V)
    for f in F:
        a=V[f]; c=np.cross(a[2]-a[0],a[-1]-a[1])
        for i in f:n[i]+=c
    return n/(np.linalg.norm(n,axis=1,keepdims=True)+1e-12)
def adj(F):
    A={}
    for f in F:
        for i in range(len(f)): a,b=f[i],f[(i+1)%len(f)]; A.setdefault(a,set()).add(b);A.setdefault(b,set()).add(a)
    return A
def smooth(V,A,ids,it,k=.5,ws=None):
    V=V.copy()
    for _ in range(it):
        U=V.copy()
        for i in ids: U[i]=V[i]+k*(V[list(A[i])].mean(0)-V[i])*(1 if ws is None else ws[i])
        V=U
    return V
def armt(s):   # posición a lo largo del brazo
    S,E=H['upperarm01.'+s],H['lowerarm01.'+s]; d=E-S; return ((V0-S)@d)/(d@d)
def clip(F,val,V,Wm,lo=None,hi=None):
    """recorta caras por un campo escalar por vértice, interpolando (borde limpio)"""
    V=list(V);Wm=list(Wm);val=list(val)
    for lim,sgn in ((lo,1),(hi,-1)):
        if lim is None: continue
        ed={};out=[]
        ins=lambda i:(val[i]-lim)*sgn>=0
        for f in F:
            g=[]
            for k in range(len(f)):
                a,b=f[k],f[(k+1)%len(f)]
                if ins(a): g.append(a)
                if ins(a)!=ins(b):
                    e=(min(a,b),max(a,b))
                    if e not in ed:
                        t=(lim-val[e[0]])/(val[e[1]]-val[e[0]]); ed[e]=len(V); V.append(V[e[0]]*(1-t)+V[e[1]]*t);Wm.append(Wm[e[0]]*(1-t)+Wm[e[1]]*t);val.append(lim)
                    g.append(ed[e])
            if len(g)>2: out.append(g)
        F=out
    return F,np.array(V),np.array(Wm),np.array(val)
def compact(F,V,Wm):
    ids=sorted({i for f in F for i in f}); m={i:k for k,i in enumerate(ids)}
    Wm=Wm[ids]; top=np.argsort(-Wm,1)[:,:6]; tw=np.take_along_axis(Wm,top,1); tw/=tw.sum(1,keepdims=True)
    return dict(F=[[m[i] for i in f] for f in F],V=V[ids],top=top,tw=tw)
TI=quads('helper-tights'); BO=quads('body')
def garments():
    out={}
    A=adj(TI); n=normals(V0,TI); ids=list(A)
    at=np.maximum(np.where(V0[:,0]<0,armt('R'),-9),np.where(V0[:,0]>0,armt('L'),-9))
    isarm=(WM[:,[i for i,b in enumerate(BN) if any(k in b for k in('upperarm','lowerarm','wrist','finger','metac'))]].sum(1)>.5)
    # camiseta
    y=V0[:,1]
    base=smooth(V0,A,ids,6)
    loose=.16+.08*np.clip((11.8-y)/2.5,0,1)
    loose=np.where(isarm|(at>-.25),.21+.12*np.clip(at/.7,0,1),loose)
    S=base+n*loose[:,None]; S=smooth(S,A,ids,2)
    f=np.where(isarm,at,-1.)
    F,V2,W2,val=clip(TI,f,S,WM,hi=.62)
    F,V2,W2,_=clip(F,V2[:,1],V2,W2,lo=8.95)
    out['camiseta']=compact(F,V2,W2)
    # pantalón corto
    ws=np.clip((9-y)/1.5,0,1)
    base=smooth(V0,A,ids,10); loose=.10+.22*np.clip((9.2-y)/2.6,0,1)
    S=base+n*loose[:,None]; S=smooth(S,A,ids,3)
    keep=[g for g in TI if not any(isarm[i] for i in g)]
    F,V2,W2,_=clip(keep,S[:,1],S,WM,lo=6.0,hi=9.75)
    out['pantalon']=compact(F,V2,W2)
    # zapatillas y calcetines: del propio pie, sin dedos marcados
    A=adj(BO); n=normals(V0,BO)
    foot=[f for f in BO if all(y[i]<1.75 for i in f)]
    AF=adj(foot); ids=[i for i in AF]
    zz=V0[:,2]; w=np.clip((zz-.6)/.6,0.15,1)
    S=smooth(V0,AF,ids,60,.6,w); S=S+normals(S,foot)*np.where(zz>.9,.17,.11)[:,None]
    S[:,1]=np.where(S[:,1]<.2,-.06,S[:,1])
    F,V2,W2,_=clip(foot,S[:,1],S,WM,hi=.92); out['zapa']=compact(F,V2,W2)
    F2,V3,W3,_=clip(F,V2[:,1],V2+normals(V2,F)*.035,W2,hi=.14); out['suela']=compact(F2,V3,W3)
    S=V0+n*.045; F,V2,W2,_=clip([f for f in BO if all(y[i]<2.6 for i in f)],y,S,WM,lo=.5,hi=1.55); out['calcetin']=compact(F,V2,W2)
    # pelo corto
    hz=V0[:,2]; hy=V0[:,1]
    line=np.where(hz>0.9,16.75+np.clip(1.0-np.abs(V0[:,0])/.6,0,1)*.0,0)
    fr=hy-(16.98-1.15*np.clip((1.05-hz)/1.0,0,1)-.35*np.clip((.0-hz)/.8,0,1))      # cae hacia la nuca
    head=[f for f in BO if all(hy[i]>15.0 for i in f)]
    ear=lambda i:abs(V0[i,0])>.80 and hy[i]<16.55
    F,V2,W2,_=clip([f for f in head if not any(ear(i) for i in f)],fr,V0+n*(.02+.05*np.clip(fr/.5,0,1))[:,None],WM,lo=0); out['pelo']=compact(F,V2,W2)
    # cuerpo visible (lo tapado por la ropa se quita)
    def tap(i):
        if y[i]<.70: return True
        if isarm[i] or at[i]>-.3 and y[i]>12: return at[i]<.42 and y[i]<14.75
        return 6.6<y[i]<14.0 and abs(V0[i,0])<3.3
    out['piel']=dict(F=[f for f in BO if not all(tap(i) for i in f)],V=V0,top=TOP,tw=TW)
    for g in('helper-l-eye','helper-r-eye'):
        o=out.setdefault('ojo',dict(F=[],V=V0,top=TOP,tw=TW)); o['F']+=quads(g)
    # iris: casquete delantero del ojo; cejas: franja de piel sobre el ojo
    ir=[]
    for g in('helper-l-eye','helper-r-eye'):
        q=quads(g); ii=sorted({i for f in q for i in f}); c=V0[ii].mean(0); r=np.linalg.norm(V0[ii]-c,axis=1).max()
        val=np.zeros(len(V0)); d=V0-c; val=d[:,2]/r
        F,V2,W2,_=clip(q,val,V0+normals(V0,q)*.006,WM,lo=.86); k=compact(F,V2,W2); ir.append(k)
    a,b=ir; o=len(a['V']); out['iris']=dict(F=a['F']+[[i+o for i in f] for f in b['F']],V=np.vstack([a['V'],b['V']]),top=np.vstack([a['top'],b['top']]),tw=np.vstack([a['tw'],b['tw']]))
    eyes=[V0[sorted({i for f in quads(g) for i in f})].mean(0) for g in('helper-l-eye','helper-r-eye')]
    ey=eyes[0]; dx=np.abs(V0[:,0])-abs(ey[0]); yb=ey[1]+.20-.35*np.clip(dx-.12,0,1)**1.5-.04*np.clip(-dx,0,1); th=.05*np.clip(1-(dx/.34)**2,0,1)
    val=np.where((dx<.34)&(dx>-.21)&(V0[:,2]>.8),th-np.abs(V0[:,1]-yb),-1)
    F,V2,W2,_=clip(BO,val,V0+n*.02,WM,lo=0); 
    if F: out['ceja']=compact(F,V2,W2)
    return out
