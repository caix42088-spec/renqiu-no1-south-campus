// 局部遮蔽由草叶基部、碎石和枯叶的实际落点生成，和覆盖全校的树影贴图分开。
// 相机移动时按整格平移原点。世界坐标对应固定纹素，避免贴地慢走时暗边游移。
import * as T from 'three'

function data(size){
 const tex=new T.DataTexture(new Uint8Array(size*size),size,size,T.RedFormat,T.UnsignedByteType)
 tex.minFilter=tex.magFilter=T.LinearFilter
 tex.generateMipmaps=false
 tex.name='草根及松土 · 局部遮蔽'
 tex.needsUpdate=true
 return tex
}
export const contactUniforms={
 rqFoot:{value:data(1)},
 rqBox:{value:new T.Vector3(0,0,0)},
 rqViewer:{value:new T.Vector3()},
 rqReach:{value:0}
}
export function groundContacts(root,grid,native){
 const field=contactUniforms.rqFoot,bounds=contactUniforms.rqBox.value
 const patches=new Map()
 const batch=new T.Matrix4(),world=new T.Matrix4(),v=new T.Vector3()
 root.updateMatrixWorld(true)
 let total=0
 // 索引的是草茎与叶柄的起点。GLB 的实例变换也要计入，不能按同一个原型位置压暗。
 root.traverse(o=>{
  if(!o.isMesh||!/林下草叶/.test(o.material?.name||''))return
  const leaf=o.geometry.getAttribute('leafCoord')
  if(!leaf)return
  const pts=o.geometry.getAttribute('position'),roots=[]
  for(let i=0;i<leaf.count;i++){
   const k=i*3
   if(leaf.array[k]===0&&leaf.array[k+1]!==255&&leaf.array[k+2]>0)roots.push(i)
  }
  for(let j=0;j<(o.isInstancedMesh?o.count:1);j++){
   if(o.isInstancedMesh){o.getMatrixAt(j,batch);world.multiplyMatrices(o.matrixWorld,batch)}
   else world.copy(o.matrixWorld)
   for(const i of roots){
    const rosette=leaf.array[i*3+1]===128
    v.fromBufferAttribute(pts,i)
    if(!rosette&&i+1<pts.count){
     v.x=(v.x+pts.getX(i+1))*.5;v.z=(v.z+pts.getZ(i+1))*.5
    }
    v.applyMatrix4(world)
    const key=Math.floor(v.x/grid)+'/'+Math.floor(v.z/grid)
    let tile=patches.get(key)
    if(!tile){tile=[];patches.set(key,tile)}
    tile.push(v.x,v.z,rosette?.030:.014,rosette?.030:.014,1,0,rosette?.272:.315)
    total++
   }
  }
 })
 if(native){
  for(const [x,z,r] of native.contacts.values()){
   const key=Math.floor(x/grid)+'/'+Math.floor(z/grid)
   let tile=patches.get(key)
   if(!tile){tile=[];patches.set(key,tile)}
   tile.push(x,z,r,r,1,0,.341)
   total++
  }
  native.contacts.clear()
 }
 let marks=0
 function refresh(cx,cz,q,pool){
  marks=0
  if(!pool.size){bounds.z=0;return}
  const radius=[2,4,5][q],cells=radius*2+1,sub=[148,192,184][q],size=sub*cells
  if(field.value.image.width!==size){field.value.dispose();field.value=data(size)}
  const x0=(cx-radius)*grid,z0=(cz-radius)*grid
  const gain=sub/grid,buf=field.value.image.data
  bounds.set(x0,z0,1/(grid*cells));buf.fill(0)
  // 保存各足印的最大覆盖，避免草簇重叠时压成一团黑。小于纹素的石子按面积降权。
  function paint(a){
   if(!a)return
   for(let k=0;k<a.length;k+=7){
    const x=(a[k]-x0)*gain-.5,z=(a[k+1]-z0)*gain-.5
    const u=a[k+4],v=a[k+5],rx=a[k+2]*gain,rz=a[k+3]*gain
    const width=rx+.47,depth=rz+.47
    const radius=Math.max(width,depth),alpha=a[k+6]*Math.min(1.0,rx*rz*.8)*255
    const left=Math.max(0,Math.ceil(x-radius)),right=Math.min(size-1,Math.floor(x+radius))
    const top=Math.max(0,Math.ceil(z-radius)),bottom=Math.min(size-1,Math.floor(z+radius))
    if(right<left||bottom<top)continue
    ++marks
    for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++){
     const dx=i-x,dz=j-z,du=(dx*u+dz*v)/width,dv=(-dx*v+dz*u)/depth,r2=du*du+dv*dv
     if(r2>=1.)continue
     const value=alpha*(1.-r2)*(1.-r2)
     const n=j*size+i
     if(value>buf[n])buf[n]=Math.round(value)
    }
   }
  }
  for(let i=cx-radius;i<=cx+radius;i++)for(let j=cz-radius;j<=cz+radius;j++)paint(patches.get(i+'/'+j))
  for(const part of pool.values())paint(part.userData.footprints)
  field.value.needsUpdate=true
 }
 return {refresh,total,get marks(){return marks},get field(){return field.value.image}}
}
