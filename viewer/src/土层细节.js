// 近处裸土与枯叶。使用 GLB 的原始三角形插值，地块边界、盖度和含水量沿用 Blender 的值。
// 网格顶点按 x 递增、z 递减排列，间距在英雄镜头前变小，不能用世界坐标等分。
import * as T from 'three'
import {groundContacts,contactUniforms} from './土层接触.js'

export function sampleBed(g){
 const p=g.getAttribute('position'),uv=g.getAttribute('uv')
 if(!p||!uv||uv.count!==p.count)return
 let nx=1
 while(nx<p.count&&p.getZ(nx)===p.getZ(0))++nx
 const nz=p.count/nx
 if(!Number.isInteger(nz)||nx<2||nz<2||!g.index||g.index.getX(2)!==nx+1)return
 const xmin=p.getX(0),xmax=p.getX(nx-1),zmax=p.getZ(0),zmin=p.getZ(p.count-1)
 if(xmin>=xmax||zmin>=zmax)return
 const sample=(x,z)=>{
  if(x<xmin||x>xmax||z<zmin||z>zmax)return null
  let a=0,b=nx-1,c=0,d=nz-1
  while(b>a+1){const h=(a+b)>>1;if(p.getX(h)>x)b=h;else a=h}
  while(d>c+1){const h=(c+d)>>1;if(p.getZ(h*nx)<z)d=h;else c=h}
  const k=c*nx+a
  const i=(x-p.getX(k))/(p.getX(k+1)-p.getX(k)),j=(z-p.getZ(k))/(p.getZ(k+nx)-p.getZ(k))
  const u=k,v=k+(i>j?1:nx),w=k+nx+1
  const r=1-Math.max(i,j),s=Math.abs(i-j),t=Math.min(i,j)
  return [p.getY(u)*r+p.getY(v)*s+p.getY(w)*t,uv.getX(u)*r+uv.getX(v)*s+uv.getX(w)*t,uv.getY(u)*r+uv.getY(v)*s+uv.getY(w)*t]
 }
 return {xmin,xmax,zmin,zmax,sample}
}

const grid=.84
const tau=2*Math.PI
// 每个小区的种子固定，来回走时落叶、石子和松土保持原位。以米为单位。
function earthPatch(bed,ix,iz,id,quality,mat){
 const {xmin,xmax,zmin,zmax,sample}=bed
 const x0=Math.max(ix*grid,xmin+.012),x1=Math.min((ix+1)*grid,xmax-.012)
 const z0=Math.max(iz*grid,zmin+.012),z1=Math.min((iz+1)*grid,zmax-.012)
 const area=(x1-x0)*(z1-z0)
 if(x1<=x0||z1<=z0||area<.001)return
 let seed=(Math.imul(ix,0xa24baed5)^Math.imul(iz,0x9fb21c65)^Math.imul(id+257,0xd3a2646c))>>>0
 const rnd=()=>{
  let v=seed=(seed+0x6d2b79f5)>>>0
  v=Math.imul(v^v>>>15,v|1)
  v^=v+Math.imul(v^v>>>7,v|61)
  return ((v^v>>>14)>>>0)/4294967296
 }
 const pos=[],col=[],ind=[],foot=[],prints=[]
 let rx,rz,ry
 const add=(x,y,z,dye,t)=>{
  const i=pos.length/3
  pos.push(x,y,z)
  col.push(t*dye[0],t*dye[1],t*dye[2])
  foot.push(rx,ry,rz)
  return i
 }
 function grain(x,z,terrain,scale){
  // 肩部与顶点分别扰动，底环略没于地表。顺着坡面放置，低洼处更湿。
  const [y,cover,water]=terrain
  rx=x;rz=z;ry=y
  const stone=rnd()<.21,grey=stone&&rnd()<.74
  const rad=(.0018+Math.pow(rnd(),2.65)*.0123)*scale
  const h=rad*(stone?.32+.48*rnd():.35+.67*rnd()),thin=.45+.55*rnd()
  const a0=rnd()*tau,ax=Math.cos(a0),az=Math.sin(a0)
  prints.push(x,z,rad*2.48+.0019,rad*(.54+1.94*thin)+.0019,ax,az,stone?.804:.674)
  const dye=grey?[.196,.169,.141]:stone?[.249,.151,.077]:[.157,.085,.038]
  const lum=(.51+rnd()*(stone?1.46:.81))*(1.-.39*water)
  const n=rad>.006?6:4,off=rnd()*.4
  const tip=add(x+rad*(rnd()-.5)*.5,y+h,z+rad*(rnd()-.5)*.5,dye,lum*1.09)
  const start=tip+1
  for(let s=0;s<n;s++){
   const a=tau*(s+off+(rnd()-.5)*.39)/n
   const t=rad*(.824+.331*rnd()),dx=t*Math.cos(a),dz=t*Math.sin(a)*thin
   const u=dx*ax+dz*az,v=dx*az-dz*ax
   const sy=sample(x+u,z+v)?.[0]??y
   add(x+u,sy+h*(.16+.47*rnd()),z+v,dye,lum*(.59+.38*rnd()))
   add(x+u*1.06,sy-h*.54-.001,z+v*1.06,dye,lum*.19)
   const i=start+s*2,j=start+(s+1)%n*2
   ind.push(tip,i,j,i,i+1,j,j,i+1,j+1)
  }
 }
 function leaflet(x,z,terrain){
  // 微弯叶柄、收尖的叶身、翻卷和变暗的叶缘。折起的边缘用两排顶点，预留裂口。
  const [y,cover,water]=terrain
  rx=x;rz=z;ry=y
  const a=tau*rnd(),u=Math.cos(a),v=Math.sin(a),h=.014+rnd()*.022
  const w=h*(.29+.27*rnd()),sway=(rnd()-.5)*.61,tear=2+Math.floor(4*rnd())
  const hue=rnd(),dye=hue<.31?[.245,.122,.028]:hue<.58?[.143,.095,.024]:hue<.93?[.241,.173,.052]:[.104,.131,.026]
  prints.push(x,z,h*1.38,w*1.83,u,v,.681)
  const power=(.52+.94*rnd())*(1.-.48*water)
  function point(dx,dz,dy,lum){
   const px=x+dx*u-dz*v,pz=z+dx*v+dz*u
   return add(px,(sample(px,pz)?.[0]??y)+.0009+dy,pz,dye,power*lum)
  }
  let prev=null
  for(let j=0;j<9;j++){
   const t=j/8,dx=(2*t-1)*h,curve=Math.sin(Math.PI*t)
   const breadth=w*(.028+.96*Math.pow(curve,.61))*(1.18-.43*t),off=w*curve*sway
   const bend=.0031*t*t+.001*(1.-curve)
   const l=breadth*(j===tear?.58:.94+.13*rnd()),r=breadth*(.81+.27*rnd())
   const row=[point(dx,off-l,bend+l*.19,.46+.4*rnd()),point(dx,off-.0002,bend,1.14),point(dx,off+.0002,bend+.00025,1.49),point(dx,off+r,bend+.12*r,.58+.37*rnd())]
   if(prev)for(let i=0;i<3;i++)ind.push(prev[i],prev[i+1],row[i],row[i],prev[i+1],row[i+1])
   prev=row
  }
  const stem=point(-h*1.407,-.001,.00035,.72)
  const a1=point(-h*1.407,-.0016,.00035,.78),a2=point(-h,-.00042,.00097,1.08),a3=point(-h,.00043,.00094,1.12)
  ind.push(stem,a2,a3,a1,a2,stem)
 }

 const toss=(leaf)=>{
  const x=x0+rnd()*(x1-x0),z=z0+rnd()*(z1-z0)
  const soil=sample(x,z)
  if(!soil)return
  if(leaf){
   if(x>xmin+.052&&x<xmax-.052&&z>zmin+.052&&z<zmax-.052)leaflet(x,z,soil)
   return
  }
  const band=.39*Math.sin(x*5.25-z*2.92)+.23*Math.cos(z*16.3+x*8.7)+.21*Math.cos(x*23.21+z*8.95)
  if(rnd()>.71-.39*soil[1]+.29*soil[2]+.42*band)return
  grain(x,z,soil,1.)
  if(rnd()<.42+band*.17){
   const n=1+Math.floor(4*rnd())
   for(let k=0;k<n;k++){
    const a=rnd()*tau,r=.009+.041*rnd()
    const xx=x+r*Math.cos(a),zz=z+r*Math.sin(a)
    if(xx<xmin+.007||xx>xmax-.007||zz<zmin+.007||zz>zmax-.007)continue
    grain(xx,zz,sample(xx,zz),.35+.32*rnd())
   }
  }
 }
 // 调整画质只改变细砂的数量。两档画质间的主枯叶与大颗粒在同一位置。
 const leaves=Math.floor(area*3.7+rnd())
 for(let j=0;j<leaves;j++)toss(true)
 const count=Math.ceil(area*[63,147,257][quality])
 for(let j=0;j<count;j++)toss(false)
 if(!ind.length)return
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.setAttribute('color',new T.Float32BufferAttribute(col,3))
 g.setAttribute('source',new T.Float32BufferAttribute(foot,3))
 g.setIndex(ind);g.computeVertexNormals();g.computeBoundingSphere()
 const o=new T.Mesh(g,mat)
 o.name='覆土 · 表层碎料 '+id+'/'+ix+'/'+iz
 o.userData.footprints=new Float32Array(prints)
 o.matrixAutoUpdate=false;o.receiveShadow=true;o.castShadow=false
 return o
}

export function earthBits(scene,root,lights,native){
 const beds=[]
 root.traverse(o=>{
  if(o.isMesh&&/沃土 · 轻量版(草垫|覆土)/.test(o.material?.name||'')){
   const bed=sampleBed(o.geometry)
   if(bed)beds.push(bed)
  }
 })
 const rock=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.871,vertexColors:true})
 rock.name='覆土与干叶 · 近眼'
 lights.prepare(rock)
 const contacts=groundContacts(root,grid,native)
 const origin=contactUniforms.rqViewer,range=contactUniforms.rqReach
 const before=rock.onBeforeCompile
 rock.onBeforeCompile=(s,r)=>{
  before.call(rock,s,r)
  s.uniforms.gritOrigin=origin;s.uniforms.gritRange=range
  s.vertexShader='attribute vec3 source;\nuniform vec3 gritOrigin;\nuniform float gritRange;\n'+s.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\nfloat keep=1.-smoothstep(gritRange*.67,gritRange,distance(gritOrigin.xz,source.xz));\ntransformed=mix(source-vec3(0.,.0024,0.),transformed,keep);\n')
 }
 rock.customProgramCacheKey=()=> 'rq-grit-1'
 const pool=new Map()
 let token=''
 const drop=(key,m)=>{
  if(m){scene.remove(m);m.geometry.dispose()}
  pool.delete(key)
 }
 function update(camera,q){
  const p=camera.position
  const cx=Math.floor(p.x/grid),cz=Math.floor(p.z/grid)
  const on=camera.isPerspectiveCamera&&p.y<4.6
  const mark=on?[cx,cz,q].join('/'):'off'
  const reach=[1.53,2.79,3.92][q]
  range.value=reach*(1.-.715*T.MathUtils.smoothstep(p.y,2.3,4.6))
  origin.value.copy(p)
  if(mark===token)return pool.size
  token=mark
  const need=new Set()
  if(on){
   const n=Math.ceil(reach/grid)+1
   for(let b=0;b<beds.length;b++){
    const bed=beds[b]
    const lx=Math.max(Math.floor(bed.xmin/grid),cx-n),ux=Math.min(Math.floor(bed.xmax/grid),cx+n)
    const lz=Math.max(Math.floor(bed.zmin/grid),cz-n),uz=Math.min(Math.floor(bed.zmax/grid),cz+n)
    for(let x=lx;x<=ux;x++)for(let z=lz;z<=uz;z++){
     if(Math.hypot(x-cx,z-cz)>reach/grid+1.45)continue
     const key=[q,b,x,z].join('/')
     need.add(key)
     if(pool.has(key))continue
     const part=earthPatch(bed,x,z,b,q,rock)
     if(part){scene.add(part);pool.set(key,part)}
    }
   }
  }
  for(const [key,m] of pool)if(!need.has(key))drop(key,m)
  contacts.refresh(cx,cz,q,pool)
  return pool.size
 }
 update.beds=beds;update.contacts=contacts;update.parts=pool;update.spacing=grid;update.plants=native
 return update
}
