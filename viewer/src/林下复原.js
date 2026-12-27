// 从 Cycles 的细叶、酢浆草与车前草网格取样。原型、物件变换和颜色都来自本地工程。
// 简化版 GLB 原本就可独立使用。网页只替换已有精细原型的地段，其他草叶仍按轻量版绘制。
import * as T from 'three'
import nativePlants from '../textures/林下原型.json'
import {sampleBed} from './土层细节.js'

const mm=nativePlants.unit
function read(src){
 let bytes
 if(Uint8Array.fromBase64)bytes=Uint8Array.fromBase64(src.points)
 else{
  const b=atob(src.points)
  bytes=new Uint8Array(b.length)
  for(let j=0;j<b.length;j++)bytes[j]=b.charCodeAt(j)
 }
 const point=new Int16Array(bytes.buffer,bytes.byteOffset,bytes.length/2)
 return point
}
const rootsXZ=(p,i)=>[p[i]*mm,p[i+2]*mm,-p[i+1]*mm]

function prepareGroup(src){
 const map=read(src),fine=src.kind==='细叶',roots=[]
 const sections=src.leaves.map(([m,c,age])=>{
  const [t,d]=src.sections[m]
  return {t,d,m,c,age}
 })
 let first=0
 for(const item of sections){
  item.first=first
  if(fine)roots.push(rootsXZ(map,first+3))
  first+=item.d.length*item.m*3
 }
 if(map.length!==first)throw Error('林下植物原型截面数据不完整')
 for(const s of src.stems)if(s[3]<0)roots.push([s[1],s[3],-s[2]])
 return {src,sections,map,fine,roots,instances:[],levels:[]}
}

// 把原株中心放回轻量土面的同一块三角形，逐个检查草丛根茎。长出边缘的叶尖保留，
// 根系超出花池时只在水平面内向植株中心收拢，不把细茎截断。
function anchor(group,b,plant,contacts,stats){
 const [x,y,z,w,d,h,r]=plant
 const u=Math.cos(r),v=Math.sin(r),m=new T.Matrix4()
 const altitude=b.sample(x,-y)[0]
 let scale=1,base=altitude-.002,drop=0
 for(const [px,,pz] of group.roots){
  const a=px*w*u+pz*d*v,c=pz*d*u-px*w*v
  if(Math.abs(a)>1.e-7)scale=Math.min(scale,((a>0?b.xmax-.001:b.xmin+.001)-x)/a)
  if(Math.abs(c)>1.e-7)scale=Math.min(scale,((c>0?b.zmax-.001:b.zmin+.001)+y)/c)
 }
 if(scale<1)stats.根部横向收拢++
 if(!(scale>0))throw Error('林下根部越过收边')
 m.makeRotationY(r).scale({x:w*scale,y:h,z:d*scale}).setPosition(x,base,-y)
 const seed=new T.Vector3()
 for(const pos of group.roots){
  seed.fromArray(pos).applyMatrix4(m)
  const gy=b.sample(seed.x,seed.z)
  if(!gy)throw Error('草茎落在土层之外')
  drop=Math.max(drop,seed.y-gy[0]+.00024)
  // 密集草丛的相邻茎在约 6 mm 的土面小格内共用一处根际遮蔽。
  const key=(Math.floor(seed.x*160)*8192+Math.floor(seed.z*160))
  if(!contacts.has(key))contacts.set(key,[seed.x,seed.z,group.fine?.0104:.015])
  stats.根茎取样++
 }
 m.elements[13]-=drop
 if(drop>0)stats.贴坡下移++
 stats.最大贴坡下移毫米=Math.max(stats.最大贴坡下移毫米,Math.round(drop*1.e4)/10)
 const mix=Math.sin(x*732.58+y*121.71+r*53.2)*3316.5,t=mix-Math.floor(mix)
 return {m,original:plant,x,z:-y,y:m.elements[13],order:t,
  tint:new T.Color(.809+t*.348,.852+t*.268,.882+t*.192)}
}

// 片叶沿长度方向保留原有弧度，按观察距离减少横截面。所有档位都有相同的根和梢。
function replica(batch,level,modest){
 const {src,sections,map,fine}=batch,near=level===2,far=level===0
 const xyz=[],color=[],leaf=[],idx=[]
 let kept=0
 function emit(x,y,z,dye,brightness,t=0,v=0,k=0){
  xyz.push(x,y,z)
  const co=nativePlants.colors[dye]
  for(const a of co)color.push(Math.min(255,Math.round(a*brightness*255)))
  leaf.push(Math.round(255*t),Math.round(127.5*(1+v)),k)
 }
 for(let l=0;l<sections.length;l++){
  const {t,d,m,c,age,first}=sections[l]
  const chance=((Math.imul(1807+l,2654435761)>>>8)&1023)/1024
  if(fine&&chance>=(far?(modest?.12:.206):near?(modest?.775:1):(modest?.37:.631)))continue
  if(!fine&&far&&chance>(modest?.45:.74))continue
  kept++
  const rows=fine?(near?(modest?4:6):far?2:3):(near?(modest?7:10):far?4:6)
  const cols=fine?(near&&!modest?[0,1,2]:[0,2]):(near&&!modest?[0,2,4,6,8]:[0,4,8])
  const base=xyz.length/3,span=cols.length
  const key=fine?21+Math.round(age*.297):128+Math.round(age*.104)
  for(let j=0;j<rows;j++){
   const i=Math.round((m-1)*j/(rows-1))
   // 草尖宽度小于两格坐标精度。窄叶收束到原始中脉尖点，不在尖端叠三个顶点。
   if(fine&&j===rows-1){
    const at=xyz.length/3,k=first+3*(i*d.length+1)
    emit(map[k]*mm,map[k+2]*mm,-map[k+1]*mm,c,.767+age*.00133,1,0,key)
    for(let b=0;b<span-1;b++)idx.push(at-span+b,at,at-span+b+1)
    continue
   }
   for(let b=0;b<span;b++){
    const s=cols[b],k=first+3*(i*d.length+s)
    const shade=(.759+age*.00129)*(.506+.515*Math.min(1,t[i]*2.88))*(1.-.092*Math.abs(d[s]))
    if(!fine&&(i===0||i===m-1)&&s!==4){
     // 宽叶的首尾截面只有几微米。沿相邻弧面补半个小弧段，保留酢浆草的中央浅凹。
     const off=(i===0?3:-3)*d.length
     const pos=u=>mm*(.837*map[k+u]+.163*map[k+u+off])
     emit(pos(0),pos(2),-pos(1),c,shade,t[i],d[s],key)
    }else emit(map[k]*mm,map[k+2]*mm,-map[k+1]*mm,c,shade,t[i],d[s],key)
    if(j&&b){
     const a=base+(j-1)*span+b-1
     idx.push(a,a+span,a+span+1,a,a+span+1,a+1)
    }
   }
  }
 }
 // 管状细茎与三小叶共用同一变换。只在近处分出穗轴上的苞片。
 const ax=new T.Vector3(),cross=new T.Vector3(),other=new T.Vector3()
 const side=near&&!modest?5:3
 if(!fine||near)for(const s of src.stems){
  const [d,x,y,z,a,b,h,r1,r2]=s
  const base=xyz.length/3
  ax.set(a-x,h-z,y-b).normalize()
  cross.set(0,0,1);if(Math.abs(ax.z)>.9)cross.set(1,0,0)
  cross.cross(ax).normalize();other.crossVectors(ax,cross)
  for(let q=0;q<2;q++)for(let i=0;i<side;i++){
   const ang=i*Math.PI*2/side,c=Math.cos(ang)*(q?r2:r1),v=Math.sin(ang)*(q?r2:r1)
   emit((q?a:x)+cross.x*c+other.x*v,(q?h:z)+cross.y*c+other.y*v,
    -(q?b:y)+cross.z*c+other.z*v,d,q?.86:.493)
   if(!q){
    const u=base+i,w=base+(i+1)%side
    idx.push(u,w,w+side,u,w+side,u+side)
   }
  }
 }
 const g=new T.BufferGeometry()
 g.name=src.name+' / '+level
 g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
 g.setAttribute('color',new T.Uint8BufferAttribute(color,3,true))
 g.setAttribute('leafCoord',new T.Uint8BufferAttribute(leaf,3,true))
 g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere()
 g.userData.blades=kept
 return g
}

// 删去这一地段内替代用的宽叶和窄叶索引。按整片叶的根位置选择，避免切断顶点。
function trim(root,stats,beds){
 const seen=new Set()
 root.traverse(o=>{
  const g=o.geometry
  if(!o.isMesh||!o.material?.name?.includes('林下草叶')||seen.has(g))return
  seen.add(g)
  const pts=g.getAttribute('position'),leaf=g.getAttribute('leafCoord')?.array
  if(!leaf||!g.index)return
  const n=pts.count,inside=new Uint8Array(n)
  let take=false,removed=0
  for(let i=0;i<n;i++){
   const j=3*i,k=leaf[j+2]
   if(!leaf[j]&&leaf[j+1]!==255&&k){
    const x=pts.getX(i),z=pts.getZ(i)
    const region=x> -99&&x< -73&&Math.abs(z)<14
    const longBed=k>120&&x> -142&&x< -30&&Math.abs(z)<1.5
    take=(region||longBed)&&beds.some(b=>x>=b.xmin&&x<=b.xmax&&z>=b.zmin&&z<=b.zmax)
    if(take)removed++
   }
   if(take){inside[i]=1;leaf[j+2]=0}
  }
  if(!removed)return
  const idx=g.index.array,out=idx.slice()
  let used=0
  for(let i=0;i<idx.length;i+=3){
   const k=inside[idx[i]]+inside[idx[i+1]]+inside[idx[i+2]]
   if(k){
    if(k!==3)throw Error('林下草叶的三角面跨越根系分界')
    continue
   }
   out[used++]=idx[i];out[used++]=idx[i+1];out[used++]=idx[i+2]
  }
  stats.替换简模叶片+=removed
  g.setIndex(new T.BufferAttribute(out.slice(0,used),1))
 })
}

export function nativeUnderstory(scene,root,lights,modest){
 const beds=[]
 root.traverse(o=>{
  if(o.isMesh&&/沃土 · 轻量版(草垫|覆土)/.test(o.material?.name||'')){
   const b=sampleBed(o.geometry)
   if(b)beds.push(b)
  }
 })
 const stats={原型:0,植株:0,根茎取样:0,根部横向收拢:0,贴坡下移:0,最大贴坡下移毫米:0,替换简模叶片:0,根际点:0}
 const groups=[],contacts=new Map(),active=[]
 const mat=new T.MeshStandardMaterial({name:'植被 · 林下草叶（原型）',roughness:.589,vertexColors:true,side:T.DoubleSide})
 lights.prepare(mat)
 for(const src of nativePlants.groups){
  const group=prepareGroup(src)
  for(const plant of src.plants){
   const [x,y]=plant
   const b=beds.find(b=>x>b.xmin&&x<b.xmax&&-y>b.zmin&&-y<b.zmax)
   if(!b)throw Error('未找到林下原株所在土层 '+x+' / '+y)
   group.instances.push(anchor(group,b,plant,contacts,stats))
   stats.植株++
  }
  groups.push(group);stats.原型++
 }
 stats.根际点=contacts.size
 trim(root,stats,beds)
 let token=''
 function make(group,level){
  const g=replica(group,level,modest)
  const part=new T.InstancedMesh(g,mat,group.instances.length)
  part.name=g.name;part.count=0;part.receiveShadow=true;part.castShadow=false
  part.instanceMatrix.setUsage(T.DynamicDrawUsage)
  part.visible=false;part.matrixAutoUpdate=false
  scene.add(part)
  group.levels[level]=part
  return part
 }
 let info={plants:0,leaves:0,faces:0,near:0,update:0}
 function update(camera,q){
  const p=camera.position
  const here=[Math.floor(p.x/.84),Math.floor(p.z/.84),Math.floor(p.y/.84)]
  const key=camera.isPerspectiveCamera&&p.y<29&&p.x> -174&&p.x<2&&Math.abs(p.z)<48?[...here,q].join('/'):''
  if(token===key)return info
  token=key
  const ax=(here[0]+.5)*.84,az=(here[1]+.5)*.84,ay=(here[2]+.5)*.84
  info={plants:0,leaves:0,faces:0,near:0,update:info.update+1}
  active.length=0
  const range=[1.84,2.74,3.74][q],middle=[4.15,6.08,8.38][q],end=[10.8,18.1,26.2][q]
  for(const group of groups){
   for(const o of group.levels)if(o){o.count=0;o.visible=false}
   if(!key)continue
   for(const stem of group.instances){
    const d=Math.hypot(stem.x-ax,stem.z-az,stem.y-ay)
    const roll=1.+.232*(stem.order-.5)
    if(d>end*roll)continue
    const level=d<=range*roll?2:d<=middle*roll?1:0
    const m=group.levels[level]||make(group,level)
    m.setMatrixAt(m.count,stem.m);m.setColorAt(m.count,stem.tint);m.count++
   }
   for(const [i,part] of group.levels.entries())if(part?.count){
    part.visible=true;part.instanceColor.needsUpdate=part.instanceMatrix.needsUpdate=true
    part.computeBoundingSphere()
    info.plants+=part.count
    info.leaves+=part.count*part.geometry.userData.blades
    info.faces+=part.count*part.geometry.index.count/3
    if(i>0){active.push(part);info.near+=part.count}
   }
  }
  return info
 }
 return {update,stats,contacts,groups,active,get revision(){return info.update}}
}
