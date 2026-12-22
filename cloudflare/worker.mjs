// Bind SITE to windmil-is-production-html. Cron: */5 * * * *
// Deployment replaces the fallback marker with the last verified HTML string.
const fallback = /* FALLBACK */ null;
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
  const current = await env.SITE.get('live', 'json');
  if (current?.sha === file.sha && Date.now() - current.checked < 240000) return;
  const bytes = Uint8Array.from(atob(file.content), c => c.charCodeAt(0));
  const html = new TextDecoder('utf-8', {fatal:true}).decode(bytes);
  if (!/^<!doctype html>/i.test(html) || !/<\/html>\s*$/i.test(html) || bytes.length !== file.size)
    throw Error('Incomplete HTML');
  await env.SITE.put('live', JSON.stringify({html, sha:file.sha, checked:Date.now()}));
}

export default {
  async scheduled(event, env) { await sync(env); },
  async fetch(request, env, ctx) {
    if (!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405});
    if (!['/','/index.html'].includes(new URL(request.url).pathname))
      return new Response('Not found',{status:404});
    const live = await env.SITE.get('live','json').catch(() => null);
    if (!live?.checked || Date.now() - live.checked > 300000) ctx.waitUntil(sync(env));
    if (!live && !fallback) return new Response('Preparing site',{status:503});
    return new Response(live?.html || fallback, {headers:{
      'Content-Type':'text/html; charset=utf-8',
      'X-Content-Type-Options':'nosniff',
      'Referrer-Policy':'strict-origin-when-cross-origin',
      'Cache-Control':'no-cache',
      'X-Site-Revision':live?.sha || 'fallback'
    }});
  }
};
