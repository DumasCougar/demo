import numpy as np
from math import sin,cos,pi,radians as rd
def M(b,**k): d=dict(b); d.update(k); return d
def pf(x,z,out=8,**k): s=np.sign(x) or 1; return dict(f=(x,.72,z),fd=(s*sin(rd(out)),0,cos(rd(out))),fu=(0,1,0),p=(s*.15,0,1),toe=0,**k)      # pie plano
def pt(x,z,y=1.85,p=(0,0,1),lean=.35): return dict(f=(x,y,z),fd=(0,-.94,lean),fu=(0,lean,.94),toe=-52,p=p)      # de puntillas (plancha)
def heel(x,z,y=.8,up=.75): return dict(f=(x,y,z),fd=(0,up,1),fu=(0,1,-up),toe=0,p=(0,1,1))
def inst(x,z,y=.55,p=(0,-1,.2)): return dict(f=(x,y,z),fd=(0,-.12,-1),fu=(0,-1,.12),toe=0,p=p)                 # empeine en el suelo
def leg(u,l,ff=0,ab=2,abl=None): return dict(u=(u,ab),l=(l,ab if abl is None else abl),ff=ff)
def arm(u,l,ab=8,abl=None,**k): return dict(u=(u,ab),l=(l,ab if abl is None else abl),**k)
def hf(x,z,y=.5,p=None,inw=0,**k): s=np.sign(x) or 1; return dict(h=(x,y,z),p=p or (s*.6,.2,-1),hd=(-s*inw,-.04,1),pn=(0,-1,0),curl=5,**k)      # mano plana en el suelo
def hold(x,y,z,p=None,hd=None,pn=None,curl=70):
    s=np.sign(x) or 1; d=dict(h=(x,y,z),p=p or (s*.5,-.4,-1),curl=curl)
    if hd: d.update(hd=hd,pn=pn)
    return d
def two(k,a,b=None): 
    m=lambda d,s:{q:(tuple([v[0]*s]+list(v[1:])) if q in('h','f','p','hd','pn','fd','fu') else v) for q,v in d.items()}
    return {k+'L':m(a,1),k+'R':m(b or a,-1)}
def line(ay,az,e,L=8.72): return dict(P=(0,ay+L*sin(rd(e)),az+L*cos(rd(e))),t=90-e)
ST=dict(P=(0,9.40,0),t=0,h=0,aL=arm(6,16),aR=arm(6,16),lL=pf(1.25,0),lR=pf(-1.25,0))
FW=dict(aL=arm(86,88,3,-3),aR=arm(86,88,3,-3))
SQ=dict(P=(0,5.0,-2.6),t=42,c=34,h=-18,lL=pf(1.7,0,14),lR=pf(-1.7,0,14))
WA=two('l',pf(1.7,0,14))
X={}
def _d(k):
    if callable(k): return k
    k=dict(k); k.setdefault('c',k['t']); k.setdefault('roll',0); k.setdefault('croll',k['roll']); k.setdefault('h',0); k.setdefault('hy',0); k.setdefault('tw',0); k.setdefault('air',0); return k
def E(n,*keys,dur=2.2,az=28,el=8,n_=14,mode='pp',props=(),**k): X[n]=dict(keys=[_d(k) for k in keys],dur=dur,az=az,el=el,n=n_,mode=mode,props=props,**k)
sm=lambda a,b,x:a+(b-a)*x
# ---------------------------------------------------------------- calentamiento
def circ(u):
    a=u*360; f=lambda q:dict(u=(q,14),l=(q,12),p=tuple([.25,cos(rd(q-90))*-1,sin(rd(q-90))]))
    d=M(ST); A=f(a); d['aL']=A; d['aR']=M(A,p=(-A['p'][0],)+A['p'][1:]); return d
E('Círculos de brazos',circ,mode='cyc',dur=2.0,n_=24,az=35)
def cad(u):
    a=u*2*pi; x,z=1.0*cos(a),.9*sin(a); y=9.2
    return M(ST,P=(x,y,z),t=-9*sin(a),c=4*sin(a),roll=-6*cos(a)*-1,croll=3*cos(a)*-1,**{'l'+s:pf(q*2.0,0,12) for s,q in(('L',1),('R',-1))},**{'a'+s:dict(h=(x+q*2.1,y+1.35,z-.15),p=(q,.1,-.7),hd=(-q*.35,-.45,.8),pn=(-q*.8,0,-.6),curl=25) for s,q in(('L',1),('R',-1))})
E('Rotación de cadera',cad,mode='cyc',dur=2.6,n_=22,az=48)
E('Sentadilla suave',M(ST,**WA,**two('a',arm(20,30,8))),M(SQ,P=(0,6.7,-2.0),t=30,c=26,**two('a',arm(70,78,4,-3))),dur=2.8)
def march(u,big=1,amp=1):
    s=sin(2*pi*u); r,l=max(0,s)**.9,max(0,-s)**.9
    L=lambda k:leg(78*k*amp,-14*k*amp,8*k,3)
    a=lambda k:arm(-34*k*big-4,30-28*k*big+ (0 if k>0 else 45*-k),9,4,curl=55)
    return M(ST,P=(0,9.4,0),t=2,ctw=0,tw=8*s,lR=L(r),lL=L(l),aR=a(s),aL=a(-s),free=1)
E('Marcha con brazos',lambda u:march(u,1.1,.85),mode='cyc',dur=1.2,n_=20,az=32)
E('Marcha en el sitio',lambda u:march(u,1,1.12),mode='cyc',dur=1.05,n_=20,az=32)
# ---------------------------------------------------------------- piernas
E('Sentadilla a la silla',M(ST,**WA,**FW),M(SQ,P=(0,5.35,-3.5),t=22,c=22,h=-10,**FW),dur=2.6,props=[('silla',-4.6)])
E('Sentadilla',M(ST,**WA,**FW),M(SQ,**FW),n_=16)
E('Sentadilla con pausa',M(ST,**WA,**FW),M(SQ,**FW),dur=3.6,hold=.4,n_=16)
def lun(s):
    o='L' if s=='R' else 'R'; q=-1 if s=='R' else 1
    d=M(ST,P=(0,5.35,.2),t=3,**two('a',arm(4,20,12)))
    d['l'+s]=M(pf(q*1.0,3.6,3),up=1.2); d['l'+o]=M(pt(-q*1.0,-4.1,1.75,(0,-.3,1),.62),up=.3); return d
E('Zancada alterna',lun('R'),M(ST),lun('L'),dur=3.6,n_=26)
bul=lambda y,z,t:M(ST,P=(0,y,z),t=t,**two('a',arm(8,24,10)),lR=pf(-1.0,1.6,4),lL=M(inst(1.0,-6.2,5.0,(0,-1,.6))))
E('Sentadilla búlgara',bul(9.0,-.2,4),bul(5.9,-1.1,16),dur=2.4,props=[('silla',-6.6)],az=24)
E('Sentadilla con salto',M(SQ,P=(0,5.4,-2.4),**two('a',arm(-42,-20,8))),M(ST,P=(0,9.5,0),**two('a',arm(150,168,10)),**two('l',leg(4,-3,38,8)),air=2.4,free=1),dur=1.4,n_=16)
# ---------------------------------------------------------------- empuje
fl=lambda e,z=0,h=-12,ay=1.85,**k:M(line(ay,z,e),h=h,**two('l',pt(.8,z,ay)),**k)
E('Flexión en la pared',M(ST,P=(0,9.33,1.0),t=7,h=0,**two('a',dict(h=(2.1,13.0,6.1),p=(.7,-.6,-.4),hd=(0,1,0),pn=(0,0,1),curl=4))),M(ST,P=(0,9.1,2.05),t=13.5,h=-10,**two('a',dict(h=(2.1,13.0,6.1),p=(.8,-.7,-.4),hd=(0,1,0),pn=(0,0,1),curl=4))),props=[('pared',6.7)],az=18)
E('Flexión inclinada',fl(31,**two('a',hf(2.1,14.9,5.1))),fl(20,**two('a',hf(2.1,14.9,5.1))),props=[('banco',15.1,4.6)],az=24)
rod=lambda e,H,**k:M(P=(0,.62+4.32*sin(rd(e)),4.32*cos(rd(e))),t=90-e,h=-12,**two('l',inst(.8,-4.3,.75)),**two('a',H)) if False else dict(P=(0,.62+4.32*sin(rd(e)),4.32*cos(rd(e))),t=90-e,h=-12,**two('l',inst(.8,-4.3,.75)),**two('a',H))
E('Flexión de rodillas',rod(33,hf(2.1,8.0)),rod(12.5,hf(2.1,8.0)),az=26)
E('Flexión',fl(17.8,**two('a',hf(2.1,12.6))),fl(4.8,**two('a',hf(2.1,12.6))),az=26,n_=16)
E('Flexión declinada',fl(2.5,ay=5.35,**two('a',hf(2.1,13.1))),fl(-8.8,h=-26,ay=5.35,**two('a',hf(2.1,13.1))),props=[('silla',-.2)],az=26)
E('Flexión diamante',fl(17.8,**two('a',hf(.62,12.5,p=(.8,0,-1),inw=.7))),fl(5.6,**two('a',hf(.62,12.5,p=(.8,0,-1),inw=.7))),az=38)
# ---------------------------------------------------------------- cadera
def bri(e,**k): 
    hz=-4.45; y0=1.2
    return M(dict(P=(0,y0+4.5*sin(rd(e)),hz+4.5*cos(rd(e))),t=-90-e,c=-90-e*.72,h=4+e*.72,**two('a',dict(h=(2.6,.45,.2),p=(1,.1,0),hd=(.15,0,1),pn=(0,-1,0),curl=6)),**two('l',pf(1.2,3.5,4))),**k)
E('Puente de glúteo',bri(0),bri(33),az=24)
E('Puente de glúteo con pausa',bri(0),bri(33),dur=3.6,hold=.45,az=24)
E('Puente a una pierna',bri(0,lR=leg(108,112,15)),bri(33,lR=leg(117,119,15)),az=20)
E('Peso muerto con mochila',M(ST,**two('a',hold(.75,8.7,1.1,(1,0,-.6),(0,-1,.1),(-1,0,0)))),M(ST,P=(0,8.8,-2.0),t=74,c=70,h=-24,**two('a',hold(.75,5.0,2.2,(1,0,-.6),(0,-1,.1),(-1,0,0)))),dur=2.6,props=[('mochila',)],az=24)
E('Peso muerto a una pierna',M(ST,**two('a',arm(3,6,6))),M(ST,P=(-.5,9.0,-.7),t=80,c=78,h=-20,**two('a',arm(3,4,4)),lR=pf(-1.0,0,2),lL=dict(f=(.9,9.2,-9.2),fd=(0,-.95,-.2),fu=(0,.2,-.95),toe=0,p=(0,-1,0))),dur=2.8,az=20)
# ---------------------------------------------------------------- tirón
E('Superman',dict(P=(0,1.5,0),t=90,h=-8,**two('a',arm(91,91,12,8,curl=5)),**two('l',leg(-90,-91,50,5))),dict(P=(0,1.5,0),t=94,c=74,h=-16,**two('a',arm(112,110,12,8,curl=5)),**two('l',leg(-104,-103,50,5))),az=24,el=11)
rem=lambda y,z,p:M(ST,P=(0,8.3,-1.7),t=58,c=54,h=-22,**two('l',pf(1.3,0,6)),**two('a',hold(.85,y,z,p,(0,-1,.12),(-1,0,0))))
E('Remo con mochila',rem(5.7,2.5,(.6,.3,-1)),rem(8.75,.9,(.55,.6,-1)),dur=2,props=[('mochila',)],az=24)
E('Remo con banda',M(ST,P=(0,8.9,-.6),t=2,**two('l',pf(1.5,0,10)),**two('a',hold(.7,12.3,4.4,(.6,-1,0),(0,0,1),(-1,0,0)))),M(ST,P=(0,8.9,-.8),t=-3,**two('l',pf(1.5,0,10)),**two('a',hold(1.75,11.7,1.0,(.5,-.3,-1),(0,0,1),(-1,0,0)))),dur=2,props=[('banda',)],az=30)
inv=lambda e:dict(P=(0,.95+8.7*sin(rd(e)),13.2-8.7*cos(rd(e))),t=-90+e,h=6,**two('l',heel(.8,13.2,.95,2.6)),**two('a',hold(2.2,6.7,-.15,(.9,-.8,.3),(0,1,-.1),(0,.1,1),88)))
E('Remo invertido bajo la mesa',inv(5.5),inv(17),props=[('mesa',3.9,7.4)],az=16,el=4)
BAR=20.6
dom=lambda y,z:dict(P=(0,y,z),t=4,h=-8,**two('l',leg(14,-28,30,3)),**two('a',dict(h=(2.7,BAR-.45,.05),p=(.8,-1,-.1),hd=(0,1,.15),pn=(0,-.1,1),curl=72)),air=1)
E('Dominada negativa',dom(14.2,-1.0),dom(10.5,-.5),dur=4,props=[('barra',BAR)],az=30,el=3,n_=16)
E('Dominada',dom(10.5,-.5),dom(14.2,-1.0),dur=2.6,props=[('barra',BAR)],az=30,el=3,n_=16)
# ---------------------------------------------------------------- core
fa=lambda z:dict(h=(1.35,.45,z),p=(.15,-1,-.35),hd=(-.1,0,1),pn=(0,-1,0),curl=10)
E('Plancha de rodillas',rod(17,fa(10.9)),rod(18,fa(10.9)),dur=3.4,n_=6,az=26)
E('Plancha',fl(7.3,h=-4,**two('a',fa(15.7))),fl(8.2,h=-4,**two('a',fa(15.7))),dur=3.4,n_=6,az=26)
def toc(s):
    d=fl(17.8); d.update(two('a',hf(1.7,12.6))); d.update({k:v for k,v in two('l',pt(1.7,0)).items()})
    if s: q=1 if s=='L' else -1; d['a'+s]=dict(h=(-q*1.5,5.0,12.5),p=(q*.8,-.6,-.5),hd=(-q,.35,0),pn=(-q*.2,.9,-.5),curl=12)
    return d
E('Plancha con toque de hombro',toc('R'),toc(None),toc('L'),dur=2.4,n_=20,az=52)
hol=lambda a,b,c,d:dict(P=(0,1.2,0),t=-93,c=c,h=18,**two('a',arm(a,a,8,6,curl=5)),**two('l',leg(b,b,35,2)))
E('Hollow',hol(-106,101,-72,0),hol(-112,107,-66,0),dur=2.8,n_=8,az=22)
lat=lambda py,se,cse:dict(P=(0,py,8.35),t=0,se=se,cse=cse,h=0,lL=dict(f=(.15,.75,0),fd=(-1,0,0),fu=(0,.15,1),p=(-1,0,0),toe=0),lR=dict(f=(-.35,1.55,.1),fd=(-1,0,0),fu=(0,.15,1),p=(-1,0,0),toe=0),aL=dict(h=(-2.5,.45,12.75),p=(.3,-1,0),hd=(-1,0,0),pn=(0,-1,0),curl=10),aR=arm(178,178,0,0,p=(0,0,-1),curl=6))
E('Plancha lateral con elevación',lat(2.15,8,31),lat(3.6,18,18),dur=2.4,az=8,el=10)
# ---------------------------------------------------------------- cardio
jk=lambda s:M(ST,P=(s*.75,9.1,0),roll=-3*s,croll=0,**two('a',dict(u=(6,150),l=(6,163),p=(0,0,-1),curl=8)),lL=pf(1.0+(2.6 if s>0 else 0),0,14),lR=pf(-1.0-(2.6 if s<0 else 0),0,14))
E('Jumping jack sin salto',jk(-1),M(ST,**two('a',dict(u=(4,14),l=(6,14),p=(0,0,-1),curl=8)),**two('l',pf(1.0,0,8))),jk(1),dur=2.4,n_=24,az=74)
E('Jumping jacks',M(ST,**two('a',dict(u=(4,14),l=(6,14),p=(0,0,-1),curl=8)),**two('l',pf(.8,0,8))),M(ST,P=(0,8.75,0),**two('a',dict(u=(6,152),l=(6,168),p=(0,0,-1),curl=8)),**two('l',pf(3.1,0,16))),dur=1.1,az=74,hop=.9)
def esc(u):
    s=cos(2*pi*u)*.5+.5; s=s*s*(3-2*s); d=fl(16.5,h=-14); d['P']=(0,d['P'][1]+.35,d['P'][2]); d.update(two('a',hf(1.9,12.7)))
    f=lambda x,k:dict(f=(x,1.5+1.5*sin(pi*k)*.9+1.3*k,7.2*k),fd=(0,-.94,.35),fu=(0,.35,.94),toe=-45*(1-k),p=(0,-.25,1))
    d['lR']=f(-.8,s); d['lL']=f(.8,1-s); return d
E('Escaladores',esc,mode='cyc',dur=1.0,n_=16,az=26)
up=two('a',dict(h=(1.7,19.0,.4),p=(1,0,-.4),hd=(0,1,0),pn=(0,0,1),curl=8))
E('Burpee',M(ST,P=(0,9.5,0),**up,**two('l',dict(f=(1.2,.95,0),fd=(0,-.55,1),fu=(0,1,.55),toe=0,p=(0,0,1))),air=2.0),M(ST,P=(0,4.1,-1.6),t=62,c=64,h=-22,**two('a',hf(1.9,3.7,p=(.6,.2,-1))),**two('l',dict(f=(1.4,1.15,0),fd=(0,-.5,1),fu=(0,1,.5),toe=-22,p=(.3,0,1)))),fl(17.8,z=-9.0,**two('a',hf(1.9,3.7))),dur=3.2,n_=28,az=28)
def run(u,a=1):
    f=2*pi*u
    def L(p,q): th=16+36*cos(p)*a; fx=18+88*max(0,-sin(p))**1.3*a+8*max(0,cos(p)); return dict(u=(th,1),l=(th-fx,1),ff=6+26*max(0,-sin(p))-6*max(0,cos(p)))
    def A(p): s=-6-36*cos(p)*a; return dict(u=(s,9),l=(s+88,-8),curl=70)
    return M(ST,P=(0,9.4,0),t=9,c=8,tw=9*cos(f),lR=L(f,0),lL=L(f+pi,0),aR=A(f),aL=A(f+pi),air=.75*abs(cos(f))**2,free=1)
E('Corre',run,mode='cyc',dur=.76,n_=18,az=22)
def walk(u):
    f=2*pi*u
    def L(p): th=7+23*cos(p); fx=6+52*max(0,-sin(p))**1.6; return dict(u=(th,1),l=(th-fx,1),ff=2+16*max(0,-sin(p))*(cos(p)<0)-14*max(0,cos(p))**3)
    def A(p): s=-2-24*cos(p); return dict(u=(s,8),l=(s+16+10*max(0,-cos(p)),4),curl=30)
    return M(ST,t=2,tw=6*cos(f),lR=L(f),lL=L(f+pi),aR=A(f),aL=A(f+pi),free=1)
E('Anda',walk,mode='cyc',dur=1.15,n_=20,az=22)
# ---------------------------------------------------------------- estiramientos
def cua(y): return M(ST,P=(-.0,9.4,0),t=1,lL=pf(.75,0,4),lR=dict(u=(-6,1),l=(-162,1),ff=48),aR=hold(-1.45,y,-2.05,(-.7,.2,-1),(0,-.7,-.5),(.2,.6,-.8),40),aL=arm(84,88,6,0,curl=8))
for n in('Estiramiento de cuádriceps','Cuádriceps'): E(n,cua(9.15),M(cua(9.45),t=-3),dur=3.4,n_=8,az=20)
isq=lambda t,z,y:M(ST,P=(0,y,z),t=t,c=t+4,h=-10,lR=heel(-.9,3.9,.75,.55),lL=pf(.9,-.6,10),aR=dict(h=(-1.0,5.6+(8.6-y)*.6,2.9-(-z-.8)*.9),p=(-1,.4,-.3),curl=25),aL=dict(h=(1.4,6.6,.9),p=(1,.4,-.3),curl=25))
E('Estiramiento de isquios',isq(38,-1.2,8.6),isq(58,-2.0,8.2),dur=3.4,n_=9,az=22)
is2=lambda t,z:M(ST,P=(0,9.2,z),t=t,c=t+3,h=-8,lR=heel(-.9,6.4,4.4,.5),lL=pf(.9,-.6,10),aR=dict(h=(-1.0,6.7,3.4),p=(-1,.3,-.3),curl=20),aL=dict(h=(.1,6.9,3.3),p=(1,.3,-.3),curl=20))
E('Isquiotibiales',is2(36,-1.0),is2(54,-1.5),dur=3.4,n_=9,az=20,props=[('cajon',6.6,3.7)])
pec=lambda y,z,c:M(ST,t=0,c=c,h=c*.8,**two('a',dict(h=(.42,y,z),p=(1,.3,-.4),hd=(-.45,-.8,-.4),pn=(-.7,.1,.6),curl=45)))
for n in('Estiramiento de pecho y hombros','Pecho'): E(n,pec(8.9,-2.1,-3),pec(10.0,-3.6,-13),dur=3.4,n_=9,az=-24)
E('Cuello',M(ST,hr=-34),M(ST,hr=34),dur=5,n_=14,az=74,crop=(11.2,17.6),el=3)
hom=lambda k:M(ST,aR=dict(h=(2.3-.2*k,13.3+.1*k,1.9-.3*k),p=(-1,-.1,.7),curl=12),aL=dict(h=(-.55+.3*k,13.2,2.75-.35*k),p=(1,-.7,.4),hd=(-.75,.5,.2),pn=(0,.1,-1),curl=30),hy=0,tw=0)
E('Hombros',hom(0),hom(1),dur=3.4,n_=8,az=62,crop=(8.6,17.6),el=4)
esp=lambda k:M(ST,P=(0,9.35,-.4*k),t=-4*k,c=6+24*k,h=8+20*k,**two('a',dict(h=(.45,12.9-.6*k,5.0+.7*k),p=(1,.2,0),hd=(-1,.1,.15),pn=(0,0,1),curl=35)))
E('Espalda',esp(0),esp(1),dur=3.4,n_=10,az=18)
gem=lambda z,t:M(ST,P=(0,8.75,z),t=t,c=t*.8,h=0,lR=pf(-.9,2.6,2),lL=pf(.9,-4.2,2),**two('a',dict(h=(1.7,12.6,6.3),p=(.8,-.7,-.4),hd=(0,1,0),pn=(0,0,1),curl=4)))
E('Gemelos',gem(.4,16),gem(1.1,16),dur=3.4,n_=8,az=18,props=[('pared',6.9)])
cd2=lambda y,z,c:M(ST,P=(0,y,z),t=-4,c=c,h=0,lR=pf(-.9,3.6,2),lL=inst(.9,-6.1,.7,(0,-1,.4)),aR=dict(h=(-1.1,5.9+(y-5)*.3,2.9),p=(-1,.2,-.5),curl=20),aL=dict(h=(.0,6.0+(y-5)*.3,2.8),p=(1,.2,-.5),curl=20))
E('Cadera',cd2(5.0,-1.4,2),cd2(4.4,.2,-6),dur=3.6,n_=9,az=20)
glu=lambda k:dict(P=(0,1.1,0),t=-90-6*k,c=-89+4*k,h=10+4*k,lL=dict(u=(142+10*k,4),l=(96+4*k,4),ff=10),lR=dict(f=(.75,4.75+.35*k,2.0-.75*k),p=(-1,.25,.1),fd=(.35,.9,-.2),fu=(.6,-.1,.9),toe=0),aL=dict(h=(1.75,4.1+.3*k,1.0-.6*k),p=(1,-.3,-.3),curl=40),aR=dict(h=(.05,4.1+.3*k,.7-.6*k),p=(-1,-.4,-.3),curl=40))
E('Glúteo',glu(0),glu(1),dur=3.4,n_=9,az=28,el=12)
nin=lambda k:dict(P=(0,3.15-.12*k,-3.3),t=92,c=101+2*k,h=-4,**two('l',inst(1.15,-4.6,.6,(.4,-.1,1))),**two('a',hf(1.8,5.5+.35*k,.5,(1,.5,0))))
E('Postura del niño',nin(0),nin(1),dur=5,n_=7,az=26,el=10)
# ---------------------------------------------------------------- yoga
def sit(k):
    return dict(P=(0,1.55,0),t=-3,c=-1-3*k,h=2-3*k,lR=dict(f=(.9,.75,2.1),p=(-1,.12,.5),fd=(.95,0,.25),fu=(0,.55,.8),toe=0),lL=dict(f=(-.9,.95,3.0),p=(1,.12,.5),fd=(-.95,0,.25),fu=(0,.55,.8),toe=0),**two('a',dict(h=(3.1,2.55+.05*k,2.2),p=(.7,-.2,-1),hd=(.25,-.2,1),pn=(0,1,.1),curl=25)))
E('Respiración sentado',sit(0),sit(1),dur=6,n_=8,az=46,el=10)
gat=lambda t,c,h,y:dict(P=(0,y,0),t=t,c=c,h=h,**two('l',inst(.95,-4.45,.65)),**two('a',hf(1.6,4.7,.5,(.6,.1,-1))))
E('Gato y vaca',gat(68,112,30,4.95),gat(112,70,-30,4.75),dur=4.4,n_=14,az=22,arch=1)
per=lambda k:dict(P=(0,8.5+.2*k,-.3),t=134+1*k,c=139+3*k,h=6,**two('l',M(pf(1.1,-4.6+0*k,2),f=(1.1,1.05-.3*k,-4.3))),**two('a',hf(1.9,6.6,.5,(1,.5,0))))
E('Perro boca abajo',per(0),per(1),dur=4.4,n_=8,az=20)
E('Montaña',M(ST,**two('l',pf(.6,0,2)),**two('a',arm(2,4,14,12,curl=8))),M(ST,c=-3,h=-3,**two('l',pf(.6,0,2)),**two('a',arm(-4,0,18,16,curl=6))),dur=5,n_=8,az=52)
g1=lambda y,k:M(ST,P=(0,y,-.2),t=-2,c=-5-3*k,h=-6,lR=pf(-.9,3.9,2),lL=M(pf(.9,-4.9,2),fd=(.6,0,.8)),**two('a',dict(u=(172,8),l=(178,2),p=(1,0,-.4),curl=5)))
E('Guerrero I (derecha)',g1(6.6,0),g1(6.1,1),dur=4.4,n_=8,az=24)
g2=lambda y,k:dict(P=(-.35-.25*k,y,0),t=0,yaw=0,h=0,hy=-72,lR=dict(f=(-5.0,.72,0),fd=(-1,0,.05),fu=(0,1,0),p=(-1,0,.25),toe=0),lL=dict(f=(4.6,.72,0),fd=(.35,0,1),fu=(0,1,0),p=(.3,0,1),toe=0),**two('a',dict(u=(0,90),l=(0,90),p=(0,-.4,-1),hd=(1,0,0),pn=(0,-1,0),curl=4)))
E('Guerrero II (derecha)',g2(6.6,0),g2(6.0,1),dur=4.4,n_=8,az=74)
arb=lambda k:M(ST,P=(-.35,9.4,0),lR=pf(-.45,0,4),lL=dict(f=(-.2,6.0,.25),p=(1,.0,.35),fd=(-.15,-1,.15),fu=(1,-.1,.1),toe=0),**two('a',dict(h=(.22,12.2+.35*k,2.5),p=(1,-.35,-.2),hd=(-.02,1,.12),pn=(-1,0,0),curl=4)))
E('Árbol (derecha)',arb(0),arb(1),dur=4.6,n_=7,az=66)
cob=lambda c,h,**k:dict(P=(0,1.45,0),t=88-(90-c)*.22,c=c,h=h,**two('l',leg(-90,-91,52,4)),**two('a',hf(1.95,3.75,.5,(.5,.4,-1))))
E('Cobra',cob(80,-20),cob(38,-14),dur=4,n_=12,az=26)
pal=lambda P,t,c,h,H:dict(P=P,t=t,c=c,h=h,lR=dict(f=(.9,.7,2.0),p=(-1,.05,1.1),fd=(1,.05,.2),fu=(0,.3,1),toe=0),lL=M(inst(1.0,-8.3,.6),p=(0,-1,0)),**two('a',H))
E('Paloma (derecha)',pal((0,2.4,0),14,2,-4,hf(1.6,2.9,.5,(1,.2,-.4))),pal((0,2.35,0),58,80,-6,hf(1.5,8.2,.5,(1,.3,-.2))),dur=4.8,n_=14,az=24)
def tor(k):
    return dict(P=(0,1.3,0),t=-90,yaw=0,roll=0,h=2,hy=50*k,se0=0,lL=dict(u=(150-66*k*0,0),l=(80,0)),lR=dict(u=(150,0),l=(80,0)),tors=k,**two('a',dict(u=(-90,86),l=(-90,88),p=(0,-1,0),hd=(1,0,0),pn=(0,1,0),curl=12)))
E('Torsión tumbado',tor(0),tor(1),dur=5,n_=14,az=30,el=26)
E('Relajación final',dict(P=(0,1.2,0),t=-90,c=-90,h=2,**two('a',dict(u=(90,24),l=(90,26),p=(1,-.2,0),hd=(.35,0,1),pn=(0,1,0),curl=25)),**two('l',leg(91,91,38,9))),dict(P=(0,1.2,0),t=-90,c=-87.5,h=1,**two('a',dict(u=(90,24),l=(90,26),p=(1,-.2,0),hd=(.35,0,1),pn=(0,1,0),curl=25)),**two('l',leg(91,91,38,9))),dur=6,n_=6,az=26,el=16)
# ---------------------------------------------------------------- rotación semanal (31/12/2026)
E('Silla en la pared',M(ST,P=(0,5.1,-4.2),t=0,**two('l',pf(1.25,0,6)),**two('a',arm(14,60,8))),M(ST,P=(0,5.0,-4.2),t=0,c=1,**two('l',pf(1.25,0,6)),**two('a',arm(14,60,8))),dur=3.4,n_=6,props=[('pared',-6.0)],az=24)
sumf=two('l',M(pf(3.0,0,38),p=(1,0,.75)))
chest=lambda y,z:two('a',dict(h=(.4,y,z),p=(1,-.7,0),hd=(-.3,.95,.2),pn=(-.9,-.1,0),curl=20))
E('Sentadilla sumo',M(ST,P=(0,8.8,0),t=2,**sumf,**chest(12.4,2.5)),M(ST,P=(0,5.5,-1.0),t=20,c=16,h=-6,**sumf,**chest(8.9,2.7)),n_=16,az=52)
def lunb(s):
    o='L' if s=='R' else 'R'; q=-1 if s=='R' else 1
    d=M(ST,P=(0,5.35,-3.4),t=4,**two('a',arm(4,20,12))); d['l'+o]=pf(-q*1.0,0,3); d['l'+s]=M(pt(q*1.0,-7.7,1.75,(0,-.3,1),.62),up=1.0); return d
E('Zancada atrás',lunb('R'),M(ST),lunb('L'),dur=3.6,n_=26)
def lunl(q): return M(ST,P=(q*2.9,5.9,-1.6),t=36,c=30,h=-14,**two('l',pf(4.2,0,16)),**chest(9.4,3.0)) if q else M(ST,P=(0,8.35,0),t=3,**two('l',pf(4.2,0,16)),**chest(12.0,2.5))
def _ll(q):
    d=lunl(q)
    if q:
        for s in 'LR': d['a'+s]=M(d['a'+s],h=(d['a'+s]['h'][0]+q*2.9,)+d['a'+s]['h'][1:])
    return d
E('Zancada lateral',_ll(-1),_ll(0),_ll(1),dur=3.8,n_=26,az=66)
kup=dict(f=(-.95,5.3,3.7),fd=(0,.1,1),fu=(0,1,-.1),toe=0,p=(0,.4,1))
E('Zancada con rodilla arriba',lunb('R'),M(ST,P=(0,9.4,0),t=0,lL=pf(.8,0,3),lR=kup,aL=arm(30,105,8),aR=arm(-28,20,10)),dur=2.4,n_=18)
E('Zancada con salto',lun('R'),M(ST,P=(0,10.6,.2),t=2,**two('a',arm(30,80,12)),lL=dict(f=(1.0,2.5,0),fd=(0,-.5,1),fu=(0,1,.5),toe=0,p=(0,0,1)),lR=dict(f=(-1.0,2.5,0),fd=(0,-.5,1),fu=(0,1,.5),toe=0,p=(0,0,1))),lun('L'),dur=2.0,n_=24)
E('Flexión con manos abiertas',fl(17.0,**two('a',hf(3.5,12.4,p=(1,.2,-.4)))),fl(4.8,**two('a',hf(3.5,12.4,p=(1,.2,-.4)))),az=36,n_=16)
E('Flexión de rodillas cerrada',rod(33,hf(1.0,8.0,p=(.3,.2,-1))),rod(14,hf(1.0,8.0,p=(.3,.2,-1))),az=32)
pic=lambda P,t,c,h:dict(P=P,t=t,c=c,h=h,**two('l',pt(1.1,-3.6,1.6,(0,0,1),.8)),**two('a',hf(2.1,6.4,.5,(1,.3,-.6))))
E('Flexión en pica',pic((0,9.0,.1),142,146,0),pic((0,7.9,1.5),160,168,-22),az=22)
def toc2(s):
    d=toc(s); a=d['a'+s]; q=1 if s=='L' else -1; d['a'+s]=M(a,h=(-q*1.2,4.3,13.75),p=(q*.8,-.8,.1),hd=(-q,.45,-.15),pn=(-q*.1,.3,-1)); return d
def tocw(z=17.8):
    d=fl(z); d.update(two('a',hf(1.7,12.6))); d.update({k:v for k,v in two('l',pt(1.7,0)).items()}); return d
E('Flexión con toque de hombro',toc2('R'),tocw(),tocw(5.2),tocw(),toc2('L'),dur=5,n_=34,az=46)
gk=lambda:gat(90,90,-4,4.85)
def pat(k):
    d=gk(); d['lR']=dict(f=(-.95,.65+8.3*k,-4.45+.4*k),fd=(0,-.12+.12*k,-1),fu=(0,-1,.12),toe=0,p=(0,-1,.2-.4*k)); return d
E('Patada de glúteo',pat(0),pat(1),az=22,n_=16)
lifR=dict(p=(0,1,-.3),fd=(0,1,.25),fu=(0,.25,-1),toe=0)
E('Puente marchando',bri(33,lR=M(lifR,f=(-1.2,7.5,3.2))),bri(33),bri(33,lL=M(lifR,f=(1.2,7.5,3.2))),dur=3.4,n_=24,az=24)
brs=lambda e:M(bri(e),**two('l',heel(1.1,4.7,4.75,1.3)))
E('Puente con pies en alto',brs(2),brs(40),az=22,props=[('cajon',5.4,4.0)])
bal=two('l',pf(1.8,0,14))
E('Balanceo con mochila',M(ST,P=(0,8.2,-2.1),t=62,c=58,h=-26,**bal,**two('a',hold(.6,6.6,.3,(1,0,-.6),(0,-1,-.1),(-1,0,0)))),M(ST,P=(0,9.3,0),t=-1,**bal,**two('a',hold(.6,12.6,4.7,(1,-.4,0),(0,-.1,1),(-1,0,0)))),dur=1.9,n_=16,props=[('mochila',)],az=24)
def nad(s):
    d=dict(P=(0,1.5,0),t=93,c=80,h=-12)
    for q in 'LR':
        a,l=(112,-91) if q==s else (93,-106); d['a'+q]=arm(a,a,12,8,curl=5); d['l'+q]=leg(l,l,50,5)
    return d
E('Nadador',nad('L'),nad('R'),dur=1.6,n_=14,az=24,el=11)
apr=lambda x,z,hd:two('a',dict(h=(x,13.3,z),p=(.7,-.8,-.3),hd=hd,pn=(0,-1,0),curl=70))
E('Apertura con banda',M(ST,**apr(.95,4.7,(0,0,1))),M(ST,c=-3,**apr(4.9,.7,(1,0,.15))),dur=2.2,n_=16,props=[('bandamanos',)],az=50)
def ang(u):
    f=12+148*(.5-.5*cos(2*pi*u)); sg=94 if f<=90 else -94; ab=f if f<=90 else 180-f
    return dict(P=(0,1.5,0),t=93,c=77,h=-14,**two('a',dict(u=(sg,ab),l=(sg,ab),p=(0,1,0),curl=5)),**two('l',leg(-92,-92,50,5)))
E('Ángel boca abajo',ang,mode='cyc',dur=3.4,n_=24,az=30,el=18)
E('Aguante en la barra',dom(14.2,-1.0),dom(14.0,-1.0),dur=3.4,n_=6,props=[('barra',BAR)],az=30,el=3)
dsu=lambda y,z:M(dom(y,z),**two('a',dict(h=(1.9,BAR-.45,.05),p=(.25,-1,.7),hd=(0,1,-.1),pn=(0,-.1,-1),curl=72)))
E('Dominada supina',dsu(10.5,-.5),dsu(14.2,-1.0),dur=2.6,props=[('barra',BAR)],az=30,el=3,n_=16)
def bic(s):
    d=dict(P=(0,1.2,0),t=-90,c=-88,h=4)
    for q in 'LR':
        e=s and q==s; f=s and q!=s
        d['a'+q]=arm(254 if e else 180,254 if e else 180,5,4,curl=8); d['l'+q]=leg(101 if f else 172,99 if f else 92,10,3)
    return d
E('Bicho muerto',bic('R'),bic(None),bic('L'),dur=4,n_=24,az=24,el=12)
def paj(s):
    d=gk()
    if s:
        q=1 if s=='L' else -1; o='R' if s=='L' else 'L'
        d['a'+s]=dict(h=(q*1.5,6.6,9.6),p=(q*.6,-.8,0),hd=(0,.1,1),pn=(-q*.6,-.8,0),curl=6); d['l'+o]=dict(f=(-q*.95,5.3,-8.6),fd=(0,-1,-.25),fu=(0,-.25,1),toe=0,p=(0,-1,0))
    return d
E('Pájaro-perro',paj('L'),paj(None),paj('R'),dur=4.4,n_=26,az=22)
HB=(5.0,-6.2)
def bici(u):
    s=sin(2*pi*u); k=lambda q:.5+.5*q
    L=lambda v:leg(104+48*v,100-36*v,15,3)
    A=lambda q:dict(h=(q*.95+.25*s,HB[0],HB[1]),p=(q*1,.15,.1),hd=(-q*.75,.35,-.5),pn=(-q*.6,-.3,.6),curl=30)
    return dict(P=(0,1.3,0),t=-88,c=-60,h=24,tw=26*s,lR=L(k(s)),lL=L(k(-s)),aL=A(1),aR=A(-1))
E('Bicicleta de abdominales',bici,mode='cyc',dur=2.0,n_=22,az=26,el=10)
ele=lambda a:dict(P=(0,1.2,0),t=-90,c=-88,h=8,**two('a',dict(h=(1.75,.5,.4),p=(1,.1,0),hd=(-.1,0,1),pn=(0,-1,0),curl=6)),**two('l',leg(a,a,25,1)))
E('Elevación de piernas',ele(96),ele(172),dur=3,n_=16,az=22)
nav=lambda t,c,a,l,h:dict(P=(0,1.25,0),t=t,c=c,h=h,**two('a',arm(a,a,7,4,curl=5)),**two('l',leg(l,l,30,2)))
E('Navaja',nav(-91,-88,262,93,2),nav(-64,-40,112,140,8),dur=2.6,n_=18,az=22)
# ---- cardio
def escg(e,H,x1=None,dz=7.2,dy=1.3,r=0,up=1.35):
    def g(u):
        s=cos(2*pi*u)*.5+.5; s=s*s*(3-2*s); d=fl(e,h=-14); d['P']=(0,d['P'][1]+.35,d['P'][2]); d.update(two('a',H))
        if r: d['roll']=r*(1-2*s); d['croll']=0
        f=lambda x,k:dict(f=(x+(0 if x1 is None else (-np_s(x)*x1-x)*k),1.5+up*sin(pi*k)+dy*k,dz*k),fd=(0,-.94,.35),fu=(0,.35,.94),toe=-45*(1-k),p=(0,-.25,1))
        d['lR']=f(-.8,s); d['lL']=f(.8,1-s); return d
    return g
np_s=lambda v:1 if v>0 else -1
E('Escaladores inclinados',escg(30,hf(2.1,14.9,5.1),dz=6.0,dy=2.0,up=.2),mode='cyc',dur=1.3,n_=16,props=[('banco',15.1,4.6)],az=24)
E('Escaladores cruzados',escg(16.5,hf(1.9,12.7),x1=1.5,dz=6.9,r=9),mode='cyc',dur=1.3,n_=18,az=36)
def oso(u):
    d=gat(88,88,-10,5.5)
    def st(ph):  # apoyo hacia atrás, vuelo hacia delante
        v=(u+ph)%1
        return (1-2*v/.6,0) if v<.6 else (-1+2*(v-.6)/.4,sin(pi*(v-.6)/.4))
    for s,q,p1,p2 in(('L',1,0,.5),('R',-1,.5,0)):
        z,y=st(p1); d['a'+s]=hf(q*1.6,5.1+.9*z,.5+.9*y,(q*.6,.1,-1))
        z,y=st(p2); d['l'+s]=pt(q*1.0,-3.7+.9*z,1.75+.8*y,(0,-.6,1),.4)
    return d
E('Paso del oso',oso,mode='cyc',dur=1.5,n_=22,az=26)
def box(u):
    s=sin(2*pi*u); l,r=max(0,s)**.8,max(0,-s)**.8
    H=lambda q,k:dict(h=(q*(.95-.75*k),13.3+.3*k,2.3+3.7*k),p=(q*(.5+.4*k),-1+.4*k,0),hd=(-q*.1,.75-.75*k,.4+.6*k),pn=(-q*(1-k),-k,-.1),curl=88)
    return M(ST,P=(0,9.0,.0),t=5,c=8,h=-4,tw=-26*l+26*r-6,lL=pf(1.2,1.7,8),lR=pf(-1.3,-1.8,34),aL=H(1,l),aR=H(-1,r))
E('Boxeo al aire',box,mode='cyc',dur=1.3,n_=22,az=40)
def ski(u):
    d=march(u,1.25,1.2); d['air']=.55*abs(sin(2*pi*u)); return d
E('Skipping',ski,mode='cyc',dur=.72,n_=18,az=30)
def pti(q):
    s,o=('L','R') if q>0 else ('R','L')
    d=M(ST,P=(q*2.5,7.2,-1.0),t=36,c=32,h=-16); d['l'+s]=M(pf(q*3.0,0,8),up=1.0); d['l'+o]=M(pt(q*4.3,-3.9,2.2,(0,-.2,1),.6),up=1.0)
    d['a'+o]=arm(48,40,-14,-22); d['a'+s]=arm(-46,-30,22); return d
E('Patinador',pti(-1),M(ST,P=(0,9.2,-.4),t=22,c=18,h=-8,lL=dict(f=(1.6,2.3,-.6),fd=(0,-.5,1),fu=(0,1,.5),toe=0,p=(.2,0,1)),lR=dict(f=(-1.6,2.3,-.6),fd=(0,-.5,1),fu=(0,1,.5),toe=0,p=(-.2,0,1)),**two('a',arm(10,30,14))),pti(1),dur=2.2,n_=24,az=66)
E('Saltos en plancha',fl(17.0,**two('a',hf(1.9,12.6)),**{}),dict(fl(17.0,**two('a',hf(1.9,12.6))),**two('l',pt(3.0,0,1.85))),dur=1.1,n_=10,az=-38,el=16)
E('Rana',fl(17.8,z=-9.0,**two('a',hf(1.4,3.7))),dict(P=(0,4.0,-1.0),t=52,c=54,h=-22,**two('a',hf(1.4,3.7,p=(.4,.2,-1))),**two('l',M(pf(2.15,1.5,16),up=1.0,p=(.55,.2,1)))),dur=1.9,n_=18,az=34)
# ---------------------------------------------------------------- interpolación
def mix(a,b,k):
    if isinstance(a,dict): return {q:mix(a[q] if q in a else b[q],b[q] if q in b else a[q],k) for q in {**a,**b}}
    if isinstance(a,(tuple,list)): return tuple(x+(y-x)*k for x,y in zip(a,b))
    return a+(b-a)*k
def pose(ex,i):
    K=ex['keys'];n=ex['n']
    if callable(K[0]): return dict(K[0](i/n))
    k=i/(n-1)*(len(K)-1); j=min(int(k),len(K)-2); f=k-j
    if len(K)>2: f=f*f*(3-2*f)       # se para en cada postura
    p=mix(K[j],K[j+1],f)
    for s in('lL','lR'):
        if 'up' in p[s]:
            q=p[s]; u=max(K[j][s].get('up',0),K[j+1][s].get('up',0)); q['f']=(q['f'][0],q['f'][1]+u*sin(pi*f),q['f'][2])
    if ex.get('hop'):
        h=ex['hop']*sin(pi*f); p['P']=(p['P'][0],p['P'][1]+h,p['P'][2])
        for s in('lL','lR'): q=p[s]; q['f']=(q['f'][0],q['f'][1]+h,q['f'][2])
    return p
