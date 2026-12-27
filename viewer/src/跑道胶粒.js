// 西直道起跑区。每条分道取五列，压线的一列使用更密的小粒原型。
import * as T from 'three'

const left=-97.5,start=66.52,end=84.55,rows=74,dx=1.22/5,dz=(end-start)/rows
const limits=[110000,390000,880000],distances=[2.85,3.52,3.96]
const rubber=[0xa14b45,0x954440,0xaa5550,0xba5f54,0x92423d,0x873938].map(c=>new T.Color(c))
const paint=[0xe2dbcc,0xcbbbad,0xe3dbcc,0xdfd3c0].map(c=>new T.Color(c))
const vertex=`
  // 整粒环绕平移，格子之间没有重复接缝，格内各面共用同一落点。
  vec2 extent=vec2(${dx},${dz});
  vec2 foot=mod(rqRoot.xy+rqShift,extent)-.5*extent;
  vec2 point=(instanceMatrix*vec4(foot.x,0.,foot.y,1.)).xz;
  float d=length(cameraPosition-vec3(point.x,.068,point.y));
  float fade=smoothstep(.79*rqReach,rqReach,d);
  float lane=mod(-97.5-point.x,1.22);
  float line=1.-step(.041+.0036*(rqRoot.w-.5),min(lane,1.22-lane));
  // 各道的旧短线在 z=75.805，漆面比纵向线高约 0.034 毫米。
  float mark=(1.-step(.045,abs(point.y-75.805)))*(1.-step(.215,abs(lane-.615)));
  float dye=max(line,mark)*(1.-step(.945,rqRoot.z));
  vColor.rgb=mix(vColor.rgb,rqPowder,dye);
  transformed.xz=foot+(position.xz-rqRoot.xy)*(1.-fade);
  transformed.y+=.068+.000263*line+.000297*mark-.00145*fade;
`

function prototype(stripe){
 let seed=stripe?31619:73871
 const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
 const pos=[],tint=[],root=[],powder=[],ix=[]
 for(let i=0;i<(stripe?274:149);i++){
  const x=(rand()-.5)*dx,z=(rand()-.5)*dz
  const large=!stripe&&rand()<.161
  const r=stripe?.000481+.000919*rand()**1.5:large?.000504+.00119*rand():.000392+.00106*rand()**1.75
  const top=r*(.265+.246*rand()),base=-.00028-.297*r
  const angle=2*Math.PI*rand(),ca=Math.cos(angle),sa=Math.sin(angle)
  const skew=.61+.53*rand(),wall=.527+.196*rand()
  const c=rubber[Math.floor(rand()*rubber.length)],w=paint[Math.floor(rand()*paint.length)]
  const strength=.676+.527*rand(),chip=rand(),edge=rand(),offset=pos.length/3
  function dot(u,y,v){
   const k=strength*(y<0?.65:.96+.08*rand())
   pos.push(x+u*ca-v*sa,y,z-u*sa-v*ca)
   root.push(x,z,chip,edge)
   tint.push(k*c.r,k*c.g,k*c.b);powder.push(k*w.r,k*w.g,k*w.b)
  }
  // 与 stadium.py 一致，底圈与冠圈共用五条径向，钝顶略偏心。
  for(let j=0;j<5;j++){
   const a=(j+.146*rand()-.073)*Math.PI*2/5,rad=r*(.879+.223*rand())
   const u=rad*Math.cos(a),v=rad*Math.sin(a)*skew,shrink=wall*(.956+.079*rand())
   dot(u,base,v);dot(u*shrink,top*(.645+.28*rand()),v*shrink)
   const b=offset+j*2,next=offset+(j+1)%5*2
   ix.push(b,next,next+1,b,next+1,b+1,b+1,next+1,offset+10)
  }
  dot(.116*r,top,0)
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.setAttribute('color',new T.Float32BufferAttribute(tint,3))
 g.setAttribute('rqRoot',new T.Float32BufferAttribute(root,4))
 g.setAttribute('rqPowder',new T.Float32BufferAttribute(powder,3))
 g.setIndex(ix);g.computeVertexNormals()
 return g
}

export function trackGrains(scene,lights){
 const reach={value:1},frustum=new T.Frustum(),matrix=new T.Matrix4(),box=new T.Box3()
 const grids=[],cells=[]
 function create(){
  const m=new T.MeshStandardMaterial({roughness:.674,flatShading:true,vertexColors:true})
  lights?.prepare(m)
  const before=m.onBeforeCompile
  m.onBeforeCompile=(s,renderer)=>{
   before.call(m,s,renderer)
   s.uniforms.rqReach=reach
   s.vertexShader='attribute vec2 rqShift;attribute vec4 rqRoot;attribute vec3 rqPowder;uniform float rqReach;\n'+
    s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+vertex)
  }
  m.customProgramCacheKey=()=> 'south-track-epdm-1'
  for(const stripe of [false,true]){
   const g=prototype(stripe),capacity=Math.floor(limits[2]/(g.index.count/3))
   g.setAttribute('rqShift',new T.InstancedBufferAttribute(new Float32Array(capacity*2),2).setUsage(T.DynamicDrawUsage))
   const o=new T.InstancedMesh(g,m,capacity)
   o.name=stripe?'起跑区 · 线缘细胶粒':'起跑区 · EPDM 胶粒'
   o.instanceMatrix.setUsage(T.DynamicDrawUsage)
   o.frustumCulled=false;o.receiveShadow=true;o.castShadow=false
   grids.push(o);scene.add(o)
  }
 }
 return function update(camera,quality){
  for(const g of grids){g.count=0;g.visible=false}
  const p=camera.position,r=distances[quality]??distances[1]
  if(!camera.isPerspectiveCamera||p.y<=.068||p.y-.068>=r||
     p.x<left-9.76-dx/2-r||p.x>left+dx/2+r||p.z<start-r||p.z>end+r)return 0
  camera.updateWorldMatrix(true,false)
  frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  cells.length=0
  const xmax=Math.min(40,Math.floor((left-p.x+r)/dx+.5)),zmax=Math.min(rows-1,Math.floor((p.z+r-start)/dz))
  for(let i=Math.max(0,Math.ceil((left-p.x-r)/dx-.5));i<=xmax;i++){
   const x=left-i*dx
   for(let j=Math.max(0,Math.floor((p.z-r-start)/dz));j<=zmax;j++){
    const z=start+(j+.5)*dz
    box.min.set(x-dx/2-.002,.067,z-dz/2-.002);box.max.set(x+dx/2+.002,.0693,z+dz/2+.002)
    if(!frustum.intersectsBox(box))continue
    const d=box.distanceToPoint(p)
    if(d<r)cells.push({x,z,d,i,j})
   }
  }
  if(!cells.length)return 0
  if(!grids.length)create()
  // 用第一个未绘制格子的最近距离作淡出边界，俯视和超宽画幅也不超预算。
  cells.sort((a,b)=>a.d-b.d)
  let n=0,budget=limits[quality]??limits[1]
  reach.value=r
  for(const {x,z,d,i,j} of cells){
   const g=grids[i%5===0?1:0]
   budget-=g.geometry.index.count/3
   if(budget<0){reach.value=d;break}
   let h=Math.imul(i+1,749796405)^Math.imul(j+1,2891336453)
   h=Math.imul(h^(h>>>16),0x7feb352d)
   h=Math.imul(h^(h>>>15),0x846ca68b);h^=h>>>16
   matrix.makeRotationY((h&1)*Math.PI).setPosition(x,0,z)
   g.setMatrixAt(g.count,matrix)
   g.geometry.attributes.rqShift.setXY(g.count,dx*((h>>>1)&32767)/32768,dz*(h>>>16)/65536)
   g.count++;n++
  }
  for(const g of grids)if(g.count){
   g.visible=true;g.instanceMatrix.needsUpdate=true;g.geometry.attributes.rqShift.needsUpdate=true
  }
  return n
 }
}
