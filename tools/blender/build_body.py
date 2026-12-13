# Builds app/public/models/human_body.glb: a realistic full human body (skin only, no organs) for the body view.
#
# Source: MakeHuman base mesh hm08 + macro target caucasian-male-young, both released as CC0 1.0
# (https://github.com/makehumancommunity/makehuman, makehuman/data/3dobjs/base.obj and
# makehuman/data/targets/macrodetails/caucasian-male-young.target). Only the "body" group is used,
# so the helper-genital proxy, the eyes and all clothing/hair helpers are dropped.
#
# Reproduce (Blender 5.3):
#   R=https://raw.githubusercontent.com/makehumancommunity/makehuman/master/makehuman/data
#   curl -sfLO $R/3dobjs/base.obj; curl -sfLO $R/targets/macrodetails/caucasian-male-young.target
#   blender -b --factory-startup --python tools/blender/build_body.py -- <dir with those files> "$(cat tools/blender/body_params.json)" out.glb
# Optional "organs": a GLB to import and fit the body around (used during fitting); omitted for human_body.glb.
import bpy, bmesh, sys, math, json, numpy as np, mathutils
a=sys.argv[sys.argv.index("--")+1:]; D=a[0]; P=json.loads(a[1]); OUT=a[2]
V=[];F=[];grp=None;G={}
for line in open(D+"/base.obj"):
    if line.startswith("v "): V.append([float(x) for x in line.split()[1:4]])
    elif line.startswith("g "): grp=line.split()[1]
    elif line.startswith("f "):
        F.append([int(t.split("/")[0])-1 for t in line.split()[1:]]); G.setdefault(grp,[]).append(len(F)-1)
V=np.array(V)
for tf,w in P["targets"].items():
    for line in open(D+"/"+tf):
        if line[:1].isdigit():
            i,dx,dy,dz=line.split(); V[int(i)]+=w*np.array([float(dx),float(dy),float(dz)])
J=lambda g: V[list({v for i in G["joint-"+g] for v in F[i]})].mean(0)
sh=J("l-shoulder"); el=J("l-elbow")
# lower the arms from the A-pose: rotate about the shoulder, blended in near the armpit
ang=math.radians(P.get("arm_lower",0))
if ang:
    for side in (1,-1):
        s=sh*[side,1,1]; e=el*[side,1,1]; d=(e-s)[:2]; d/=np.linalg.norm(d)
        p=V[:13380,:2]-s[:2]; t=p@d; perp=np.abs(p[:,0]*d[1]-p[:,1]*d[0])
        lat=(V[:13380,0]*side)
        u=np.clip((lat-P["arm_x0"])/P["arm_blend"],0,1); w=u*u*(3-2*u)
        w*=((V[:13380,1] < s[1]+0.6) | (lat > abs(s[0])+0.2)) & (perp < 1.3)
        th=-side*ang*w; c,sn=np.cos(th),np.sin(th)
        x=p[:,0]*c-p[:,1]*sn; y=p[:,0]*sn+p[:,1]*c
        V[:13380,0]=np.where(w>0,x+s[0],V[:13380,0]); V[:13380,1]=np.where(w>0,y+s[1],V[:13380,1])
body=[F[i] for i in G["body"]]
# MakeHuman Y-up, +Z front, decimetres -> Blender Z-up, -Y front
s=P["scale"]; head=J("head")
Bv=np.stack([V[:,0],-V[:,2],V[:,1]],1)*s
Bv+= np.array([0,P["dy"],P["head_z"]])-np.array([0,-head[2],head[1]])*s
if P.get("height_m"):  # standalone body: feet on the floor (y = 0), real height in metres
    lo=Bv[:13380,2].min(); Bv=(Bv-np.array([0,0,lo]))*(P["height_m"]/(Bv[:13380,2].max()-lo))
# regions by original MakeHuman coordinates (before the arm rotation the arms are clear of the trunk)
def region(face):
    c=V[face].mean(0)
    if c[1] < P["leg_y"]: return "gross"
    if abs(c[0]) > P["arm_x"] and c[1] < sh[1]+0.3: return "fine"
    if P["neck_lo"] < c[1] < P["neck_hi"] and abs(c[0]) < P["neck_x"]: return "neck"
    return "trunk"
bpy.ops.wm.read_factory_settings(use_empty=True)
if P.get("organs"): bpy.ops.import_scene.gltf(filepath=P["organs"])
for o in [o for o in bpy.data.objects if o.name.startswith("Skin")]: bpy.data.objects.remove(o)  # rebuild is idempotent
full=bpy.data.meshes.new("Skin"); used=sorted({v for f in body for v in f}); remap={v:i for i,v in enumerate(used)}
full.from_pydata([tuple(Bv[v]) for v in used],[],[[remap[v] for v in f] for f in body]); full.update()
# One skin mesh; COLOR_0 holds soft region weights (R fine motor = arms, G gross motor = legs, B neck),
# so the app can tint regions without seams.
KEYS={"fine":0,"gross":1,"neck":2}
W=np.zeros((len(used),3)); cnt=np.zeros(len(used))
for f in body:
    r=region(f)
    for v in f:
        cnt[remap[v]]+=1
        if r in KEYS: W[remap[v],KEYS[r]]+=1
W/=cnt[:,None]
nbr=[set() for _ in used]
for f in body:
    ids=[remap[v] for v in f]
    for i in ids: nbr[i].update(ids)
for _ in range(P.get("blur",4)):
    W=np.array([W[list(n)].mean(0) for n in nbr])
full.shade_smooth()
col=full.color_attributes.new("Col","FLOAT_COLOR","POINT")
for i,w in enumerate(W): col.data[i].color=(w[0],w[1],w[2],1.0)
full.color_attributes.active_color=col
ob=bpy.data.objects.new("Skin",full); bpy.context.scene.collection.objects.link(ob)
print("WEIGHTS",W.sum(0).round(1))
print("BBOX",Bv[used].min(0).round(3),Bv[used].max(0).round(3))
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True, export_yup=True, export_materials='NONE', export_normals=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False)
