import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from lib import *
CJK='/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc'
def stack(n=5,w=2.1,h=2.8,z=0,m='paper',jit=2.2,th=.045,x=0,y=0,rz=0):
    import random; R=random.Random(7); out=[]
    for i in range(n): out.append(box((w,h,th),(x+R.uniform(-.03,.03),y+R.uniform(-.03,.03),z+th/2+i*(th+.006)),m,(0,0,rz+R.uniform(-jit,jit)),.012,2))
    return out
def slab(m,glyph,w=1.75,h=2.25,th=.3):
    """ubin dokumen tebal, sudut terlipat, dengan glif timbul"""
    e=.45; pts=[(-w/2+.16,-h/2),(w/2-.16,-h/2),(w/2-.05,-h/2+.05),(w/2,-h/2+.16),(w/2,h/2-e),(w/2-e,h/2),(-w/2+.16,h/2),(-w/2+.05,h/2-.05),(-w/2,h/2-.16),(-w/2,-h/2+.16),(-w/2+.05,-h/2+.05)]
    o=[prism(pts,th,m=m,bev=.045)]
    fold=prism([(w/2-e+.03,h/2-.02),(w/2-e+.03,h/2-e+.03),(w/2-.02,h/2-e+.03)],.05,(0,0,th/2+.045),'white' if m!='white' else 'grey',bev=.02); o.append(fold)
    z=th/2+.075; on='white' if m!='white' else 'ink'
    if glyph=='lines':
        for i,ww in enumerate((1.15,1.15,.7)): o.append(box((ww,.17,.09),(-1.15/2+ww/2,.28-i*.36-.12,z),on,bev=.035))
    elif glyph=='grid':
        for i in range(3):
            for j in range(3): o.append(box((.36,.27,.09),(-.42+i*.42,.24-j*.35,z),on,bev=.035))
    elif glyph=='pie':
        o.append(prism([(0,0)]+[(.55*math.cos(D(a)),.55*math.sin(D(a))) for a in range(95,361,5)],.07,(-.04,-.16,z),on,bev=.02))
        o.append(prism([(0,0)]+[(.55*math.cos(D(a)),.55*math.sin(D(a))) for a in range(5,91,5)],.07,(.05,-.07,z),on,bev=.02))
    elif glyph=='photo':
        o.append(ball(.2,(.3,.33,z-.02),'yellow' if on=='ink' else on,(1,1,.4)))
        o.append(prism([(-.62,-.6),(-.22,.18),(.12,-.32),(.32,-.05),(.64,-.6)],.08,(0,-.12,z),on,bev=.02))
    else: o.append(text(glyph,(.95 if len(glyph)<3 else .74),(0,-.14,z-.03),on,ex=.05,bev=.012))
    return o
def pair(back,front):
    grp(slab(*back),(-.62,.62,1.3),(66,0,-14)); grp(slab(*front),(.62,-.35,1.26),(66,0,-14))
def PDF(): return ('red','PDF')
def paperclip(m='steel',s=1,r=.055):
    w=.28;h=.95; p=[(-w,-h*.35,0),(-w,h*.62,0),(0,h,0),(w,h*.62,0),(w,-h*.75,0),(0,-h*1.1,0),(-w*1.55,-h*.75,0),(-w*1.55,h*.8,0),(-.1,h*1.35,0),(w*1.55,h*.85,0),(w*1.55,-h*.45,0)]
    return tube([(a*s,b*s,c*s) for a,b,c in p],r*s,m)
def padlock(open_=False):
    b=box((1.9,.75,1.55),(0,0,.8),'yellow',bev=.2,seg=8); k=cyl(.17,.12,(0,-.36,.92),'ink',(90,0,0)); k2=box((.13,.1,.42),(0,-.38,.68),'ink',bev=.03)
    z=1.55; 
    if open_: sh=tube([(-.58,0,z-.1),(-.58,0,z+.95),(0,0,z+1.5),(.58,0,z+.95),(.58,0,z+.48)],.145,'steel')
    else: sh=tube([(-.58,0,z-.2),(-.58,0,z+.45),(0,0,z+1.02),(.58,0,z+.45),(.58,0,z-.2)],.145,'steel')
    return [b,k,k2,sh]
def key(m='gold'):
    o=[prism(circ(.5),.13,m=m,bev=.045,holes=[circ(.2,c=(-.12,0))[::-1]]),box((1.5,.2,.15),(1.15,0,0),m,bev=.04)]
    for x,h in ((1.35,.3),(1.6,.2),(1.82,.34)): o.append(box((.13,h,.13),(x,-h/2-.05,0),m,bev=.02))
    return o
def magnifier(R=.85,m='ink'):
    g=[tor(R,.1,m='steel'),cyl(R-.02,.05,m='glass',bev=.02),cyl(.085,.4,(R+.25,0,0),'steel',(0,90,0)),cyl(.15,1.3,(R+1.05,0,0),m,(0,90,0),bev=.07)]
    return g
def pencil(m='yellow',L=3.4,r=.2):
    o=[cyl(r,L,(0,0,0),m,(0,90,0),bev=.01,v=6),cyl(r*.98,.55,(L/2+.27,0,0),'wood',(0,90,0),bev=0,v=48,r2=.06),cyl(.062,.16,(L/2+.62,0,0),'ink',(0,90,0),bev=0,v=24,r2=.005),cyl(r*1.03,.34,(-L/2-.12,0,0),'steel',(0,90,0),bev=.03),cyl(r*.98,.36,(-L/2-.45,0,0),'pink',(0,90,0),bev=.08)]
    return o
def marker(m='ink',cap='ink',L=2.4,r=.3,tip='ink'):
    return [cyl(r,L,(0,0,0),m,(0,90,0),bev=.06),cyl(r*.72,.4,(L/2+.18,0,0),'grey',(0,90,0),bev=.05),box((.34,.2,.3),(L/2+.5,0,0),tip,(0,0,0),.06),cyl(r*1.02,.5,(-L/2+.35,0,0),'white',(0,90,0),bev=.01)]
def scissors(ang=17):
    out=[]
    for s in (1,-1):
        bl=prism([(-.16,-.2),(.16,-.2),(.19,.3),(.13,1.4),(-.06,2.35),(-.1,2.35),(-.16,1.3)],.05,m='steel',bev=.018)
        a=tube([(0,-.1,0),(.05*s,-.5,0),(.28*s,-.85,0)],.12,'red'); lo=tor(.46,.13,(.5*s,-1.28,0),'red',s=(1,1.28,1))
        out.append(grp([bl,a,lo],(0,0,.16+.03*s),(0,0,ang*s)))
    out.append(cyl(.12,.17,(0,0,.17),'gold',bev=.03)); return out
def stapler():
    base=box((3.3,.72,.16),(0,0,.1),'ink',bev=.07); mag=box((2.75,.42,.2),(.15,0,.5),'steel',(0,4,0),.04)
    top=prism([(-1.65,.0),(-1.6,.42),(-1.2,.62),(.9,.55),(1.55,.36),(1.68,.12),(1.6,0)],.5,(.05,0,.72),'red',(90,0,0),.1); top.rotation_euler=(D(90),D(5),0)
    post=box((.42,.6,.62),(-1.35,0,.42),'ink',bev=.08); plate=box((.5,.4,.04),(1.35,0,.2),'steel',bev=.01)
    return [base,mag,top,post,plate]
def gear(R,n,m,h=.42,hole=.3):
    pts=[]
    for i in range(n):
        a=2*math.pi*i/n; s=2*math.pi/n
        for f,rr in ((-.30,R*.82),(-.17,R),(.17,R),(.30,R*.82)): pts.append((rr*math.cos(a+f*s),rr*math.sin(a+f*s)))
    return prism(pts,h,m=m,bev=.05,holes=[circ(hole)[::-1]])
def stamp(m='red'):
    return [box((1.7,1.05,.2),(0,0,.12),'rubber',bev=.03),box((1.85,1.2,.42),(0,0,.45),m,bev=.12,seg=6),cyl(.2,.7,(0,0,1),m,bev=.02,r2=.17),ball(.42,(0,0,1.6),m,(1,1,.95))]
def clipb():
    b=box((2.5,3.2,.12),(0,0,.06),'wood',bev=.05); s=box((2.15,2.75,.04),(0,-.12,.15),'paper',bev=.01); c=box((1.1,.36,.16),(0,1.42,.24),'steel',bev=.06); r=cyl(.16,.16,(0,1.62,.25),'steel')
    o=[b,s,c,r]
    for i in range(3):
        y=.7-i*.78; o.append(box((.42,.42,.09),(-.68,y,.2),('green','green','grey')[i],bev=.06)); o.append(box((1.05 if i!=1 else .75,.14,.04),(.25 if i!=1 else .1,y,.18),'line',bev=.02))
        if i<2: o.append(tube([(-.8,y+.01,.27),(-.71,y-.1,.27),(-.54,y+.13,.27)],.035,'white',flat=True))
    return o
def polaroid(l,r,sky='blue'):
    o=[box((2,2.3,.07),(0,0,0),'white',bev=.02),box((1.7,1.6,.02),(0,.2,.042),sky,bev=.005,seg=2)]
    o.append(cyl(.24,.03,(.42,.62,.06),'yellow',bev=.01)); o.append(prism([(-.84,-.58),(-.35,.35),(.05,-.2),(.38,.1),(.84,-.58)],.02,(0,0,.065),'green',bev=.004)); return grp(o,l,r)
def camera():
    o=[box((2.7,1,1.6),(0,0,.85),'ink',bev=.2,seg=8),box((2.72,1.02,.42),(0,0,1.42),'steel',bev=.16,seg=6),box((.9,.8,.35),(-.1,0,1.75),'steel',bev=.1),cyl(.66,.55,(-.1,-.65,.82),'dark',(90,0,0),bev=.05),cyl(.52,.2,(-.1,-.95,.82),'steel',(90,0,0),bev=.05),cyl(.4,.06,(-.1,-1.04,.82),'blue',(90,0,0),bev=.02),ball(.09,(-.24,-1.08,.97),'white',(1,.4,1)),cyl(.17,.2,(.92,0,1.72),'red',bev=.05),box((.36,.1,.24),(.9,-.5,1.42),'yellow',bev=.04)]
    return o
def cube(ch,m,l,r=0): return grp([box((1,1,1),(0,0,.5),m,bev=.12,seg=6),text(ch,.72,(0,-.5,.5),'white' if m not in('yellow','white') else 'ink',(90,0,0),.035,.01),text(ch,.72,(0,0,1.0),'white' if m not in('yellow','white') else 'ink',(0,0,0),.035,.01)],l,(0,0,r))
def bubble(m,ch,l,r,flip=1,font=None):
    b=prism(rrect(1.9,1.45,.38),.3,m=m,bev=.06); t=prism([(-.2,0),(.3,0),(-.28*1,-.55)],.26,(-.35*flip,-.66,0),m,(0,0 if flip>0 else 180,0),.05); x=text(ch,.95,(0,0,.2),'white' if m!='yellow' else 'ink',ex=.03,bev=.008,font=font); return grp([b,t,x],l,r)
def weight():
    import bmesh
    return [cyl(.78,.95,(0,0,.52),'dark',bev=.16,r2=.68),cyl(.3,.12,(0,0,1.04),'dark'),tor(.4,.12,(0,0,1.5),'steel',(90,0,0)),text('10',.62,(0,-.77,.5),'white',(86,0,0),.02,.006)]
def tape():
    o=[prism(circ(.95),.62,(-.45,.45,.98),'blue',(90,0,28),.05,[circ(.62)[::-1]]),prism(circ(1.12),.5,(-.45,.45,.98),'cream',(90,0,28),.02,[circ(.94)[::-1]])]
    return o
def O(k):
    if k=='merge': grp(stack(6,2,2.7,0,'paper',3,.07),(.25,.25,0),(0,0,8)); grp(stapler(),(-.1,-.75,.45),(0,0,24))
    elif k=='split':
        sheet(1.15,2.9,(-.85,.2,.06),(0,0,7),bend=.05,ear=0,lines=4); sheet(1.15,2.9,(.85,.2,.06),(0,0,-7),bend=.05,lines=4); grp(scissors(),(0,-.75,.25),(0,0,0),.92)
    elif k=='compress': stack(9,2.3,2.3,0,'paper',2.5,.05); grp(weight(),(0,0,.5))
    elif k=='rotate':
        sheet(1.5,2.05,(0,.1,.1),(0,0,-24),lines=4,bend=.05)
        pts=[(1.62*math.cos(D(a)),1.62*math.sin(D(a))+.1,.2) for a in range(-150,121,6)]; tube(pts,.13,'blue',flat=True); a=D(124); grp([cyl(.38,.62,m='blue',bev=.03,r2=.02)],(1.62*math.cos(a),1.62*math.sin(a)+.1,.2),(90,0,124+0))
    elif k=='organize':
        box((2.9,1.5,.14),(0,.1,.07),'wood',bev=.04); box((2.9,.14,.85),(0,-.6,.42),'wood',bev=.05); box((.14,1.5,.95),(-1.4,.1,.5),'wood',bev=.04); box((.14,1.5,.95),(1.4,.1,.5),'wood',bev=.04)
        for i,(m,x) in enumerate((('blue',.85),('pink',.28),('yellow',-.3),('red',-.86))): y=.62-i*.3; box((2.5,.07,1.55),(0,y,.92),m,(-9,0,0),.03); box((.55,.07,.3),(x,y+.13,1.8),m,(-9,0,0),.03)
    elif k=='repair': sheet(1.02,2.6,(.32,-.02,.08),(0,0,-10),bend=.03,lines=3); sheet(1.02,2.6,(1.36,-.1,.08),(0,0,-2),bend=.03,ear=.3,lines=3); box((1.5,.5,.03),(.85,.1,.2),'cream',(0,0,-9),.005); grp(tape(),(-.55,-.35,0))
    elif k=='word2pdf': pair(('blue','lines'),PDF())
    elif k=='ppt2pdf': pair(('orange','pie'),PDF())
    elif k=='excel2pdf': pair(('green','grid'),PDF())
    elif k=='html2pdf': pair(('ink','</>'),PDF())
    elif k=='jpg2pdf': pair(('pink','photo'),PDF())
    elif k=='pdf2word': pair(PDF(),('blue','lines'))
    elif k=='pdf2ppt': pair(PDF(),('orange','pie'))
    elif k=='pdf2excel': pair(PDF(),('green','grid'))
    elif k=='pdf2md': pair(PDF(),('white','#'))
    elif k=='pdf2jpg': polaroid((-.55,.35,.06),(0,0,16)); polaroid((.45,-.25,.2),(3,0,-8),'pink')
    elif k=='scan2pdf': grp(camera(),(0,.1,0),(0,0,-20))
    elif k=='edit': sheet(2.2,2.9,(-.25,.2,.05),(0,0,9),lines=5,bend=.06); grp(pencil(),(.55,-.3,.5),(0,8,-48),.82)
    elif k=='sign':
        sheet(2.7,2.1,(0,.1,.05),(0,0,5),bend=.05,ear=.35); tube([(-.95,-.15,.2),(-.6,.45,.2),(-.5,-.3,.2),(-.2,.15,.2),(0,-.2,.2),(.2,.12,.2),(.42,-.15,.2),(.75,-.02,.2)],.035,'blue')
        g=[cyl(.19,1.9,(-.2,0,0),'ink',(0,90,0),bev=.09),cyl(.2,.1,(.6,0,0),'gold',(0,90,0)),cyl(.17,.55,(1.02,0,0),'ink',(0,90,0),bev=.01,r2=.11),cyl(.12,.5,(1.5,0,0),'gold',(0,90,0),bev=0,r2=.012)]; grp(g,(1.2,.38,.95),(0,36,205),.84)
    elif k=='watermark': sheet(2.3,2.7,(-.2,.15,.05),(0,0,8),bend=.05,lines=0); grp([text('OK',.75,(0,0,0),'red',ex=.006,bev=.001),prism(rrect(1.5,.95,.14),.012,m='red',bev=.001,holes=[rrect(1.36,.81,.09)[::-1]])],(-.55,-.35,.15),(0,0,16)); grp(stamp(),(.75,.45,.12),(0,0,-16),.92)
    elif k=='pagenum': cube('1','blue',(-1.05,-.2,0),12); cube('2','red',(.12,-.32,0),-8); cube('3','yellow',(1.12,.5,0),-22); 
    elif k=='crop':
        polaroid((0,.1,.05),(0,0,0)); L=[(0,0),(1.9,0),(1.9,.3),(.3,.3),(.3,1.9),(0,1.9)]
        prism(L,.1,(-1.5,-1.45,.2),'yellow',bev=.03); prism(L,.1,(1.5,1.6,.2),'yellow',(0,0,180),.03)
        for i in range(8): box((.03,.12 if i%2 else .19,.012),(-1.0+i*.17,-1.36,.29),'ink',bev=0); box((.12 if i%2 else .19,.03,.012),(-1.41,-.95+i*.17,.29),'ink',bev=0)
    elif k=='forms': grp(clipb(),(0,0,0),(0,0,-9),.92)
    elif k=='redact':
        sheet(2.3,2.9,(-.2,.15,.05),(0,0,6),bend=.04)
        for i,(x,w) in enumerate(((-.15,1.7),(-.4,1.2),(-.15,1.7),(-.55,.9))): box((w,.27,.03),(x-.05*i*-.5,.95-i*.5,.17),'ink' ,(0,0,6),.01)
        grp(marker('red'),(.85,-.45,.52),(0,14,-132),.85)
    elif k=='protect': grp(padlock(),(0,0,0),(0,0,-22))
    elif k=='unlock': grp(padlock(True),(-.35,.2,0),(0,0,-18),.95); grp(key(),(.75,-1.0,.1),(0,0,14),.72)
    elif k=='compare': sheet(1.7,2.4,(-.95,.25,.05),(0,0,10),lines=5,bend=.04); sheet(1.7,2.4,(.95,.25,.08),(0,0,-8),lines=5,m='yellow',lm='white',bend=.04); grp(magnifier(),(-.05,-.35,.62),(0,-4,-52),.86)
    elif k=='ocr': grp([box((2,2,.5),(0,0,.25),'paper',bev=.12),text('A',1.6,(0,0,.5),'blue',ex=.05,bev=.012)],(-.35,.35,0),(0,0,10)); grp(magnifier(.8,'red'),(.42,-.35,.95),(0,-6,-46),.82)
    elif k=='summarize':
        for i in range(7): box((2.2,2.2,.05),(0,0,.03+i*.055),'yellow',(0,0,8+i*.4),.01,2)
        for i,w in enumerate((1.15,.85,1.0)): ball(.11,(-.68+.04*i,.55-i*.5,.45),'ink',(1,1,.5)); box((w,.16,.05),(-.4+w/2+.04*i,.62-i*.5-.02*w,.44),'ink',(0,0,8),.03)
        grp(pencil('blue',1.7,.17),(.55,-.95,.42),(0,4,28),.85)
    elif k=='translate': bubble('blue','A',(-.6,.7,1.35),(62,0,-10)); bubble('yellow','文',(.6,-.45,.95),(62,0,-10),-1,CJK)
    elif k in IMG: O2(k)
    elif k=='workflow': grp([gear(1.05,11,'red')],(-.62,.35,.32),(0,0,4)); grp([gear(.72,8,'blue',.42,.2)],(1.02,-.42,.32),(0,0,15)); grp([gear(.5,6,'yellow',.42,.14)],(-.35,-1.2,.32),(0,0,29))
# ---- pictures ----
def brush(m='red',L=2.3):
    return [cyl(.15,L,(0,0,0),m,(0,90,0),bev=.03,r2=.09),cyl(.17,.5,(-L/2-.22,0,0),'steel',(0,90,0),bev=.02),ball(.26,(-L/2-.72,0,0),'blue',(1.55,.75,.75)),cyl(.12,.5,(-L/2-1.12,0,0),'blue',(0,-90,0),bev=0,r2=.01)]
def palette():
    p=[(1.62*math.cos(D(a))*(1 if not 285<a<345 else .82+.0*a),1.18*math.sin(D(a))*(1 if not 285<a<345 else .74)) for a in range(0,360,5)]
    o=[prism(p,.13,m='wood',bev=.05,holes=[circ(.26,40,(.72,-.42))[::-1]])]
    for m,x,y,r in (('red',-1.08,.1,.27),('yellow',-.62,.62,.27),('green',.08,.78,.26),('pink',.8,.55,.25),('white',-.72,-.5,.25)): o.append(ball(r,(x,y,.12),m,(1,1,.5)))
    return o
def tapemeasure():
    o=[box((1.5,.72,1.5),(0,0,.76),'yellow',bev=.3,seg=10),cyl(.48,.05,(0,-.38,.78),'ink',(90,0,0),bev=.02),cyl(.17,.09,(0,-.41,.78),'steel',(90,0,0),bev=.02),box((2.5,.5,.035),(1.9,0,.09),'white',bev=.005,seg=2),box((.05,.52,.24),(3.14,0,.02),'steel',bev=.01)]
    for i in range(12): o.append(box((.035,.36 if i%4==0 else .2,.012),(.95+i*.18,-.25+(.18 if i%4==0 else .1),.113),'red' if i%4==0 else 'ink',bev=0))
    return o
def knife():
    return [box((1.7,.3,.26),(0,0,0),'red',bev=.1,seg=6),box((.5,.33,.12),(-.2,0,.1),'ink',bev=.03),prism([(0,-.12),(.85,-.12),(.55,.13),(0,.13)],.035,(.82,0,0),'steel',bev=.006)]
def cclamp():
    # frame stands up in the x-z plane
    c=[(-1.15,-.12),(1.0,-.12),(1.0,.2),(-.82,.2),(-.82,1.95),(1.0,1.95),(1.0,2.3),(-1.15,2.3)]
    f=prism(c,.34,m='red',r=(90,0,0),bev=.05); return [f,cyl(.13,1.75,(.62,0,2.05),'steel',bev=.02),cyl(.34,.14,(.62,0,1.2),'steel',bev=.04),cyl(.065,1.15,(.62,0,2.86),'steel',(0,90,0),bev=.03),ball(.11,(.05,0,2.86),'ink'),ball(.11,(1.19,0,2.86),'ink')]
def film():
    o=[cyl(.62,1.25,(0,0,.72),'yellow',bev=.03),cyl(.66,.1,(0,0,.08),'ink',bev=.03),cyl(.66,.1,(0,0,1.38),'ink',bev=.03),cyl(.2,.3,(0,0,1.55),'ink',bev=.03),box((.12,.5,1.12),(.6,-.1,.72),'ink',bev=.03)]
    o.append(box((2.6,.04,1.12),(1.75,-.32,.72),'ink',bev=.005,seg=2))
    for i in range(3): o.append(box((.62,.02,.62),(1.02+i*.78,-.35,.72),('pink','blue','green')[i],bev=.01,seg=2))
    for i in range(9): 
        for z in (.26,1.18): o.append(box((.13,.02,.1),(.72+i*.27,-.35,z),'white',bev=.008,seg=2))
    return o
def clapper():
    o=[box((2.5,.2,1.6),(0,0,.82),'ink',bev=.05)]
    for i in range(2): o.append(box((2.1,.02,.05),(0,-.11,1.02-i*.42),'white',bev=0))
    o.append(prism([(-.2,-.26),(-.2,.26),(.26,0)],.04,(0,-.13,.34),'yellow',(90,0,0),.01))
    def bar(z,r):
        g=[box((2.5,.22,.34),(1.25,0,0),'white',bev=.03)]
        for i in range(4): g.append(prism([(.12+i*.62,-.165),(.42+i*.62,-.165),(.62+i*.62,.165),(.32+i*.62,.165)],.24,(0,0,0),'ink',(90,0,0),.0))
        return grp(g,(-1.25,0,z),(0,r,0))
    bar(1.8,0); bar(2.1,-24); o.append(cyl(.09,.3,(-1.16,0,1.96),'steel',(90,0,0),bev=.02)); return o
def browser():
    o=[prism(rrect(2.7,2.05,.2),.24,m='white',bev=.05),prism(rrect(2.7,.46,.2),.1,(0,.8,.13),'ink',bev=.03)]
    for i,m in enumerate(('red','yellow','green')): o.append(ball(.095,(-1.1+i*.28,.8,.24),m,(1,1,.5)))
    o.append(prism([(-1.0,-.72),(-.42,.18),(.05,-.36),(.42,-.02),(1.0,-.72)],.07,(0,-.1,.19),'blue',bev=.02)); o.append(ball(.21,(.66,.26,.18),'yellow',(1,1,.4))); return o
def frame(w,h,m):
    o=[prism(rrect(w,h,.05),.12,m=m,bev=.03,holes=[rrect(w*.76,h*.7,.02)[::-1]]),box((w*.8,h*.76,.04),(0,0,-.03),'white',bev=0)]
    o.append(prism([(-w*.36,-h*.33),(-w*.13,h*.12),(w*.04,-h*.12),(w*.15,0),(w*.36,-h*.33)],.03,(0,0,.01),'green',bev=.004)); o.append(ball(w*.075,(w*.19,h*.2,.01),'yellow',(1,1,.3))); return o
def duck():
    b=ball(.92,(0,0,.72),'yellow',(1.18,.92,.78)); t=cyl(.36,.75,(1.0,0,1.12),'yellow',(0,52,0),bev=.05,r2=.06); h=ball(.6,(-.6,0,1.72),'yellow'); k=ball(.3,(-1.16,0,1.62),'orange',(1.15,1.05,.42)); k2=ball(.25,(-1.12,0,1.5),'red',(1,1,.3))
    e=[ball(.1,(-.98,y,1.92),'ink') for y in (-.33,.33)]; w=[ball(.52,(.15,y,.86),'yellow',(1.15,.3,.62)) for y in (-.78,.78)]; return [b,t,h,k,k2,*e,*w]
def checker(n=6,s=.52):
    o=[box((n*s+.16,n*s+.16,.14),(0,0,.0),'white',bev=.04)]
    for i in range(n):
        for j in range(n):
            if (i+j)%2: o.append(box((s,s,.03),((i-n/2+.5)*s,(j-n/2+.5)*s,.075),'grey',bev=.004,seg=2))
    return o
def drop(R=.56,H=1.75,n=48):
    pr=[]                                   # a round bottom that runs into the tip without a seam
    for i in range(n+1):
        t=math.pi*i/n; pr.append((R*math.sin(t)*math.sin(t/2)**1.5*1.12 if 0<i<n else 0,H*(1+math.cos(t))/2))
    v=[(r*math.cos(2*math.pi*j/64),r*math.sin(2*math.pi*j/64),z) for r,z in pr for j in range(64)]; f=[(i*64+j,i*64+(j+1)%64,(i+1)*64+(j+1)%64,(i+1)*64+j) for i in range(n) for j in range(64)]
    me=bpy.data.meshes.new('d'); me.from_pydata(v,[],f); me.update(); o=bpy.data.objects.new('d',me); bpy.context.collection.objects.link(o); o.data.materials.append(M('blue'))
    for p in me.polygons: p.use_smooth=True
    return o
def O2(k):
    if k=='imgedit': grp(palette(),(-.15,.15,.1),(0,0,8)); grp(brush(),(.5,-.3,.72),(0,-14,-142),.8)
    elif k=='imgresize': grp(frame(1.9,1.6,'pink'),(-.55,.85,1.0),(74,0,10)); grp(tapemeasure(),(-1.25,-.75,0),(0,0,8),.82)
    elif k=='imgcrop': polaroid((-.25,.2,.05),(0,0,9)); prism(rrect(1.15,1.15,.02),.02,(.42,-.18,.13),'white',(0,0,9),.004,[rrect(1.05,1.05,.01)[::-1]]); grp(knife(),(1.0,-.62,.4),(0,20,142),.82)
    elif k=='imgrotate':
        grp(frame(1.55,1.35,'yellow'),(0,0,1.45),(82,0,-16),.95); tor(1.42,.1,(0,0,1.45),'blue',(82,0,24)); tor(1.68,.1,(0,0,1.45),'red',(90,0,-38)); cyl(.75,.16,(0,0,.08),'ink',bev=.05); cyl(.11,.35,(0,0,.2),'ink',bev=.02)
    elif k=='imgmark':
        polaroid((-.35,.3,.05),(0,0,10),'pink'); import random
        grp([drop()],(.72,-.62,.1),(0,0,0),1.0); ball(.1,(.52,-1.08,.7),'white',(1,.5,1.5))
    elif k=='meme':
        ball(1.05,(-.25,.1,1.08),'yellow'); 
        for s in (-1,1): tube([(-.25+s*.42-.22,-.86,1.32),(-.25+s*.42,-.9,1.52),(-.25+s*.42+.22,-.86,1.32)],.06,'ink')
        grp([prism([(.58*math.cos(D(a)),.58*math.sin(D(a))) for a in range(180,361,8)],.16,m='ink',bev=.03),prism([(.46*math.cos(D(a)),.16*math.sin(D(a))) for a in range(0,181,8)],.2,(0,-.46,.02),'red',bev=.02)],(-.25,-.86,1.06),(84,0,0)); bubble('blue','HA',(1.1,.35,2.05),(72,0,8),-1)
    elif k=='imgcompress':
        for i,m in enumerate(('pink','blue','yellow','green','white')): box((1.8,1.5,.14),(.45,0,.3+i*.16),m,(0,0,(-3,2,-1,3,0)[i]),.03)
        grp(cclamp(),(0,0,0),(0,0,0))
    elif k=='imgconvert': grp(film(),(-1.15,.1,0),(0,0,12))
    elif k=='gif': grp(clapper(),(0,0,0),(0,0,-14))
    elif k=='html2img': grp(browser(),(-.15,.25,1.12),(68,0,-12)); grp(camera(),(1.05,-.85,0),(0,0,16),.52)
    elif k=='img2txt': grp(slab('pink','photo'),(-.62,.62,1.3),(66,0,-14)); grp(slab('white','Aa'),(.62,-.35,1.26),(66,0,-14))
    elif k=='upscale': 
        grp(frame(2.5,2.3,'red'),(.55,.95,1.25),(80,0,-8)); grp(frame(1.45,1.35,'blue'),(-.55,-.1,.74),(80,0,-8)); grp(frame(.85,.8,'yellow'),(-1.3,-.85,.44),(80,0,-8))
    elif k=='removebg': grp(checker(),(.1,.75,1.6),(80,0,-6),.98); grp(duck(),(.05,-.55,0),(0,0,24),.98)
    elif k=='blurface':
        ball(.92,(0,0,1.85),'cream',(.95,.92,1.1)); ball(.95,(0,.13,2.08),'orange',(.99,.95,.95)); cyl(.32,.7,(0,0,.95),'cream',bev=.02); ball(1.15,(0,.05,.1),'blue',(1.1,.72,.78)); import random; R=random.Random(4)
        for i in range(5):
            for j in range(3):
                x=(i-2)*.29; box((.29,.36,.29),(x,-.8+abs(i-2)*.09-R.uniform(0,.12),2.2-j*.29),(('cream','ink','white','ink','cream'),('pink','cream','grey','cream','pink'),('cream','red','pink','red','grey'))[j][i],bev=.02,seg=2)
IMG='imgedit imgresize imgcrop imgrotate imgmark meme imgcompress imgconvert gif html2img img2txt upscale removebg blurface'.split()
LENS=dict(pagenum=98,merge=86,protect=98,unlock=88,organize=98,repair=84,pdf2jpg=112,sign=104,edit=92,forms=118,watermark=104,workflow=100,crop=104,redact=100,summarize=104,ocr=92,compare=90,scan2pdf=100,rotate=94,compress=98,word2pdf=94,translate=98,imgedit=96,imgresize=84,imgcrop=100,imgrotate=82,imgmark=98,meme=84,imgcompress=80,imgconvert=84,gif=88,html2img=90,img2txt=92,upscale=80,removebg=84,blurface=88)
LOOK=dict(pdf2jpg=.1,sign=.35,edit=.25,forms=.05,redact=.25,crop=.1,rotate=.15,workflow=.2,summarize=.15,ocr=.3,compare=.2,protect=1.25,unlock=1.0,word2pdf=1.2,ppt2pdf=1.2,excel2pdf=1.2,html2pdf=1.2,jpg2pdf=1.2,pdf2word=1.2,pdf2ppt=1.2,pdf2excel=1.2,pdf2md=1.2,translate=1.1,split=.1,merge=.6,watermark=.75,compress=.9,scan2pdf=.8,organize=.75,pagenum=.45,imgedit=.3,imgresize=.75,imgcrop=.2,imgrotate=1.55,imgmark=.45,meme=1.35,imgcompress=1.4,imgconvert=.75,gif=1.35,html2img=1.05,img2txt=1.2,upscale=1.2,removebg=1.5,blurface=1.4)
ALL='merge split compress rotate organize repair word2pdf ppt2pdf excel2pdf html2pdf jpg2pdf scan2pdf pdf2word pdf2ppt pdf2excel pdf2jpg pdf2md edit sign watermark pagenum crop forms redact protect unlock compare ocr summarize translate workflow'.split()
HERO=[]
def hero(mob=False):
    grp(slab('red','PDF',2.6,3.3,.42),(0,.55,2.12),(78,0,-9))
    stack(7,3.4,3.0,0,'paper',3,.06,0,.45,6)
    grp(stapler(),(-2.6,-1.25,0),(0,0,28),1.0)
    grp(scissors(24),(2.55,-1.2,.02),(0,0,-128),.86)
    grp(stamp(),(2.15,.75,.42) if 0 else (2.75,.9,0),(0,0,-18),.95)
    grp(pencil(),(.35,-2.0,.2),(0,0,9),.86)
    grp(padlock(),(-2.45,1.05,0),(0,0,24),.92)
    if not mob:
        grp(camera(),(5.1,-.35,0),(0,0,-24),.95); grp(weight(),(-4.9,-.6,0),(0,0,16),.95)
        grp([gear(.95,11,'blue')],(4.75,1.85,.21),(0,0,4)); grp([gear(.6,8,'yellow',.42,.2)],(3.45,2.2,.21),(0,0,12))
        cube('1','blue',(-4.7,1.65,0),14); cube('2','pink',(-3.65,2.1,0),-9)
        grp(key(),(4.2,-1.95,.1),(0,0,-12),.75); grp(marker('green',L=2.0),(-4.3,-2.1,.27),(0,0,-10),.82)
        grp(paperclip().users_collection and [paperclip('blue')] or [],(-1.35,-2.05,.07),(0,0,-62),.42); grp([paperclip('red')],(2.0,-2.35,.07),(0,0,40),.36)
if __name__=='__main__':
    a=sys.argv[1:]; mode=a[0]; size=int(a[1]); smp=int(a[2]); keys=a[3:] or ALL
    os.makedirs('render/out',exist_ok=True)
    import lib,traceback
    for k in keys:
        try:
            reset(); lib._m.clear()
            if mode=='hero':
                hero(k=='mob'); 
                if k=='mob': stage(size,smp,cam=(0,-11,6.2),look=(0,0,1.35),lens=54,w=size,h=size)
                else: stage(size,smp,cam=(0,-13,6.6),look=(.25,.1,1.5),lens=37,w=size,h=int(size*.43))
                render(f'render/out/hero_{k}.png'); continue
            O(k); objs=[o for o in bpy.data.objects if o.parent is None]; stage(size,smp,lens=LENS.get(k,92),look=(0,0,LOOK.get(k,.62)))
            if mode=='still': render(f'render/out/{k}.png'); continue
            e=bpy.data.objects.new('piv',None); bpy.context.collection.objects.link(e)
            for o in objs: o.parent=e
            for i in range(11):
                e.rotation_euler=(0,0,D(-(i-5)*5.2)); render(f'render/seq/{k}_{i:02d}.png')
        except Exception: traceback.print_exc(); print('GAGAL',k)
