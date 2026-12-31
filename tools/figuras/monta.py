"""PNG de final/ -> hojas WebP + tabla para anim.js"""
import json,os,glob,sys
import numpy as np,cv2
from PIL import Image
sys.path.insert(0,'/home/claude/fig'); import poses,re,unicodedata
slug=lambda n: re.sub(r'[^a-z0-9]+','-',unicodedata.normalize('NFD',n.lower()).encode('ascii','ignore').decode()).strip('-')
O='/home/claude/demo/fuente/instruccion/fig/'; C=6; T={}; tot=0
yy,xx=np.mgrid[0:300,0:400]; edge=np.clip(np.minimum.reduce([xx/46,(399-xx)/46,(299-yy)/30,yy/30]),0,1); edge=edge*edge*(3-2*edge)
for n,e in poses.X.items():
    s=slug(n); fr=[f'/home/claude/fig/final/{s}_{j:02d}.png' for j in range(e['n'])]
    if not all(map(os.path.exists,fr)):   # sin fotogramas nuevos: se queda la figura publicada
        T[n]=[s,e['n'],e['dur'],1 if e['mode']=='cyc' else 0]+([e['hold']] if e.get('hold') else []); os.path.exists(O+s+'.webp') or sys.exit('falta '+n); continue
    R=-(-e['n']//C); H=Image.new('RGBA',(400*C,300*R)); h=Image.new('RGBA',(160*C,120*R))
    for j,f in enumerate(fr):
        a=np.array(Image.open(f)).astype(np.float32); al=a[...,3]/255; rgb=a[...,:3]
        # sombra (negra, semitransparente) aparte: se suaviza, se funde en los bordes y vuelve debajo de la figura
        sh=(rgb.max(-1)<26)&(al<.93); fig=np.where(sh,0,al); s0=cv2.GaussianBlur(np.where(sh,al,0).astype(np.float32),(0,0),5); w=cv2.GaussianBlur(sh.astype(np.float32),(0,0),5)
        S=np.clip(s0/np.maximum(w,.02)*np.clip(w*3,0,1)-.02,0,1)*.6*edge
        fig=np.clip(cv2.GaussianBlur(fig.astype(np.float32),(0,0),.7),0,1); c0=cv2.GaussianBlur((rgb*np.where(sh,0,1)[...,None]).astype(np.float32),(0,0),1.2)/np.maximum(cv2.GaussianBlur(np.where(sh,0,1).astype(np.float32),(0,0),1.2),.02)[...,None]
        col=np.where((sh|(al<.98))[...,None],c0,rgb); A=fig+S*(1-fig); a[...,:3]=(col*fig[...,None]+np.array([20,28,48])*(S*(1-fig))[...,None])/np.maximum(A,1e-3)[...,None]; a[...,3]=A*255
        im=Image.fromarray(a.clip(0,255).astype(np.uint8)); H.paste(im,(400*(j%C),300*(j//C))); h.paste(im.resize((160,120),Image.LANCZOS),(160*(j%C),120*(j//C)))
    H.save(O+s+'.webp',quality=74,alpha_quality=88,method=5); h.save(O+s+'-s.webp',quality=70,alpha_quality=80,method=5)
    tot+=os.path.getsize(O+s+'.webp')+os.path.getsize(O+s+'-s.webp')
    T[n]=[s,e['n'],e['dur'],1 if e['mode']=='cyc' else 0]+([e['hold']] if e.get('hold') else [])
print(len(T),'ejercicios',round(tot/1e6,2),'MB')
p='/home/claude/demo/fuente/instruccion/anim.js'; t=open(p).read(); a,b=t.index('/*T*/'),t.index('/*F*/')
t=t[:a]+'/*T*/'+'{\n'+',\n'.join('    '+json.dumps(k,ensure_ascii=False)+': '+json.dumps(v) for k,v in T.items())+'\n  }'+t[b:]; open(p,'w').write(t)
