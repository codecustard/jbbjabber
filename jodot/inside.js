// Puts everything a page of your own needs inside it: scripts, modules, styles, pictures and
// sounds. What it adds goes on one line, so errors keep your line numbers.
//
// Scripts are written as text that a small script puts on the page, and modules as blobs.
// Some sites, claude.ai for one, refuse scripts and styles with a data: address.
const fs = require('fs'), path = require('path');

class Missing extends Error {} // something you can fix
const TYPES = { js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', ico: 'image/x-icon', mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4', mp4: 'video/mp4', webm: 'video/webm', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf', json: 'application/json', glb: 'model/gltf-binary' };
const KEEP = /%(20|28|29|2C|3B|3A|3D|2F|5B|5D|7B|7D|7C|2B|24|40|3F|5E|60|5C)/g;
// Text as an address. Nearly as small as the text was, and safe between double quotes.
const asText = (text, type) => `data:${type};charset=utf-8,${encodeURIComponent(text.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '$1\uFFFD')).replace(KEEP, decodeURIComponent)}`;
const isOut = (to) => /^(https?:)?\/\//i.test(to), isIn = (to) => /^(data|blob|about|javascript|mailto):|^#|^$/i.test(to);

const safe = (json) => JSON.stringify(json).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, (c) => (c === '\u2028' ? '\\u2028' : '\\u2029'));
// A script that runs this text right where it is. file: what errors call it.
const asScript = (js, file, later = false) => `<script>${later ? "addEventListener('DOMContentLoaded',()=>{" : '{'}const s=document.createElement('script');s.textContent=${safe(`${js}\n//# sourceURL=${file.replace(/[^\w./-]/g, '_')}`)};document.head.append(s)${later ? '})' : '}'}</script>`;

// outside(what): told about each thing that loads from somewhere else.
function inside(html, folder, first, outside) {
  const extra = {}; // modules that other modules load, by the name they get
  const find = (to, from) => {
    const file = path.resolve(from, decodeURIComponent(to.split(/[?#]/)[0]));
    try { return [file, fs.readFileSync(file)]; } catch { throw new Missing(`The page needs ${to}, and it isn't there.`); }
  };
  const typeOf = (file) => TYPES[path.extname(file).slice(1).toLowerCase()] || 'application/octet-stream';
  const address = (to, from) => {
    if (isIn(to)) return to;
    if (isOut(to)) { outside(to); return to; }
    const [file, data] = find(to, from), type = typeOf(file);
    return /^text|svg|json/.test(type) ? asText(data.toString('utf8'), type) : `data:${type};base64,${data.toString('base64')}`;
  };
  const sheet = (to, from, seen) => {
    const [file, data] = find(to, from);
    if (seen.includes(file)) return ''; // round in a circle
    return styles(data.toString('utf8'), path.dirname(file), [...seen, file]);
  };
  const styles = (css, from, seen = []) => css.replace(/@import\s+(?:url\(\s*)?(?:"([^"]*)"|'([^']*)'|([^)'"\s;]+))\s*\)?([^;]*);?/gi, (all, a, b, c, when) => {
    const to = a ?? b ?? c;
    if (isOut(to)) { if (!/url\(/i.test(all)) outside(to); return all; } // one with url() is told below
    if (isIn(to)) return all;
    const text = sheet(to, from, seen);
    return when.trim() ? `@media ${when.trim()}{${text}}` : text;
  }).replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)'"\s]*))\s*\)/gi, (all, a, b, c) => `url("${address(a ?? b ?? c, from)}")`);
  // A module's own ./other.js can't be found from inside an address, so each gets a name.
  const names = new Map();
  const module = (to, from) => {
    if (isOut(to)) { outside(to); return to; }
    const [file, data] = find(to, from);
    if (!names.has(file)) {
      names.set(file, `inside:${names.size}:${path.basename(file)}`);
      extra[names.get(file)] = `${modules(data.toString('utf8'), path.dirname(file))}\n//# sourceURL=${path.basename(file)}`;
    }
    return names.get(file);
  };
  const modules = (js, from) => js.replace(/(\b(?:from|import)\s*\(?\s*)(["'])((?:\.{0,2}\/|https?:)[^"'\n]*)\2/g, (all, before, q, to) => `${before}${q}${module(to, from)}${q}`);

  const attribute = (tag, name) => { const m = new RegExp(`(\\s${name}\\s*=\\s*)(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i').exec(tag); return m && (m[2] ?? m[3] ?? m[4]).replace(/&amp;/g, '&'); };
  const change = (tag, name, to) => tag.replace(new RegExp(`(\\s${name}\\s*=\\s*)(?:"[^"]*"|'[^']*'|[^\\s"'>]+)`, 'i'), (all, before) => `${before}"${to.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`);
  // A style on one line. Line breaks only matter in text, where CSS has them written out.
  const oneLine = (css) => css.replace(/\r/g, '').replace(/\\\n/g, '').replace(/\s*\n\s*/g, ' ').replace(/<\/(style)/gi, '<\\/$1');
  let map = null;
  const page = html.replace(/\r\n/g, '\n').replace(/<!--[^]*?-->|(<script\b[^>]*>)([^]*?)(<\/script\s*>)|(<style\b[^>]*>)([^]*?)(<\/style\s*>)|<(?:link|img|audio|video|source|track|image|input)\b[^>]*>/gi, (all, open, js, end, sopen, css, send) => {
    if (sopen) return sopen + styles(css, folder) + send;
    if (open) {
      const type = (attribute(open, 'type') || '').toLowerCase(), src = attribute(open, 'src');
      if (type === 'importmap') {
        try { map = JSON.parse(js); } catch (e) { throw new Missing(`The page's importmap isn't right: ${e.message}`); }
        return '\u0000'.concat('\n'.repeat(js.split('\n').length - 1));
      }
      if (src) {
        if (isIn(src) || isOut(src)) { if (isOut(src)) outside(src); return all; }
        if (type === 'module') return `<script type="module">import ${safe(module(src, folder))}</script>`;
        return asScript(find(src, folder)[1].toString('utf8'), path.basename(src), /\sdefer\b/i.test(open));
      }
      return type === 'module' ? open + modules(js, folder) + end : all;
    }
    if (all.startsWith('<!--')) return all;
    if (/^<link/i.test(all) && /\bmodulepreload\b/i.test(attribute(all, 'rel') || '')) return '';
    if (/^<link/i.test(all) && /\bstylesheet\b/i.test(attribute(all, 'rel') || '') && attribute(all, 'href') && !isIn(attribute(all, 'href')) && !isOut(attribute(all, 'href'))) {
      const media = attribute(all, 'media');
      return `<style${media ? ` media="${media.replace(/"/g, '&quot;')}"` : ''}>${oneLine(sheet(attribute(all, 'href'), folder, []))}</style>`;
    }
    if (/^<link/i.test(all)) return /\b(stylesheet|icon|preload)\b/i.test(attribute(all, 'rel') || '') && attribute(all, 'href') ? change(all, 'href', address(attribute(all, 'href'), folder)) : /\bpreconnect|dns-prefetch\b/i.test(attribute(all, 'rel') || '') ? '' : all;
    for (const name of ['src', 'poster', 'href']) { const to = attribute(all, name); if (to) all = change(all, name, address(to, folder)); }
    return all;
  });
  const imports = {};
  for (const [name, to] of Object.entries((map && map.imports) || {})) {
    if (name.endsWith('/')) throw new Missing(`The importmap's "${name}" is a whole folder. Name each file, like "${name}file.js".`);
    imports[name] = isIn(to) || isOut(to) ? address(to, folder) : (() => { const [file, data] = find(to, folder); names.set(file, name); return { text: `${modules(data.toString('utf8'), path.dirname(file))}\n//# sourceURL=${path.basename(file)}` }; })();
  }
  // Modules find each other by name, in an importmap made of blobs.
  const texts = { ...extra }, links = {};
  for (const [name, x] of Object.entries(imports)) if (x.text === undefined) links[name] = x; else texts[name] = x.text;
  const start = `${first}${Object.keys({ ...texts, ...links }).length ? `<script>{const t=${safe(texts)},i=${safe(links)};for(const k in t)i[k]=URL.createObjectURL(new Blob([t[k]],{type:'text/javascript'}));const s=document.createElement('script');s.type='importmap';s.textContent=JSON.stringify({imports:i});document.head.append(s)}</script>` : ''}`;
  const whole = page.replace('\u0000', '').replaceAll('\u0000', ''), at = /<head\b[^>]*>/i.exec(whole) || /<html\b[^>]*>/i.exec(whole) || /^\s*<!doctype[^>]*>/i.exec(whole);
  const cut = at ? at.index + at[0].length : 0;
  return `${at ? '' : '<!DOCTYPE html>'}${whole.slice(0, cut)}${start}${whole.slice(cut)}`;
}
module.exports = { inside, asText, asScript, Missing };
