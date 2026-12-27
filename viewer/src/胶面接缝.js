import * as T from 'three'

// 两种胶共用顶点。按每节的 16 个弧面顶点、两个 8 点反光凸片恢复中心，
// uv 中 U 是纵向距离，V 是横向距离。端头比内段窄 27 mm，V 加 1 标记。
function centers(p){
 if(!p||p.count!==66*32)return null
 const data=new Float32Array(p.count*2)
 let ends=0
 for(let j=0;j<p.count;j+=32){
  const width=p.getX(j+15)-p.getX(j),run=p.getZ(j)-p.getZ(j+15)
  const end=width<.23
  if(Math.abs(width-(end?.204:.258))>.0001||Math.abs(run-.332)>.0001)return null
  if(end)ends++
  const cx=p.getX(j)+width*.5,cz=p.getZ(j)-run*.5
  for(let i=j;i<j+32;i++){
   const x=p.getX(i)-cx,z=cz-p.getZ(i)
   if(Math.abs(x)>width*.5+.0001||Math.abs(z)>.1661)return null
   data[i*2]=z;data[i*2+1]=x+(end?1:0)
  }
 }
 return ends===10?new T.BufferAttribute(data,2):null
}

export function rampProfile(root){
 const cache=new Map()
 const stats={胶段:0,端头:0,表面:0}
 root.traverse(o=>{
  if(!o.isMesh||!/^五段限速橡胶与反光带/.test(o.name)||!/^(黑胶|旧反光黄)$/.test(o.material?.name))return
  const p=o.geometry?.attributes?.position
  if(!cache.has(p))cache.set(p,centers(p))
  const uv=cache.get(p)
  if(!uv)return
  o.geometry.setAttribute('uv',uv)
  const mat=o.material.clone(),amber=mat.name==='旧反光黄'
  mat.name='西门减速带 · '+mat.name
  mat.color.set(amber?0xdb9d32:0x302e2a)
  mat.metalness=0;mat.roughness=amber?.59:.69
  o.material=mat
  stats.胶段=66;stats.端头=10;stats.表面++
 })
 return stats
}
