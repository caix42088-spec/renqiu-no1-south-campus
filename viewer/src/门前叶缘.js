import * as T from 'three'

// 在 leafCoordinates 之后、place 之前调用。只识别 garden_patch 的五点扇面。
const names=['金叶女贞','门左绿篱','门右绿篱']
const fan=[0,1,2,0,2,3,0,3,4]
const zoom=2.46
function matches(g){
 const p=g.attributes.position,c=g.attributes.color,idx=g.index?.array
 if(!idx||!p?.count||p.count%5||idx.length!==p.count/5*9||
    p.itemSize!==3||p.isInterleavedBufferAttribute||!(p.array instanceof Float32Array)||
    c?.count!==p.count||c.itemSize!==4||!c.normalized||c.isInterleavedBufferAttribute||!(c.array instanceof Uint8Array))return false
 for(let i=0;i<idx.length;i++)if(idx[i]!==5*Math.floor(i/9)+fan[i%9])return false
 return true
}

function rebuild(src,id,modest,stats){
 const p=src.attributes.position.array,col=src.attributes.color.array,n=p.length/15
 const rows=modest?[.19,.5,.81]:[.102,.278,.5,.713,.885]
 const size=3*rows.length+2,counts=new Uint8Array(n)
 let total=0,seed=0
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
 // 金叶女贞的叶较短，侧篱下部较暗。依色阶给向阳梢头留一点密度变化。
 for(let i=0;i<n;i++){
  seed=Math.imul(i+1+id*3301,0x9e3779b1)
  counts[i]=(modest?3:5)+Number(rand()<(id===0?.47:.08)+col[20*i+1]/440)
  total+=counts[i]
 }
 const N=total*size,pos=new Float32Array(N*3),rgba=new Uint8Array(N*4),st=new Uint8Array(N*3)
 const Index=N<=65535?Uint16Array:Uint32Array,idx=new Index(total*rows.length*12)
 const vec=()=>new T.Vector3()
 const root=vec(),left=vec(),tip=vec(),right=vec(),base=vec(),axis=vec(),side=vec(),normal=vec()
 const center=vec(),anchor=vec(),bend=vec(),dir=vec(),across=vec(),up=vec(),mid=vec(),q=vec()
 let k=0,at=0
 function tri(a,b,c){idx[at++]=a;idx[at++]=b;idx[at++]=c}
 for(let i=0;i<n;i++){
  const j=i*15,c=i*20
  root.fromArray(p,j);left.fromArray(p,j+3);tip.fromArray(p,j+6)
  right.fromArray(p,j+9);base.fromArray(p,j+12)
  axis.subVectors(tip,root);side.subVectors(base,left).normalize()
  normal.crossVectors(axis,side).normalize()
  const length=axis.length()
  if(!(length>.09&&length<.48&&normal.y>.05))return null
  // 原 blade 的近截面为 .27d+.75k+.83w，远截面为 .676d+k-w。
  // 补回被抽掉的远侧叶缘与中脊，七点均值即导出时的缩放中心。
  const lift=q.subVectors(base,root).dot(normal)/.75
  const width=q.addScaledVector(axis,-.27).addScaledVector(normal,-.75*lift).length()/.83
  if(!(width>.12*length&&width<.30*length&&lift>.03*length&&lift<.16*length))return null
  center.copy(root).add(left).add(tip).add(right).add(base).addScaledVector(root,2)
   .addScaledVector(axis,.676+.52).addScaledVector(normal,lift*2.33).addScaledVector(side,-width).multiplyScalar(1/7)
  anchor.copy(root).sub(center).multiplyScalar(1/zoom).add(center)
  bend.subVectors(center,anchor).addScaledVector(axis,-.5/zoom)
  axis.normalize();side.crossVectors(normal,axis)
  seed=Math.imul(i+13+id*7927,0x85ebca6b)>>>0
  const turn=rand()<.5?-1:1
  for(let leaf=0;leaf<counts[i];leaf++){
   const start=k
   // 主叶根、尖、中心都固定。邻叶从同一短梢向两侧散开。
   const angle=leaf?(leaf*2.40+rand()*.64-.32)*turn:0
   const pitch=leaf?rand()*.96-.39:0
   dir.copy(axis).multiplyScalar(Math.cos(angle)).addScaledVector(side,Math.sin(angle))
    .multiplyScalar(Math.cos(pitch)).addScaledVector(normal,Math.sin(pitch))
   across.crossVectors(normal,dir).normalize()
   if(leaf)across.applyAxisAngle(dir,rand()*.88-.44)
   up.crossVectors(dir,across)
   const scale=leaf?(modest?1.31:.98)+rand()*.31:1
   const L=length/zoom*scale,W=width/zoom*scale*(leaf?.87+.25*rand():1)
   const rise=leaf?L*(.046+.07*rand()):0
   const twist=rand()*.35-.175,curl=rand()*.045-.014,sweep=rand()*.071-.035
   const fold=.072+.094*rand(),asym=rand()*.13-.065
   const value=.906+rand()*.178,warm=(rand()-.5)*.136
   // .47 < z < .622 走已有阔叶脉络，不重复裁切真实叶缘。
   const code=123+Math.floor(rand()*35)
   function vertex(point,t,w){
    point.toArray(pos,k*3)
    const v=value*(.939+.106*t+.044*Math.abs(w))
    rgba[k*4]=Math.round(col[c]*v*(1+warm))
    rgba[k*4+1]=Math.round(col[c+1]*v)
    rgba[k*4+2]=Math.round(col[c+2]*v*(1-warm))
    rgba[k*4+3]=col[c+3]
    st[k*3]=Math.round(t*255);st[k*3+1]=128+126*w;st[k*3+2]=code
    k++
   }
   vertex(anchor,0,0)
   for(const t of rows){
    const arc=4*t*(1-t),s=2*t-1
    const wide=W*Math.pow(arc,.679+.157*t)*(1-.085*s)
    mid.copy(anchor).addScaledVector(dir,L*t).addScaledVector(across,L*arc*s*sweep)
     .addScaledVector(up,arc*(rise+s*L*curl))
    if(!leaf)mid.addScaledVector(bend,arc)
    const a=k
    for(let w=-1;w<=1;w++){
     q.copy(mid).addScaledVector(across,wide*w*(1+w*asym))
      .addScaledVector(up,wide*w*(twist*s-w*fold))
     vertex(q,t,w)
    }
    if(a===start+1){tri(start,a,a+1);tri(start,a+1,a+2)}
    else for(let b=a;b<=a+1;b++){tri(b-3,b,b+1);tri(b-3,b+1,b-2)}
   }
   tri(k-3,k,k-2);tri(k-2,k,k-1)
   vertex(q.copy(anchor).addScaledVector(dir,L),1,0)
  }
 }
 const g=new T.BufferGeometry()
 g.name=src.name
 g.setIndex(new T.BufferAttribute(idx,1))
 g.setAttribute('position',new T.BufferAttribute(pos,3))
 g.setAttribute('color',new T.BufferAttribute(rgba,4,true))
 g.setAttribute('leafCoord',new T.BufferAttribute(st,3,true))
 g.computeVertexNormals()
 // 平滑法线量化为每顶点三字节。几何仍为单面薄片，由原双面透光着色器处理叶背。
 const packed=new Int8Array(N*3),normals=g.attributes.normal.array
 for(let i=0;i<packed.length;i++)packed[i]=Math.round(normals[i]*127)
 g.setAttribute('normal',new T.BufferAttribute(packed,3,true))
 g.computeBoundingBox();g.computeBoundingSphere()
 stats.绿篱++;stats.原叶+=n;stats.补叶+=total-n;stats.三角形+=idx.length/3
 stats.字节+=pos.byteLength+idx.byteLength+rgba.byteLength+packed.byteLength+st.byteLength
 return g
}

export function gateLeaves(root,modest=false){
 const made=new Map(),materials=new Map(),stats={绿篱:0,原叶:0,补叶:0,三角形:0,字节:0}
 root.traverse(o=>{
  if(!o.isMesh||!o.material?.name?.includes('树列与绿篱'))return
  const src=o.geometry,mat=o.material
  const id=names.findIndex(n=>o.name===n||o.userData.name===n||src.name===n+' · 修剪面')
  if(id<0||!matches(src))return
  if(!made.has(src))made.set(src,rebuild(src,id,modest,stats))
  if(!made.get(src))return
  o.geometry=made.get(src)
  // GLTFLoader 会对没有 NORMAL 的原型启用 flatShading，不能连带改动共用材质的树冠。
  if(!materials.has(mat)){
   const smooth=mat.clone()
   smooth.flatShading=false
   materials.set(mat,smooth)
  }
  o.material=materials.get(mat)
 })
 return stats
}
