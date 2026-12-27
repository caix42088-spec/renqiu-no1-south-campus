// 从 GLB 已有的线位恢复横距。只改浏览版独立的场线几何，原网格仍供基层、色块使用。
import * as T from 'three'

const films=[
 ['运动面层 · 跑道耐磨漆',.068],
 ['体 · 旧划线',.068],
 ['体 · 日晒场线',.096],
 ['运动面层 · 球场边线',.071]
]

export function filmGeometry(o){
 const style=films.find(([name])=>o.material.name===name)
 if(!style||o.material.map)return null
 const src=o.geometry
 const ind=src.getIndex(),pos=src.getAttribute('position')
 if(!ind||!pos)return null
 const level=style[1]
 const out=[],coord=[],stats={材质:style[0],原三角面:ind.count/3,带边距的原四边面:0,补分段:0,余下三角面:0}
 const emit=(v,x)=>{
  // GLB 留了近一厘米的远景深度间隔。将可回落的高度存在单独通道。
  const d=v.y-level
  const lower=level===.071?d-.00037:d-(d-.006)/15
  out.push(v.x,v.y,v.z);coord.push(x,d>.002&&d<.019?Math.max(0,lower):0)
 }
 const point=i=>new T.Vector3().fromBufferAttribute(pos,i)
 // 沿有向轮廓寻找四边面，不能把相邻三角形共用的对角线算作磨损边。
 function recover(i){
  const e=Array.from(ind.array.subarray(i,i+6))
  if(new Set(e).size!==4)return false
  const all=[[e[0],e[1]],[e[1],e[2]],[e[2],e[0]],[e[3],e[4]],[e[4],e[5]],[e[5],e[3]]]
  const edges=all.filter(([a,b])=>!all.some(([u,v])=>a===v&&b===u))
  if(edges.length!==4)return false
  const next=new Map(edges)
  const a=edges[0][0],b=next.get(a),c=next.get(b),d=next.get(c)
  if(next.get(d)!==a||new Set([a,b,c,d]).size!==4)return false
  const ring=[a,b,c,d].map(point),h=ring.map(v=>v.y)
  if(Math.max(...h)-Math.min(...h)>.0005)return false
  const pairs=ring.map((p,k)=>p.distanceTo(ring[(k+1)%4]))
  const ab=(pairs[0]+pairs[2])*.5,bc=(pairs[1]+pairs[3])*.5
  if(Math.min(ab,bc)<.002||Math.max(ab,bc)<1.25*Math.min(ab,bc))return false
  if(ab>bc)ring.push(ring.shift())
  // 长直道与侧线每两米左右补一排控制点，缓慢回落到毫米级漆层。
  const parts=Math.ceil(Math.max(ab,bc)/2.1)
  stats.带边距的原四边面++
  stats.补分段+=parts-1
  let u=ring[0],v=ring[1]
  for(let k=1;k<=parts;k++){
   const w=ring[1].clone().lerp(ring[2],k/parts)
   const r=ring[0].clone().lerp(ring[3],k/parts)
   emit(u,-1);emit(v,1);emit(w,1);emit(u,-1);emit(w,1);emit(r,-1)
   u=r;v=w
  }
  return true
 }
 for(let i=0;i<ind.count;){
  if(i+6<=ind.count&&recover(i)){i+=6;continue}
  for(let t=0;t<3;t++)emit(point(ind.getX(i++)),0)
  stats.余下三角面++
 }
 const g=new T.BufferGeometry()
 g.name=src.name+' · 漆膜'
 g.setAttribute('position',new T.Float32BufferAttribute(out,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(coord,2))
 g.computeVertexNormals()
 g.computeBoundingSphere()
 o.geometry=g
 stats.近景三角面=out.length/9
 return stats
}

export function filmEdges(scene){
 const rows=[]
 scene.traverse(o=>{
  if(!o.isMesh)return
  const q=filmGeometry(o)
  if(q)rows.push(q)
 })
 return rows
}
