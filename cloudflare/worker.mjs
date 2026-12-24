// Bind SITE to windmil-is-production-html. Cron: */5 * * * *
const url = 'https://api.github.com/repos/Bucuresteanul/windmil.is/contents/public/index.html?ref=main';

async function sync(env) {
  const response = await fetch(url, {headers: {
    'User-Agent': 'windmil-is-deploy',
    Accept: 'application/vnd.github+json'
  }});
  if (!response.ok) throw Error('GitHub ' + response.status);
  const file = await response.json();
  if (file.type !== 'file' || file.encoding !== 'base64' || !/^[a-f0-9]{40}$/.test(file.sha))
    throw Error('Invalid source');
  const current = await env.SITE.get('preview-v2', 'json');
  if (current?.sha === file.sha && Date.now() - current.checked < 240000) return current;
  const bytes = Uint8Array.from(atob(file.content), c => c.charCodeAt(0));
  const html = new TextDecoder('utf-8', {fatal:true}).decode(bytes);
  if (!/^<!doctype html>/i.test(html) || !/<\/html>\s*$/i.test(html) || bytes.length !== file.size)
    throw Error('Incomplete HTML');
  const revision = {html,sha:file.sha,checked:Date.now()};
  await env.SITE.put('preview-v2', JSON.stringify(revision));
  return revision;
}

// Fixed release. Reject incomplete transfers before they enter the preview cache.
const release='46b7223fe3e70426854bb4855dfa0f21bd71fc6d';
const siteRelease='c4f4194c68a45ce5c52f286f45c58971125de9b0';
const siteSizes={'arrival.mp4':9245238,'arrival.webm':3396767,'crawler.mp4':6657992,'crawler.webm':2668578,
  'sky.hdr':1173154,'site.bin':1412166,
  'lane-diff.webp':393772,'lane-nor_gl.webp':612308,'lane-rough.webp':31566,
  'rock-diff.webp':230258,'rock-nor_gl.webp':377900,'rock-rough.webp':64346};
const sizes={...siteSizes,
  'base.mp4':7219840,'lift.mp4':7144156,'rotor.mp4':3274345,'reel.mp4':15700391,
  'base.webm':3800307,'lift.webm':1699344,'rotor.webm':813898,'reel.webm':5650257};
async function film(request,env,ctx,path){
  const ref=Object.hasOwn(siteSizes,path.slice(6))?siteRelease:release;
  const key=ref+path;
  let bytes=await env.SITE.get(key,'arrayBuffer');
  if(!bytes){
    const source=await fetch('https://raw.githubusercontent.com/Bucuresteanul/windmil.is/'+ref+'/public'+path);
    if(!source.ok) return new Response(null,{status:502});
    bytes=await source.arrayBuffer();
    if(bytes.byteLength!==sizes[path.slice(6)])return new Response(null,{status:502});
    ctx.waitUntil(env.SITE.put(key,bytes));
  }
  const size=bytes.byteLength;
  const types={mp4:'video/mp4',webm:'video/webm',webp:'image/webp',hdr:'image/vnd.radiance',bin:'application/octet-stream'};
  const headers={'Content-Type':types[path.split('.').pop()],
    'Accept-Ranges':'bytes','Cache-Control':'public, max-age=86400',
    'X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff'};
  const range=/^bytes=(\d*)-(\d*)$/.exec(request.headers.get('Range')||'');
  if(range){
    const start=range[1]?Number(range[1]):Math.max(0,size-Number(range[2]));
    const end=range[1]&&range[2]?Math.min(size-1,Number(range[2])):size-1;
    if(start>end)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
    headers['Content-Range']='bytes '+start+'-'+end+'/'+size;
    bytes=bytes.slice(start,end+1);
  }
  headers['Content-Length']=String(bytes.byteLength);
  return new Response(request.method==='HEAD'?null:bytes,{headers,status:range?206:200});
}

export default {
  async scheduled(event, env) { await sync(env); },
  async fetch(request, env, ctx) {
    if (new URL(request.url).hostname !== 'windmil-is.cloudflare-zftbe.workers.dev')
      return new Response(null,{status:404});
    if (!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405});
    const path=new URL(request.url).pathname;
    if(path.startsWith('/film/')&&Object.hasOwn(sizes,path.slice(6)))return film(request,env,ctx,path);
    if (!['/','/index.html'].includes(path))
      return new Response('Not found',{status:404});
    let live = await env.SITE.get('preview-v2','json').catch(() => null);
    if (!live) live = await sync(env).catch(() => null);
    else if (Date.now() - live.checked > 300000) ctx.waitUntil(sync(env));
    if (!live) return new Response('Preparing site',{status:503});
    return new Response(live.html, {headers:{
      'Content-Type':'text/html; charset=utf-8',
      'X-Content-Type-Options':'nosniff',
      'Referrer-Policy':'strict-origin-when-cross-origin',
      'Cache-Control':'no-cache',
      'X-Site-Revision':live.sha,
      'X-Robots-Tag':'noindex, nofollow'
    }});
  }
};
