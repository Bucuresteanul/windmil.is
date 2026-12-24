// Run node design/build.cjs with three@0.180.0 and esbuild@0.25.12 installed.
// Keep the preview self-contained and under GitHub's 1 MiB contents API limit.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const target=path.resolve(__dirname,'../public/index.html');
const bundle=require('esbuild').buildSync({entryPoints:[path.join(__dirname,'turbine.js')],nodePaths:(process.env.NODE_PATH||'').split(path.delimiter).filter(Boolean),bundle:true,minify:true,write:false,format:'esm',target:'es2020'});
const data=zlib.gzipSync(bundle.outputFiles[0].contents,{level:9}).toString('base64');
const license=fs.readFileSync(path.resolve(require.resolve('three'),'../../LICENSE'),'utf8');
const code=`<!-- model:start -->
<!-- ${license} -->
<script type="module">
const bytes=Uint8Array.from(atob('${data}'),c=>c.charCodeAt(0));
const source=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
const url=URL.createObjectURL(new Blob([await new Response(source).arrayBuffer()],{type:'text/javascript'}));
try{await stageStyles;await import(url)}finally{URL.revokeObjectURL(url)}
</script>
<!-- model:end -->`;
// Compress secondary styles separately so they can be parsed while the 3D bundle downloads.
const css=fs.readFileSync(path.join(__dirname,'stage.css'),'utf8');
const compressed=zlib.gzipSync(css,{level:9}).toString('base64');
const stage=`<!-- stage:start -->
<script>
const stageStyles=(async()=>{
 const raw=Uint8Array.from(atob('${compressed}'),c=>c.charCodeAt(0));
 const sheet=document.createElement('style');
 sheet.textContent=await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
 document.head.append(sheet)
})();
</script>
<!-- stage:end -->`;
const html=fs.readFileSync(target,'utf8').replace(/<!-- stage:start -->[\s\S]*?<!-- stage:end -->/,()=>stage).replace(/<!-- model:start -->[\s\S]*?<!-- model:end -->/,()=>code);
if(!html.includes(data)||!html.includes(compressed)||Buffer.byteLength(html)>1048576)throw Error('Check markers and bundle size: '+Buffer.byteLength(html));
fs.writeFileSync(target,html);console.log(Buffer.byteLength(html));
