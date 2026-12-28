import json, numpy as np
D='/home/claude/mh/makehuman/makehuman/data/'
def load():
    V=[];F=[];g=None;UV=[];FT=[]
    for l in open(D+'3dobjs/base.obj'):
        if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('g '): g=l[2:].strip()
        elif l.startswith('f '): F.append((g,[int(x.split('/')[0])-1 for x in l.split()[1:]]))
    V=np.array(V)
    def tgt(n,k):
        for l in open(D+'targets/macrodetails/'+n+'.target'):
            if l[0]=='#' or not l.strip(): continue
            i,x,y,z=l.split(); V[int(i)]+=k*np.array([float(x),float(y),float(z)])
    tgt('caucasian-male-young',1)
    tgt('universal-male-young-averagemuscle-averageweight',.35); tgt('universal-male-young-maxmuscle-averageweight',.65)
    tgt('proportions/male-young-averagemuscle-averageweight-idealproportions',.25); tgt('proportions/male-young-maxmuscle-averageweight-idealproportions',.45)
    sk=json.load(open(D+'rigs/default.mhskel')); W=json.load(open(D+'rigs/default_weights.mhw'))['weights']
    J={k:V[v].mean(0) for k,v in sk['joints'].items()}
    B={k:(b['parent'],J[b['head']],J[b['tail']]) for k,b in sk['bones'].items()}
    lo=min(V[f].min(0)[1] for g,f in F if g=='body')
    V[:,1]-=lo
    B={k:(p,h-[0,lo,0],t-[0,lo,0]) for k,(p,h,t) in B.items()}
    return V,F,B,W
if __name__=='__main__':
    V,F,B,W=load(); np.set_printoptions(precision=2,suppress=True)
    print(V[:13380].min(0),V[:13380].max(0))
    for k in ['root','spine05','spine04','spine03','spine02','spine01','neck01','head','clavicle.R','shoulder01.R','upperarm01.R','upperarm02.R','lowerarm01.R','lowerarm02.R','wrist.R','metacarpal3.R','finger3-1.R','finger1-1.R','finger5-1.R','pelvis.R','upperleg01.R','upperleg02.R','lowerleg01.R','lowerleg02.R','foot.R','toe1-1.R','toe3-1.R']:
        print(k,B[k])
