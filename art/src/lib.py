import bpy, math, sys, os
from mathutils import Vector, Euler
D=math.radians
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
_m={}
def mat(name,color,rough=.45,metal=0,spec=.5,trans=0,coat=0,emit=0):
    if name in _m and name in bpy.data.materials: return bpy.data.materials[name]
    m=bpy.data.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']
    c=color.lstrip('#'); rgb=[int(c[i:i+2],16)/255 for i in (0,2,4)]; lin=[x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in rgb]
    b.inputs['Base Color'].default_value=(*lin,1); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    if trans: b.inputs['Transmission Weight'].default_value=trans; b.inputs['IOR'].default_value=1.35
    if coat: b.inputs['Coat Weight'].default_value=coat; b.inputs['Coat Roughness'].default_value=.08
    _m[name]=m; return m
P=dict(paper=('#fbfaf6',.75),ink=('#17171a',.5),blue=('#1f4fff',.35),red=('#ff4a2b',.35),yellow=('#ffc21a',.38),green=('#0c9b5b',.38),pink=('#ff9ecb',.42),orange=('#ff8a1f',.38),
 wood=('#e3a765',.55),grey=('#b9bcc4',.4),white=('#ffffff',.35),rubber=('#26262b',.7),cream=('#ffe9b8',.5),line=('#c9ccd6',.7))
def M(n):
    if n=='steel': return mat('steel','#d5d8de',.18,1)
    if n=='gold': return mat('gold','#e8b23a',.2,1)
    if n=='dark': return mat('dark','#3a3b42',.28,1)
    if n=='glass': return mat('glass','#ffffff',.02,0,trans=1)
    c,r=P[n]; return mat(n,c,r,coat=0 if n in('paper','wood','rubber','line') else .5)
def fin(o,m,bev=0,seg=4,smooth=True):
    o.data.materials.append(M(m) if isinstance(m,str) else m)
    if bev:
        b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=seg; b.limit_method='ANGLE'; b.harden_normals=False
    if smooth and o.type=='MESH':
        for p in o.data.polygons: p.use_smooth=True
        w=o.modifiers.new('w','WEIGHTED_NORMAL') ; w.keep_sharp=True
    return o
def box(s,l=(0,0,0),m='paper',r=(0,0,0),bev=.03,seg=4):
    bpy.ops.mesh.primitive_cube_add(size=1,location=l,rotation=[D(a) for a in r]); o=bpy.context.object; o.scale=s
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True); return fin(o,m,bev,seg)
def cyl(r,h,l=(0,0,0),m='steel',rot=(0,0,0),bev=.02,v=64,r2=None):
    if r2 is None: bpy.ops.mesh.primitive_cylinder_add(radius=r,depth=h,vertices=v,location=l,rotation=[D(a) for a in rot])
    else: bpy.ops.mesh.primitive_cone_add(radius1=r,radius2=r2,depth=h,vertices=v,location=l,rotation=[D(a) for a in rot])
    return fin(bpy.context.object,m,bev,3)
def ball(r,l=(0,0,0),m='ink',s=(1,1,1)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r,segments=64,ring_count=32,location=l); o=bpy.context.object; o.scale=s; return fin(o,m)
def tor(R,r,l=(0,0,0),m='steel',rot=(0,0,0),s=(1,1,1)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R,minor_radius=r,major_segments=96,minor_segments=24,location=l,rotation=[D(a) for a in rot]); o=bpy.context.object; o.scale=s; return fin(o,m)
def tube(pts,r,m='steel',closed=False,flat=False,res=16):
    c=bpy.data.curves.new('t','CURVE'); c.dimensions='3D'; c.bevel_depth=r; c.bevel_resolution=6; c.resolution_u=res; c.use_fill_caps=True
    s=c.splines.new('POLY' if flat else 'BEZIER')
    if flat:
        s.points.add(len(pts)-1)
        for p,q in zip(s.points,pts): p.co=(*q,1)
    else:
        s.bezier_points.add(len(pts)-1)
        for p,q in zip(s.bezier_points,pts): p.co=q; p.handle_left_type=p.handle_right_type='AUTO'
    s.use_cyclic_u=closed; o=bpy.data.objects.new('t',c); bpy.context.collection.objects.link(o); o.data.materials.append(M(m)); return o
def prism(pts,h,l=(0,0,0),m='steel',r=(0,0,0),bev=.02,holes=()):
    c=bpy.data.curves.new('p','CURVE'); c.dimensions='2D'; c.fill_mode='BOTH'; c.extrude=h/2; c.bevel_depth=bev; c.bevel_resolution=3
    for ring in (pts,*holes):
        s=c.splines.new('POLY'); s.points.add(len(ring)-1); s.use_cyclic_u=True
        for p,q in zip(s.points,ring): p.co=(q[0],q[1],0,1)
    o=bpy.data.objects.new('p',c); bpy.context.collection.objects.link(o); o.location=l; o.rotation_euler=[D(a) for a in r]; o.data.materials.append(M(m)); return o
def rrect(w,h,r,n=10):
    out=[]
    for cx,cy,a in ((w/2-r,h/2-r,0),(-w/2+r,h/2-r,90),(-w/2+r,-h/2+r,180),(w/2-r,-h/2+r,270)):
        out+= [(cx+r*math.cos(D(a+90*i/n)),cy+r*math.sin(D(a+90*i/n))) for i in range(n+1)]
    return out
def circ(R,n=64,c=(0,0)): return [(c[0]+R*math.cos(2*math.pi*i/n),c[1]+R*math.sin(2*math.pi*i/n)) for i in range(n)]
FONT={}
def text(t,size,l=(0,0,0),m='ink',r=(0,0,0),ex=.03,bev=.008,font=None):
    c=bpy.data.curves.new('x','FONT'); f=font or os.path.join(os.path.dirname(__file__),'black.ttf')
    c.font=bpy.data.fonts.load(f,check_existing=True); c.body=t; c.size=size; c.extrude=ex; c.bevel_depth=bev; c.align_x='CENTER'; c.align_y='CENTER'
    o=bpy.data.objects.new('x',c); bpy.context.collection.objects.link(o); o.location=l; o.rotation_euler=[D(a) for a in r]; o.data.materials.append(M(m)); return o
# kertas melengkung halus, dog-ear
def sheet(w=2.1,h=2.9,l=(0,0,0),r=(0,0,0),m='paper',bend=.12,th=.025,ear=.42,lines=0,lm='line',wave=0):
    n=40; vs=[];fs=[]
    for j in range(n+1):
        for i in range(n+1):
            x=(i/n-.5)*w; y=(j/n-.5)*h; z=bend*((x/w*2)**2+(y/h*2)**2*.3)+wave*math.sin(x*2.1+y*1.3)
            if ear:
                d=(x-(w/2-ear))+(y-(h/2-ear))-0
                if d>ear*0.0 and x>w/2-ear and y>h/2-ear:
                    k=d-0
                    if k>0: # lipat sudut
                        a=min(1,k/ear); x-=k*.98; y-=k*.98; z+=.05+ .12*math.sin(a*math.pi*.8)
            vs.append((x,y,z))
    for j in range(n):
        for i in range(n): a=j*(n+1)+i; fs.append((a,a+1,a+n+2,a+n+1))
    me=bpy.data.meshes.new('s'); me.from_pydata(vs,[],fs); o=bpy.data.objects.new('s',me); bpy.context.collection.objects.link(o); o.location=l; o.rotation_euler=[D(a) for a in r]
    o.data.materials.append(M(m)); s=o.modifiers.new('s','SOLIDIFY'); s.thickness=th; s.offset=1
    for p in me.polygons: p.use_smooth=True
    for k in range(lines):
        y=h*.24-k*h*.105; ww=w*(.68 if k%3!=2 else .42); q=box((ww,.07,.012),(0,0,0),lm,bev=.005,seg=2); q.parent=o; q.location=(-w*.34+ww/2,y,th+bend*((y/h*2)**2*.3)+.012+bend*.10)
    return o
def grp(objs,l=(0,0,0),r=(0,0,0),s=1):
    e=bpy.data.objects.new('g',None); bpy.context.collection.objects.link(e)
    for o in objs:
        if o.parent is None: o.parent=e
    e.location=l; e.rotation_euler=[D(a) for a in r]; e.scale=(s,s,s); return e
def stage(size=420,samples=64,cam=(0,-9,7.2),look=(0,0,.45),lens=70,floor=True,w=None,h=None):
    sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=samples; sc.cycles.use_denoising=True; sc.cycles.max_bounces=6
    sc.render.resolution_x=w or size; sc.render.resolution_y=h or size; sc.render.film_transparent=True; sc.render.image_settings.file_format='PNG'; sc.render.image_settings.color_mode='RGBA'
    sc.view_settings.view_transform='Standard'; sc.view_settings.look='None'
    wd=bpy.data.worlds.new('w'); sc.world=wd; wd.use_nodes=True; wd.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1); wd.node_tree.nodes['Background'].inputs[1].default_value=.42
    def area(l,e,s,c=(1,1,1)):
        d=bpy.data.lights.new('a','AREA'); d.energy=e; d.size=s; d.color=c; o=bpy.data.objects.new('a',d); bpy.context.collection.objects.link(o); o.location=l; o.rotation_euler=(Vector((0,0,.3))-Vector(l)).to_track_quat('-Z','Y').to_euler()
    area((-5,-3,8),620,2.6,(1,.98,.94)); area((6,-4,5),120,5); area((1,6,5),190,4)
    if floor:
        bpy.ops.mesh.primitive_plane_add(size=60); p=bpy.context.object; p.is_shadow_catcher=True
    cd=bpy.data.cameras.new('c'); cd.lens=lens; c=bpy.data.objects.new('c',cd); bpy.context.collection.objects.link(c); c.location=cam; c.rotation_euler=(Vector(look)-Vector(cam)).to_track_quat('-Z','Y').to_euler(); sc.camera=c
def render(path):
    bpy.context.scene.render.filepath=path; bpy.ops.render.render(write_still=True)
