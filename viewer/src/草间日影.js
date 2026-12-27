// 只保留贴近土层的投影。草叶和砂粒沿真实日光方向投到倾斜的俯视深度图里。
// 主光的第二级阴影覆盖 48 米，无法稳定解析不足 5 毫米宽的叶片。
import * as T from 'three'

export const bladeUniforms={
 rqStemDepth:{value:null},
 rqStemCamera:{value:new T.Matrix4()},
 rqStemScale:{value:new T.Vector4()}
}

// 用顶视相机保留每个采样点的世界高度。投影的 X、Z 分量随高度倾斜，
// 同一条日光射线对应同一纹素。低角度也不压缩投影在坡地上的分辨率。
export function fitSunPrint(cam,x,z,width,dir){
 const slopeX=dir.x/dir.y,slopeZ=dir.z/dir.y
 const eye=1.44,pivot=.108
 cam.left=cam.bottom=-width*.5;cam.right=cam.top=width*.5
 cam.position.set(x+slopeX*(eye-pivot),eye,z+slopeZ*(eye-pivot))
 cam.rotation.set(-Math.PI*.5,0,0);cam.updateMatrixWorld(true)
 cam.updateProjectionMatrix()
 const m=cam.projectionMatrix.elements
 m[8]=-slopeX*2/width;m[9]=slopeZ*2/width
 cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
}

export function undergrowthShadow(renderer,root,patches,lights){
 const projection=new T.OrthographicCamera(-1,1,1,-1,.04,1.84)
 const layer=new T.Scene(),casters=[],copies=new WeakMap()
 const mask=new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false,depthWrite:true})
 mask.name='林下 · 只写草叶与砂砾的深度'
 const grid=patches.spacing,extent=bladeUniforms.rqStemScale.value
 const maxSize=Math.min(renderer.capabilities.maxTextureSize,renderer.getContext().getParameter(renderer.getContext().MAX_RENDERBUFFER_SIZE))
 const info={active:false,size:0,meshes:0,mm:0,updates:0}
 root.updateMatrixWorld(true)
 root.traverse(o=>{
  if(!o.isMesh||!o.material?.name?.includes('林下草叶'))return
  const proxy=o.clone(false)
  proxy.material=mask;proxy.matrixAutoUpdate=false
  proxy.matrix.copy(o.matrixWorld)
  // 长条形的分车带分布在许多区域。包围盒能排除远处不相交的整段。
  const b=new T.Box3().setFromObject(o)
  casters.push({proxy,b})
 })
 let rt=null,token=''
 function stop(){
  extent.set(0,0,0,0)
  info.active=false;info.meshes=0;info.mm=0;info.size=0
  if(rt){
   rt.dispose();rt=null;bladeUniforms.rqStemDepth.value=null
   layer.clear();token=''
  }
  return info
 }
 return function update(camera,q){
  const dir=lights.sunVector,ratio=lights.sunSlope()
  if(!camera.isPerspectiveCamera||!patches.parts.size||dir.y<=.1||maxSize<768)return stop()
  const p=camera.position
  const ix=Math.floor(p.x/grid),iz=Math.floor(p.z/grid)
  const width=[5,7,9][q]*grid,n=Math.min(maxSize,[1024,2048,3072][q])
  const blur=ratio/Math.pow(dir.y,1.5)
  const key=[ix,iz,q,dir.x,dir.y,dir.z,patches.plants?.revision||0].join('/')
  extent.set(1/n,width/n,projection.far-projection.near,blur)
  if(token===key)return info
  if(!rt||rt.width!==n){
   if(rt)rt.dispose()
   const depth=new T.DepthTexture(n,n,T.UnsignedIntType)
   depth.minFilter=depth.magFilter=T.NearestFilter
   depth.name='林下 · 叶片与土粒投影'
   rt=new T.WebGLRenderTarget(n,n,{format:T.RedFormat,depthTexture:depth,
     type:T.UnsignedByteType,minFilter:T.NearestFilter,magFilter:T.NearestFilter,generateMipmaps:false})
   bladeUniforms.rqStemDepth.value=depth
  }
  const x=(ix+.5)*grid,z=(iz+.5)*grid
  fitSunPrint(projection,x,z,width,dir)
  bladeUniforms.rqStemCamera.value.multiplyMatrices(projection.projectionMatrix,projection.matrixWorldInverse)
  layer.clear()
  const pad=.5*width+.53/dir.y
  for(const {proxy,b} of casters){
   if(b.max.x<x-pad||b.min.x>x+pad||b.max.z<z-pad||b.min.z>z+pad)continue
   layer.add(proxy)
  }
  if(patches.plants)for(const original of patches.plants.active){
   let proxy=copies.get(original)
   if(!proxy){
    proxy=new T.InstancedMesh(original.geometry,mask,0)
    proxy.instanceMatrix=original.instanceMatrix
    proxy.frustumCulled=false
    copies.set(original,proxy)
   }
   proxy.count=original.count;layer.add(proxy)
  }
  // 松土和折叶沿用相机所在小区的原始三角形。边缘收缩区在接收端逐渐淡出。
  for(const part of patches.parts.values()){
   const proxy=new T.Mesh(part.geometry,mask);proxy.matrixAutoUpdate=false
   layer.add(proxy)
  }
  const previous=renderer.getRenderTarget(),active=renderer.shadowMap.enabled
  renderer.shadowMap.enabled=false
  try{
   renderer.setRenderTarget(rt)
   renderer.render(layer,projection)
  }finally{
   renderer.setRenderTarget(previous);renderer.shadowMap.enabled=active
  }
  token=key
  Object.assign(info,{active:true,size:n,meshes:layer.children.length,mm:Math.round(width*1e6/n)/1000,updates:info.updates+1})
  return info
 }
}
