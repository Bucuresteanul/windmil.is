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

export default {
  async scheduled(event, env) { await sync(env); },
  async fetch(request, env, ctx) {
    if (new URL(request.url).hostname !== 'windmil-is.cloudflare-zftbe.workers.dev')
      return new Response(null,{status:404});
    if (!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405});
    if (!['/','/index.html'].includes(new URL(request.url).pathname))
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
