// 将 GLB 中已确定落点的短草截面作连续曲线插值。只恢复弧度，不平移根或叶尖。
import * as T from 'three'

function coefficients(t){
 // 地面模型的叶轴在水平面上为三次曲线，高度为二次曲线。
 return t.slice(1).map((end,i)=>{
  const mid=(end+t[i])*.5
  return t.map((start,j)=>{
   let w=1
   for(let k=0;k<t.length;k++)if(j!==k)w*=(mid-t[k])/(start-t[k])
   // 线性边缘已经包含端点平均值。这里只加回中线弯曲的部分。
   return w-(j===i||j===i+1?.5:0)
  })
 })
}

export function curvedGrass(root){
 const made=new Map()
 const stats={叶数:0,保留原截面顶点:0,新增中间顶点:0,草丛:0}
 root.traverse(o=>{
  if(!o.isMesh||!o.material?.name?.includes('林下草叶'))return
  const src=o.geometry
  if(made.has(src)){o.geometry=made.get(src);return}
  const idx=src.index?.array
  const attr=src.getAttribute('position'),leaves=src.getAttribute('leafCoord'),col=src.getAttribute('color')
  if(!idx||!leaves||!col||attr.itemSize!==3||col.itemSize!==4||!col.normalized||
    !(col.array instanceof Uint8Array)||attr.isInterleavedBufferAttribute)return
  const n=attr.count,faces=idx.length/3,len=n*5===faces*7?7:n*3===faces*5?5:0
  if(!len||n%len||!leaves.array[2])return
  const cross=len===5&&idx[1]===1&&idx[2]===2&&idx[3]===0
  const weights=coefficients(len===7?[0,.337,.689,1]:[0,cross?.49:.489,1])
  const strips=(len-1)/2,size=2*len-1,count=n/len,N=count*size
  const dst=new Float32Array(N*3),color=new Uint8Array(N*4),meta=new Uint8Array(N*3)
  const ix=N<=65535?new Uint16Array(3*count*(size-2)):new Uint32Array(3*count*(size-2))
  const p=attr.array,colors=col.array,st=leaves.array
  let cursor=0
  for(let k=0,h=0;k<n;k+=len,h+=size){
   // 有些旧模型的中截面由右至左存储，按叶脉坐标恢复同侧叶缘。
   const row=(j,l)=>j===strips?k+len-1:k+2*j+(cross&&j===1?1-l:l)
   for(let j=0;j<=strips;j++){
    const shared=j===strips
    for(let l=0;l<(shared?1:2);l++){
     const a=row(j,l),out=h+4*j+l
     for(let d=0;d<3;d++){
      dst[out*3+d]=p[a*3+d]
      meta[out*3+d]=st[a*3+d]
     }
     for(let d=0;d<4;d++)color[out*4+d]=colors[a*4+d]
     if(shared)break
     const b=row(j+1,l),mid=out+2
     // 保持原边缘扭转，距离尖端越近，叶缘收窄越慢。
     const last=j+1===strips
     for(let d=0;d<3;d++){
      let offset=0
      for(let s=0;s<=strips;s++)offset+=(p[row(s,0)*3+d]+p[row(s,1)*3+d])*.5*weights[j][s]
      const bulge=last?.067:.029
      dst[mid*3+d]=(p[a*3+d]+p[b*3+d])*.5+offset+(p[a*3+d]-p[row(j,1-l)*3+d])*bulge
     }
     meta[mid*3]=Math.round((st[a*3]+st[b*3])*.5)
     meta[mid*3+1]=last?(l?201:55):255*l
     meta[mid*3+2]=st[a*3+2]
     for(let d=0;d<4;d++)color[mid*4+d]=(colors[a*4+d]+colors[b*4+d]+1)>>1
    }
   }
   for(let j=0;j<size-1;j+=2){
    const u=h+j
    ix[cursor++]=u
    if(cross){
     ix[cursor++]=u+1
     if(j===size-3){ix[cursor++]=u+2;continue}
     ix[cursor++]=u+3;ix[cursor++]=u;ix[cursor++]=u+3;ix[cursor++]=u+2
    }else{
     ix[cursor++]=u+2;ix[cursor++]=u+1
     if(j===size-3)continue
     ix[cursor++]=u+1;ix[cursor++]=u+2;ix[cursor++]=u+3
    }
   }
  }
  if(cursor!==ix.length)throw Error('短草分段数与面数不一致')
  const geo=new T.BufferGeometry()
  geo.name=src.name
  geo.setAttribute('position',new T.BufferAttribute(dst,3))
  geo.setAttribute('color',new T.BufferAttribute(color,4,true))
  geo.setAttribute('leafCoord',new T.BufferAttribute(meta,3,true))
  geo.setIndex(new T.BufferAttribute(ix,1))
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  stats.叶数+=count;stats.保留原截面顶点+=n;stats.新增中间顶点+=N-n;stats.草丛++
  made.set(src,geo);o.geometry=geo
 })
 return stats
}
