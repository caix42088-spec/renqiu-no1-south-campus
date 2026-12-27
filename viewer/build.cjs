// 从同一个压缩模型生成标准 GLB 和可单独打开的离线网页。
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { gunzipSync } = require('node:zlib')
const src = path.join(__dirname, 'src')
const textures = path.join(__dirname, 'textures')
const out = path.join(__dirname, 'dist')
const name = 'rqyz-south-campus.glb'
const read = file => fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')
const zipped = fs.readFileSync(path.join(__dirname, '..', 'model', name + '.gz'))
const glb = gunzipSync(zipped)
if (glb.toString('ascii',0,4) !== 'glTF' || glb.readUInt32LE(4) !== 2 || glb.readUInt32LE(8) !== glb.length) {
  throw Error('GLB 文件损坏')
}
const info = JSON.parse(glb.toString('utf8',20,20 + glb.readUInt32LE(12)))
if ([...info.buffers,...info.images].some(x => x.uri)) throw Error('模型有外部依赖')
const sha256 = crypto.createHash('sha256').update(glb).digest('hex')
fs.mkdirSync(out, {recursive:true})
fs.writeFileSync(path.join(out, name), glb)
console.log(name, glb.length, sha256)
if (process.argv.includes('--glb-only')) process.exit(0)

const {buildSync} = require('esbuild')
const three = path.resolve(path.dirname(require.resolve('three')),'..')
if (JSON.parse(read(path.join(three,'package.json'))).version !== '0.187.0') throw Error('请使用 three 0.187.0')
const template = read(path.join(src, '浏览模板.html')).split('<!-- RQ_EMBED -->')
if (template.length !== 2) throw Error('模板占位符异常')
const code = buildSync({
  entryPoints:[path.join(src, '浏览.js')], loader:{'.glsl':'text'},
  platform:'browser', target:'es2020', format:'iife', minify:true, legalComments:'inline',
  bundle:true, write:false, charset:'utf8'
}).outputFiles[0].text
if (/<\/script/i.test(code)) throw Error('程序包含 HTML 结束标记')
const manifest = JSON.parse(read(path.join(textures,'纹理.json')))
const ids = [...Object.keys(manifest.materials).flatMap(k=>[k,k+'-nr']),...Object.keys(manifest.skies)]
const filename = path.join(out, 'rqyz-walk.html')
const fd = fs.openSync(filename,'w')
const put = text => fs.writeFileSync(fd,text,'utf8')
function plain(id,value,type='text/plain') {
  if (/<\/script/i.test(value)) throw Error('嵌入内容包含 HTML 结束标记')
  put('<script id="'+id+'" type="'+type+'">'+value+'</script>\n')
}
try {
  put(template[0])
  plain('threeLicense', read(path.join(three,'LICENSE')))
  plain('sources', read(path.join(textures,'来源.md')))
  plain('textureInfo', JSON.stringify(manifest),'application/json')
  for (const id of ids) {
    if (!/^[a-z0-9-]+$/.test(id)) throw Error('未知纹理名称')
    const jpeg = fs.readFileSync(path.join(textures,id+'.jpg'))
    if (jpeg.readUInt16BE(0) !== 0xffd8 || jpeg.readUInt16BE(jpeg.length-2) !== 0xffd9) throw Error('损坏的纹理 '+id)
    plain('tex-'+id,jpeg.toString('base64'),'application/octet-stream')
  }
  const size = 768 * 1024
  for (let at=0;at<zipped.length;at+=size) {
    put('<script class="glbPart" type="application/octet-stream">'+zipped.toString('base64',at,at+size)+'</script>\n')
  }
  put('<script id="modelInfo" type="application/json" data-bytes="'+glb.length+'" data-compressed="'+zipped.length+'">'+JSON.stringify({sha256, objects:info.nodes.length, textures:ids.length})+'</script>\n')
  put('<script>'+code+'</script>\n'+template[1])
} finally {
  fs.closeSync(fd)
}
console.log('rqyz-walk.html',fs.statSync(filename).size)
