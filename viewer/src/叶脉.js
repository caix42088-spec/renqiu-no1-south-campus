// 从轻量模型的索引还原单片叶子的长度方向、左右叶缘和稳定的色差。额外占用每个顶点 3 字节。
// 叶柄、木质枝和不符合拓扑的网格保持原样。林下叶片使用曲面已有的截面。
// 暗面透光仍由表面.js 的太阳遮挡控制。
import * as T from 'three'

export function leafCoordinates(root){
 const tagged=new Set(),result={草叶:0,莲座叶:0,灌木叶:0,乔木叶:0}
 root.traverse(o=>{
  if(!o.isMesh||!/树列与绿篱|林下草叶|街树（顶点色）/.test(o.material?.name||''))return
  const g=o.geometry
  if(tagged.has(g))return
  tagged.add(g)
  const n=g.getAttribute('position').count,idx=g.index?.array
  const data=new Uint8Array(n*3)
  g.setAttribute('leafCoord',new T.BufferAttribute(data,3,true))
  if(!idx)return
  const write=(k,t,w,kind)=>{
   data[k*3]=t;data[k*3+1]=w;data[k*3+2]=kind
  }
  const sid=(j,min)=>min+((Math.imul(j+111,0x9e3779b1)>>>25)%79)
  const type=o.material.name
  if(/林下草叶/.test(type)){
   const count=idx.length/3
   const len=count*7===n*5?7:count*5===n*3?5:count*11===n*12?11:0
   if(!len||n%len!==0)return
   // 五顶点草丛以 0,1,2 / 0,2,3 连接，中段按右、左排列。伏草的条带则始终是左、右。
   const crossed=len===5&&idx[1]===1&&idx[2]===2&&idx[3]===0
   for(let k=0;k<n;k+=len){
    const code=sid(k,len===11?141:20)
    if(len===11){
     write(k,0,128,code)
     for(let i=0;i<3;i++)for(let j=0;j<3;j++){
      const width=i===0?52:i===1?126:95
      write(k+1+i*3+j,i===0?52:i===1?129:202,128+(j-1)*width,code)
     }
     write(k+10,255,128,code)
     result.莲座叶++
    }else{
     for(let j=0;j<len-1;j+=2){
      const t=j===0?0:len===5?125:j===2?86:176
      const left=crossed&&j===2?255:0
      write(k+j,t,left,code);write(k+j+1,t,255-left,code)
     }
     write(k+len-1,255,128,code)
     result.草叶++
    }
   }
   return
  }
  if(!/树列与绿篱/.test(type))return
  for(let j=0;j+11<idx.length;j+=3){
   // 导出时对 Y 朝上的坐标系反转了三角形绕序。树皮与树冠可能共用顶点缓冲区。
   const k=idx[j+2],ds=idx[j]-k
   if(idx[j+1]!==k+1||idx[j+3]!==idx[j]||idx[j+4]!==k+2||idx[j+5]!==k+1)continue
   if(ds===5){
    if(idx[j+6]!==k+5||idx[j+7]!==k+4||idx[j+8]!==k+2||idx[j+9]!==k+4||idx[j+10]!==k+3||idx[j+11]!==k+2)continue
    result.灌木叶++;j+=9
   }else if(ds===6){
    if(j+17>=idx.length||idx[j+6]!==k+6||idx[j+7]!==k+3||idx[j+12]!==k+6||idx[j+15]!==k+6||idx[j+16]!==k||idx[j+17]!==k+5)continue
    result.乔木叶++;j+=15
   }else continue
   const code=sid(k,ds===5?163:126)
   write(k,0,128,code);write(k+1,74,2,code);write(k+2,174,2,code)
   write(k+3,255,128,code);write(k+4,174,254,code);write(k+5,74,254,code)
   if(ds===6)write(k+6,128,128,code)
  }
 })
 return result
}

export const surfaceLeaf=String.raw`
varying vec3 leafST;
void rqPigment(inout vec3 albedo,inout float micro,inout vec3 N,vec3 P){
 if(leafST.z<.02||-P.z>16.)return;
 vec2 st=vec2(leafST.x,(leafST.y-.50196)*2.);
 float t=st.x,w=st.y,u=abs(w);
 float pixel=max(fwidth(w),.0001),scale=1.-smoothstep(.14,.65,pixel);
 float seed=fract(leafST.z*29.31+.1207);
 float fineVein=0.,rib=0.;
 float serration=sin(t*127.56+seed*73.+w*2.);
 if(leafST.z>.47){
  // 只削去大叶片离镜头很近时的四个角。尖端和叶柄沿用原轮廓。
  if(leafST.z>.622){
   float roundness=4.*t*(1.-t)*(1.06-.13*t)+.018+.007*serration;
   if(u>mix(1.05,roundness,1.-smoothstep(2.,6.,-P.z)))discard;
  }
  float mid=max(.012,.034-.025*t);
  rib=(1.-smoothstep(mid,mid+pixel*.61+.006,u))*(1.-smoothstep(.78,.99,t));
  float arch=(.061+.071*t)*u+.055*w*w;
  float ven=(t-arch)*(6.+seed*3.1)+.14*seed+.172*step(.0,w);
  float stridePx=max(fwidth(ven),.001);
  float curl=abs(fract(ven)-.5);
  fineVein=(1.-smoothstep(.015,.034+stridePx*.42,curl))*(1.-smoothstep(.07,.39,stridePx))*(1.-.76*u);
  float mote=.028*sin(69.*w+97.*t+14.*seed)*sin(55.*t-19.*w);
  float fade=smoothstep(.811,1.,u+.042*serration)*(.4+.6*seed);
  albedo*=mix(vec3(1.),vec3(1.47,1.09,.71),scale*fade);
  albedo*=1.+mote*scale+(.112*fineVein+.26*rib)*scale;
  albedo+=vec3(.038,.037,.008)*scale*(rib+.22*fineVein);
  micro=clamp(micro+.092*fade-.11*fineVein-.045*rib,.362,.91);
 }else{
  // 窄叶上的平行纤维、卷边的阴影及失水的草尖。
  float core=1.-smoothstep(.032,.074+pixel*.4,u);
  float lines=sin(w*21.+1.314*t+seed*136.)*.062+sin(w*8.5+t*1.36)*.053;
  float sunburn=smoothstep(.77,.999,t-.013*serration)*smoothstep(.32,.96,seed);
  albedo=mix(albedo,albedo*vec3(1.76,1.04,.73)+vec3(.025,.008,.002),sunburn);
  albedo*=1.+scale*(.22*core+lines*(1.-smoothstep(.064,.24,pixel))-.114*u*u);
  float sheath=1.-smoothstep(.013,.255,t+.042*seed);
  float dry=smoothstep(.22,.95,seed);
  albedo+=vec3(.018,.012,.002)*sheath*(.33+.77*dry);
  albedo*=1.+.218*sheath;
  micro=clamp(micro+.11*sunburn-.088*core+.072*sheath,.41,.92);
  rib=core;
 }
 vec2 a=dFdx(st),b=dFdy(st);
 vec3 side=dFdy(P)*a.x-dFdx(P)*b.x;
 side*=sign(a.x*b.y-a.y*b.x)*inversesqrt(max(dot(side,side),1.e-17));
 float kink=.109*tanh(10.*w)+.095*w+.137*rib*sign(w)+.021*fineVein;
 N=normalize(N+side*scale*kink*(gl_FrontFacing?1.:-1.));
}
`
