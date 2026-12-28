import numpy as np
from cuerpo import load
V0,FACES,B,W=load()
N=len(V0); BN=list(B)
def nz(v): v=np.asarray(v,float); return v/(np.linalg.norm(v)+1e-12)
def rx(a): a=np.radians(a);c,s=np.cos(a),np.sin(a); return np.array([[1,0,0],[0,c,-s],[0,s,c]])
def ry(a): a=np.radians(a);c,s=np.cos(a),np.sin(a); return np.array([[c,0,s],[0,1,0],[-s,0,c]])
def rz(a): a=np.radians(a);c,s=np.cos(a),np.sin(a); return np.array([[c,-s,0],[s,c,0],[0,0,1]])
def q_of(R):
    m=R; t=np.trace(m)
    if t>0: s=2*np.sqrt(t+1); q=[s/4,(m[2,1]-m[1,2])/s,(m[0,2]-m[2,0])/s,(m[1,0]-m[0,1])/s]
    else:
        i=int(np.argmax(np.diag(m)));j=(i+1)%3;k=(i+2)%3
        s=2*np.sqrt(max(1e-12,1+m[i,i]-m[j,j]-m[k,k])); q=[0]*4
        q[0]=(m[k,j]-m[j,k])/s;q[1+i]=s/4;q[1+j]=(m[j,i]+m[i,j])/s;q[1+k]=(m[k,i]+m[i,k])/s
    return nz(q)
def R_of(q):
    w,x,y,z=q; return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
def slerp(A,Bm,k):
    a,b=q_of(A),q_of(Bm); d=a@b
    if d<0:b=-b;d=-d
    if d>.9995: return R_of(nz(a+(b-a)*k))
    o=np.arccos(d); return R_of((np.sin((1-k)*o)*a+np.sin(k*o)*b)/np.sin(o))
def frame(d,p):   # eje d, pista p
    d=nz(d); p=np.asarray(p,float); q=p-d*(p@d)
    if np.linalg.norm(q)<1e-4: q=np.array([.01,.02,1.])-d*(np.array([.01,.02,1.])@d)
    q=nz(q); return np.column_stack([d,q,np.cross(d,q)])
def aim(d0,p0,d1,p1): return frame(d1,p1)@frame(d0,p0).T
def swing(a,b):
    a,b=nz(a),nz(b); v=np.cross(a,b); c=a@b
    if c<-.999: 
        ax=nz(np.cross(a,[1,0,0.1])); return 2*np.outer(ax,ax)-np.eye(3)
    K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]); return np.eye(3)+K+K@K/(1+c)
def vec(sag,abd,side):
    s,a=np.radians(sag),np.radians(abd); return np.array([side*np.sin(a),-np.cos(s)*np.cos(a),np.sin(s)*np.cos(a)])
def ik(S,T,a,b,pole):
    d=T-S; L=np.linalg.norm(d); D=nz(d); L=np.clip(L,abs(a-b)+.05,(a+b)*.9992)
    x=(a*a-b*b+L*L)/(2*L); h=np.sqrt(max(0,a*a-x*x)); p=np.asarray(pole,float); p=p-D*(p@D); p=nz(p)
    return S+D*x+p*h, S+D*L
H={k:B[k][1] for k in B}; PAR={k:B[k][0] for k in B}
SIDE={'R':-1,'L':1}
def _dep(b): return 0 if PAR[b] is None else 1+_dep(PAR[b])
ORD=sorted(BN,key=_dep)
def limb_rest(s):
    r={}
    S,E,Wr=H['upperarm01.'+s],H['lowerarm01.'+s],H['wrist.'+s]
    r['arm']=(S,E,Wr,nz(E-S),nz(Wr-E)); pole=E-(S+(Wr-S)*((E-S)@(Wr-S))/((Wr-S)@(Wr-S))); r['apole']=nz(pole)
    r['hdir']=nz(H['finger3-1.'+s]-Wr); across=H['finger2-1.'+s]-H['finger5-1.'+s]
    r['palm']=nz(np.cross(across,r['hdir']))*(1 if s=='L' else -1)
    Hh,K,A=H['upperleg01.'+s],H['lowerleg01.'+s],H['foot.'+s]; r['leg']=(Hh,K,A,nz(K-Hh),nz(A-K))
    return r
REST={s:limb_rest(s) for s in 'LR'}
UA,FA=[np.linalg.norm(REST['R']['arm'][i+1]-REST['R']['arm'][i]) for i in (0,1)]
TH,SH=[np.linalg.norm(REST['R']['leg'][i+1]-REST['R']['leg'][i]) for i in (0,1)]
SPINE=['spine05','spine04','spine03','spine02','spine01']
PEL=np.array([0,H['upperleg01.R'][1],H['upperleg01.R'][2]])
def solve(p):
    """-> {hueso:(R,cabeza)}"""
    R={};X={}
    Rp=ry(p.get('yaw',0))@rx(p['t'])@rz(p.get('roll',0))
    ch=p.get('c',p['t']); Rc=ry(p.get('yaw',0)+p.get('cyaw',0))@rx(ch)@rz(p.get('croll',p.get('roll',0)))@ry(p.get('tw',0))
    if 'se' in p:   # de lado, mirando a la cámara, cabeza hacia +Z
        f=lambda e:(lambda s,c:np.column_stack([[0,-c,s],[0,s,c],[-1,0,0]]))(np.sin(np.radians(e)),np.cos(np.radians(e)))
        Rp=f(p['se']); Rc=f(p.get('cse',p['se']))
    if 'RpM' in p: Rp=p['RpM']
    P=np.asarray(p['P'],float)
    pos=lambda b,par:X[par]+R[par]@(H[b]-H[par])
    R['root']=Rp; X['root']=P+Rp@(H['root']-PEL)
    prev='root'
    for i,b in enumerate(SPINE): R[b]=slerp(Rp,Rc,[.08,.3,.55,.8,1][i]); X[b]=pos(b,prev); prev=b
    Rh=Rc@ry(p.get('hy',0))@rx(p.get('h',0))@rz(p.get('hr',0))
    for i,b in enumerate(['neck01','neck02','neck03','head']): R[b]=slerp(Rc,Rh,[.25,.5,.75,1][i]); X[b]=pos(b,prev); prev=b
    for s in 'LR':
        sd=SIDE[s]; r=REST[s]
        # brazo
        a=p['a'+s]; S0=X['spine01']+Rc@(H['upperarm01.'+s]-H['spine01'])
        def arm(S):
            if 'h' in a:
                hd=np.asarray(a['h'],float); return (S,)+ik(S,hd,UA,FA,a.get('p',(sd*.4,-.3,-1)))
            u,l=vec(*a['u'],sd),vec(*a['l'],sd); E=S+u*UA; return S,E,E+l*FA
        S,E,Wr=arm(S0)
        # la clavícula acompaña al brazo
        up=nz(Rc.T@(E-S)); el=np.clip(up[1]*.5+.5,0,1); fw=up[2]
        Rcl=Rc@rz(sd*(26*el**1.6+a.get('sh',0)))@ry(-sd*fw*12)
        R['clavicle.'+s]=Rcl; X['clavicle.'+s]=pos('clavicle.'+s,'spine01')
        S1=X['clavicle.'+s]+Rcl@(H['upperarm01.'+s]-H['clavicle.'+s])
        if 'h' in a: S,E,Wr=arm(S1)
        else: E=E+S1-S;Wr=Wr+S1-S;S=S1
        u,l=nz(E-S),nz(Wr-E); bend=u-l
        pole=bend if np.linalg.norm(bend)>.12 else np.asarray(a.get('p',(sd*.3,-.2,-1)),float)
        Ru=aim(r['arm'][3],r['apole'],u,pole); Rf=aim(r['arm'][4],r['apole'],l,pole)
        Rs=swing(Rcl@r['arm'][3],u)@Rcl
        R['shoulder01.'+s]=slerp(Rcl,slerp(Rs,Ru,.4),.35); R['upperarm01.'+s]=slerp(Rs,Ru,.6); R['upperarm02.'+s]=Ru
        if 'hd' in a: Rw=aim(r['hdir'],r['palm'],a['hd'],a['pn'])
        else:
            tw=a.get('tw',0); ax=nz(l); K=np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]]); t=np.radians(tw*sd)
            Rw=(np.eye(3)+np.sin(t)*K+(1-np.cos(t))*K@K)@Rf@swing(r['hdir'],r['arm'][4])
            Rw=Rw if not a.get('wb') else Rw@rx(a['wb'])
        # el antebrazo reparte el giro de la mano
        Rwl=swing(Rw@r['arm'][4],l)@Rw
        R['lowerarm01.'+s]=slerp(Rf,Rwl,.3); R['lowerarm02.'+s]=slerp(Rf,Rwl,.8); R['wrist.'+s]=Rw
        X['shoulder01.'+s]=pos('shoulder01.'+s,'clavicle.'+s); X['upperarm01.'+s]=S; X['upperarm02.'+s]=S+Ru@(H['upperarm02.'+s]-H['upperarm01.'+s])
        X['lowerarm01.'+s]=E; X['lowerarm02.'+s]=E+R['lowerarm01.'+s]@(H['lowerarm02.'+s]-H['lowerarm01.'+s]); X['wrist.'+s]=Wr
        curl=a.get('curl',22); axis_n=nz(np.cross(r['hdir'],r['palm']))
        for f in range(1,6):
            if f>1:
                m='metacarpal%d.%s'%(f-1,s); R[m]=Rw; X[m]=Wr+Rw@(H[m]-H['wrist.'+s])
            par='wrist.'+s if f==1 else m
            Rr=Rw
            for j in (1,2,3):
                b='finger%d-%d.%s'%(f,j,s); c=np.radians(curl*(.35 if f==1 else 1)*(1 if j<3 else .8))
                ax=axis_n; K=np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]]); Rl=np.eye(3)+np.sin(c)*K+(1-np.cos(c))*K@K
                X[b]=X[par]+R[par]@(H[b]-H[par]); Rr=Rr@Rl; R[b]=Rr; par=b
        # pierna
        g=p['l'+s]; R['pelvis.'+s]=Rp; X['pelvis.'+s]=pos('pelvis.'+s,'root'); Hh=X['pelvis.'+s]+Rp@(H['upperleg01.'+s]-H['pelvis.'+s])
        if 'f' in g: K_,A=ik(Hh,np.asarray(g['f'],float),TH,SH,g.get('p',(sd*.12,0,1)))
        else: u,l=vec(*g['u'],sd),vec(*g['l'],sd); K_=Hh+u*TH; A=K_+l*SH
        u,l=nz(K_-Hh),nz(A-K_); bend=u-l
        pole=bend if np.linalg.norm(bend)>.15 else np.asarray(g.get('p',Rp@np.array([0,0,1.])),float)
        Ru=aim(r['leg'][3],(0,0,1),u,pole); Rl=aim(r['leg'][4],(0,0,1),l,pole)
        Rs=swing(Rp@r['leg'][3],u)@Rp
        R['upperleg01.'+s]=slerp(Rs,Ru,.6); R['upperleg02.'+s]=Ru; R['lowerleg01.'+s]=Rl; R['lowerleg02.'+s]=Rl
        X['upperleg01.'+s]=Hh; X['upperleg02.'+s]=Hh+Ru@(H['upperleg02.'+s]-H['upperleg01.'+s]); X['lowerleg01.'+s]=K_; X['lowerleg02.'+s]=K_+Rl@(H['lowerleg02.'+s]-H['lowerleg01.'+s])
        if 'fd' in g: Rft=aim((0,0,1),(0,1,0),g['fd'],g.get('fu',(0,1,0)))   # dirección de la puntera y del empeine
        else: Rft=Rl@rx(g.get('ff',0))
        R['foot.'+s]=Rft; X['foot.'+s]=A
        for b in ORD:
            if b.startswith('toe') and b.endswith(s):
                pb=PAR[b]; X[b]=X[pb]+R[pb]@(H[b]-H[pb]); R[b]=Rft@rx(g.get('toe',0))
    for b in ORD:
        if b not in R:
            pb=PAR[b]; X[b]=X[pb]+R[pb]@(H[b]-H[pb]); R[b]=R[pb]
    return R,X
# pesos
bi={b:i for i,b in enumerate(BN)}
WM=np.zeros((N,len(BN)),np.float32)
for b,l in W.items():
    for i,w in l: WM[i,bi[b]]+=w
WM/=np.maximum(WM.sum(1,keepdims=True),1e-9)
TOP=np.argsort(-WM,1)[:,:6]; TW=np.take_along_axis(WM,TOP,1); TW/=np.maximum(TW.sum(1,keepdims=True),1e-9)
def skin(R,X,V=V0,top=TOP,tw=TW,mixk=.75):
    Q=np.zeros((len(BN),4));T=np.zeros((len(BN),4));M=np.zeros((len(BN),3,4))
    for b,i in bi.items():
        q=q_of(R[b]); t=X[b]-R[b]@H[b]; Q[i]=q; M[i,:,:3]=R[b]; M[i,:,3]=t
        w,x,y,z=q; T[i]=.5*np.array([-t[0]*x-t[1]*y-t[2]*z,t[0]*w+t[1]*z-t[2]*y,-t[0]*z+t[1]*w+t[2]*x,t[0]*y-t[1]*x+t[2]*w])
    q=Q[top]; d=T[top]; sg=np.sign((q*q[:,:1]).sum(-1,keepdims=True)); sg[sg==0]=1; w=tw[...,None]*sg
    q=(q*w).sum(1); d=(d*w).sum(1); n=np.linalg.norm(q,axis=1,keepdims=True); q/=n; d/=n
    qv,qw=q[:,1:],q[:,:1]; dv,dw=d[:,1:],d[:,:1]
    v=V+2*np.cross(qv,np.cross(qv,V)+qw*V)+2*(qw*dv-dw*qv+np.cross(qv,dv))
    ml=(M[top]*tw[...,None,None]).sum(1); vl=np.einsum('nij,nj->ni',ml[:,:,:3],V)+ml[:,:,3]
    return v*mixk+vl*(1-mixk)
