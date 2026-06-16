/**
 * Renders a Site into a single, standalone, animated, responsive landing page
 * (inline CSS + a tiny inline script — no external build). Served at /site/:slug.
 *
 * Every site looks different: the chosen design.style archetype changes the fonts,
 * radii, shadows, decoration and hero layout, while the palette changes the colours.
 * Sections: sticky header · animated hero · stats · about · services · reviews ·
 * contact (with a working WhatsApp/email form) · footer with social links.
 */

const esc = (s = '') =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Safe injection of a value into the inline <script> as a JS string literal.
const J = (v) => JSON.stringify(String(v ?? ''));

// Per-archetype visual tokens (radius / button shape / shadow / heading weight).
const STYLE_TOKENS = {
  aurora:    { radius: '18px', btn: '12px',  shadow: '0 18px 50px rgba(80,70,200,.14)',  hw: 800, deco: 'orbs', serif: false },
  editorial: { radius: '6px',  btn: '4px',   shadow: '0 14px 40px rgba(20,20,20,.06)',   hw: 600, deco: 'rule', serif: true  },
  vibrant:   { radius: '22px', btn: '999px', shadow: '0 18px 44px rgba(0,0,0,.12)',       hw: 800, deco: 'orbs', serif: false },
  luxe:      { radius: '3px',  btn: '2px',   shadow: '0 22px 55px rgba(0,0,0,.5)',        hw: 600, deco: 'lux',  serif: true  },
  warm:      { radius: '20px', btn: '999px', shadow: '0 16px 44px rgba(180,110,80,.16)',  hw: 700, deco: 'orbs', serif: false },
  corporate: { radius: '10px', btn: '8px',   shadow: '0 14px 38px rgba(20,40,80,.10)',    hw: 700, deco: 'grid', serif: false },
};

const fontUrl = (heading, body) => {
  const fam = (f) => f.trim().replace(/\s+/g, '+');
  const parts = [`family=${fam(heading)}:wght@400;500;600;700;800`];
  if (body && body !== heading) parts.push(`family=${fam(body)}:wght@400;500;600;700`);
  return `https://fonts.googleapis.com/css2?${parts.join('&')}&display=swap`;
};

const initials = (name = '') =>
  name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || 'B';

const hexToRgb = (hex) => {
  const h = String(hex || '').replace('#', '');
  const v = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(v || '6d5ef6', 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgba = (hex, a) => { const [r, g, b] = hexToRgb(hex); return `rgba(${r},${g},${b},${a})`; };

export function buildSiteHTML(site) {
  const s = site.toObject ? site.toObject() : site;
  const t = s.theme || {};
  const d = s.design || {};
  const style = STYLE_TOKENS[d.style] ? d.style : 'aurora';
  const tok = STYLE_TOKENS[style];
  const dark = style === 'luxe';

  const primary = t.primary || '#6D5EF6';
  const accent = t.accent || '#22D3A8';
  const bg = t.bg || (dark ? '#0e0e10' : '#ffffff');
  const surface = t.surface || (dark ? '#17171b' : '#f5f6fc');
  const textc = t.text || (dark ? '#f5f3ee' : '#0f1729');
  const muted = t.muted || (dark ? '#a39e95' : '#5b6478');
  const line = dark ? rgba('#ffffff', 0.1) : rgba('#0f1729', 0.08);
  const fontHeading = d.fontHeading || (tok.serif ? 'Fraunces' : 'Space Grotesk');
  const fontBody = d.fontBody || 'Inter';
  const heroStyle = d.heroStyle || 'split';

  const name = esc(s.name || 'My Business');
  const tagline = esc(s.tagline || '');
  const services = (s.services || []).filter((x) => x && (x.title || x.desc));
  const reviews = (s.reviews || []).filter((x) => x && x.quote);
  const stats = (s.stats || []).filter((x) => x && (x.value || x.label));
  const wa = (s.contact?.whatsapp || '').replace(/[^\d]/g, '');
  const waLink = wa ? `https://wa.me/${wa}` : '';
  const ctaText = esc(s.hero?.ctaText || 'Get in Touch');
  const ctaLink = waLink || (s.contact?.email ? `mailto:${esc(s.contact.email)}` : '#contact');
  const ctaAttr = waLink ? 'target="_blank" rel="noopener"' : '';

  // ---- logo (image or monogram) ----
  const logoImg = s.logo?.image
    ? `<img class="logo-img" src="${esc(s.logo.image)}" alt="${name} logo" />`
    : `<span class="logo-mark">${esc(s.logo?.text || initials(s.name))}</span>`;

  // ---- hero visual (animated mock, or the provided image in an animated frame) ----
  const heroVisual = s.hero?.imageUrl
    ? `<div class="visual"><div class="frame reveal"><img src="${esc(s.hero.imageUrl)}" alt="${name}" /></div>
         <div class="badge float-a">★ 4.9 · Loved locally</div></div>`
    : `<div class="visual">
         <div class="mock reveal">
           <div class="mock-top"><i></i><i></i><i></i></div>
           <div class="mock-body">
             <div class="mock-logo">${logoImg}</div>
             <div class="mock-h"></div><div class="mock-l"></div><div class="mock-l short"></div>
             <div class="mock-cta">${ctaText}</div>
           </div>
         </div>
         <div class="chip float-a">★★★★★</div>
         <div class="chip chip-2 float-b">${tagline || 'Trusted &amp; reliable'}</div>
       </div>`;

  const serviceCards = services.map((x, i) => `
        <article class="card reveal" style="transition-delay:${i * 70}ms">
          <div class="ic">${esc(x.icon || '⭐')}</div>
          <h3>${esc(x.title || '')}</h3>
          <p>${esc(x.desc || '')}</p>
        </article>`).join('');

  const statCards = stats.map((x) => {
    const m = String(x.value || '').match(/^([\d.,]+)(.*)$/);
    const numAttr = m ? ` data-count="${m[1].replace(/,/g, '')}" data-suffix="${esc(m[2])}"` : '';
    return `<div class="stat reveal"><div class="num"${numAttr}>${esc(x.value || '')}</div><div class="lbl">${esc(x.label || '')}</div></div>`;
  }).join('');

  const reviewCards = reviews.map((r, i) => {
    const rating = Math.max(1, Math.min(5, Math.round(r.rating || 5)));
    const stars = '★'.repeat(rating) + '☆'.repeat(5 - rating);
    return `<figure class="review reveal" style="transition-delay:${i * 70}ms">
        <div class="stars">${stars}</div>
        <blockquote>“${esc(r.quote || '')}”</blockquote>
        <figcaption><span class="ava">${esc(initials(r.name))}</span><div><b>${esc(r.name || 'Customer')}</b><small>${esc(r.role || '')}</small></div></figcaption>
      </figure>`;
  }).join('');

  const contactBits = [
    s.contact?.phone ? `<a href="tel:${esc(s.contact.phone)}"><span class="ci">📞</span>${esc(s.contact.phone)}</a>` : '',
    s.contact?.email ? `<a href="mailto:${esc(s.contact.email)}"><span class="ci">✉️</span>${esc(s.contact.email)}</a>` : '',
    waLink ? `<a href="${waLink}" target="_blank" rel="noopener"><span class="ci">💬</span>WhatsApp us</a>` : '',
    s.contact?.address ? `<span><span class="ci">📍</span>${esc(s.contact.address)}</span>` : '',
  ].filter(Boolean).join('');

  const socialLinks = [
    s.socials?.instagram ? `<a href="${esc(s.socials.instagram)}" target="_blank" rel="noopener" aria-label="Instagram">Instagram</a>` : '',
    s.socials?.facebook ? `<a href="${esc(s.socials.facebook)}" target="_blank" rel="noopener" aria-label="Facebook">Facebook</a>` : '',
    s.socials?.linkedin ? `<a href="${esc(s.socials.linkedin)}" target="_blank" rel="noopener" aria-label="LinkedIn">LinkedIn</a>` : '',
    s.socials?.youtube ? `<a href="${esc(s.socials.youtube)}" target="_blank" rel="noopener" aria-label="YouTube">YouTube</a>` : '',
  ].filter(Boolean).join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${name}${tagline ? ' · ' + tagline : ''}</title>
<meta name="description" content="${esc(s.hero?.subheadline || tagline || name)}" />
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="${fontUrl(fontHeading, fontBody)}" rel="stylesheet">
<style>
  :root{
    --primary:${primary};--accent:${accent};--bg:${bg};--surface:${surface};--text:${textc};--muted:${muted};
    --line:${line};--radius:${tok.radius};--btn:${tok.btn};--shadow:${tok.shadow};--hw:${tok.hw};
    --p15:${rgba(primary, 0.12)};--p25:${rgba(primary, 0.22)};--a20:${rgba(accent, 0.16)};
    --fh:'${fontHeading}',system-ui,sans-serif;--fb:'${fontBody}',system-ui,sans-serif;
  }
  *{box-sizing:border-box;margin:0;padding:0}
  html{scroll-behavior:smooth}
  body{font-family:var(--fb);color:var(--text);background:var(--bg);line-height:1.65;-webkit-font-smoothing:antialiased}
  a{color:inherit;text-decoration:none}
  img{max-width:100%;display:block}
  .wrap{max-width:1120px;margin:0 auto;padding:0 24px}
  h1,h2,h3{font-family:var(--fh);font-weight:var(--hw);letter-spacing:-.02em;line-height:1.12}
  .eyebrow{display:inline-block;font-family:var(--fb);font-weight:700;font-size:12.5px;letter-spacing:.14em;text-transform:uppercase;color:var(--primary)}
  .btn{display:inline-flex;align-items:center;gap:8px;cursor:pointer;font-weight:700;font-size:15px;padding:14px 28px;border:0;border-radius:var(--btn);color:#fff;background:linear-gradient(135deg,var(--primary),var(--accent));box-shadow:var(--shadow);transition:transform .18s,filter .18s}
  .btn:hover{transform:translateY(-2px);filter:brightness(1.06)}
  .btn.ghost{background:transparent;color:var(--text);border:1px solid var(--line);box-shadow:none}

  /* header */
  header{position:sticky;top:0;z-index:30;background:${rgba(bg, 0.72)};backdrop-filter:blur(12px);border-bottom:1px solid var(--line)}
  header .wrap{display:flex;align-items:center;justify-content:space-between;height:70px}
  .brand{display:flex;align-items:center;gap:10px;font-family:var(--fh);font-weight:800;font-size:19px}
  .logo-mark{display:grid;place-items:center;width:38px;height:38px;border-radius:${style === 'vibrant' || style === 'warm' ? '14px' : 'var(--btn)'};background:linear-gradient(135deg,var(--primary),var(--accent));color:#fff;font-size:15px;font-weight:800}
  .logo-img{width:40px;height:40px;object-fit:contain;border-radius:8px}
  nav.main{display:flex;align-items:center;gap:28px}
  nav.main a{font-weight:600;font-size:14.5px;color:var(--muted)}
  nav.main a:hover{color:var(--text)}
  .nav-cta{padding:10px 20px;font-size:14px}
  .burger{display:none;background:none;border:0;font-size:24px;color:var(--text);cursor:pointer}

  /* hero */
  .hero{position:relative;overflow:hidden}
  .hero .wrap{position:relative;z-index:2;display:grid;gap:48px;align-items:center;padding:84px 24px 96px}
  .hero.split .wrap{grid-template-columns:1.05fr .95fr}
  .hero.centered .wrap{grid-template-columns:1fr;text-align:center;max-width:880px}
  .hero.centered .visual{margin-top:18px}
  .hero.showcase .wrap{grid-template-columns:1fr;text-align:center;max-width:920px;padding-bottom:40px}
  .hero h1{font-size:clamp(34px,6vw,62px);margin:18px 0}
  .hero .sub{font-size:clamp(16px,2.4vw,20px);color:var(--muted);max-width:560px}
  .hero.centered .sub,.hero.showcase .sub{margin-left:auto;margin-right:auto}
  .hero .actions{display:flex;gap:14px;margin-top:30px;flex-wrap:wrap}
  .hero.centered .actions,.hero.showcase .actions{justify-content:center}
  .orbs{position:absolute;inset:0;z-index:1;overflow:hidden}
  .orb{position:absolute;border-radius:50%;filter:blur(46px);opacity:.5;animation:float 16s ease-in-out infinite}
  .orb.o1{width:420px;height:420px;background:var(--primary);top:-120px;left:-80px}
  .orb.o2{width:360px;height:360px;background:var(--accent);bottom:-140px;right:-60px;animation-duration:20s}
  .orb.o3{width:240px;height:240px;background:var(--primary);bottom:10%;left:30%;opacity:.28;animation-duration:24s}
  .hero-grid{position:absolute;inset:0;z-index:1;background-image:linear-gradient(var(--line) 1px,transparent 1px),linear-gradient(90deg,var(--line) 1px,transparent 1px);background-size:46px 46px;mask-image:radial-gradient(circle at 50% 0,#000,transparent 70%)}
  @keyframes float{0%,100%{transform:translate(0,0) scale(1)}50%{transform:translate(26px,-30px) scale(1.08)}}

  /* hero visual mock */
  .visual{position:relative;display:flex;justify-content:center;align-items:center;min-height:300px}
  .mock{width:100%;max-width:380px;background:var(--surface);border:1px solid var(--line);border-radius:calc(var(--radius) + 6px);box-shadow:var(--shadow);overflow:hidden;animation:rise 1s ease both}
  .mock-top{display:flex;gap:7px;padding:14px 16px;border-bottom:1px solid var(--line)}
  .mock-top i{width:11px;height:11px;border-radius:50%;background:var(--line)}
  .mock-top i:first-child{background:var(--primary)}
  .mock-body{padding:24px}
  .mock-logo{margin-bottom:18px}
  .mock-logo .logo-mark{width:46px;height:46px;font-size:18px}
  .mock-h{height:18px;width:62%;border-radius:6px;background:linear-gradient(90deg,var(--primary),var(--accent));margin-bottom:14px}
  .mock-l{height:11px;border-radius:6px;background:var(--line);margin-bottom:10px}
  .mock-l.short{width:55%}
  .mock-cta{margin-top:20px;display:inline-block;padding:11px 20px;border-radius:var(--btn);background:linear-gradient(135deg,var(--primary),var(--accent));color:#fff;font-weight:700;font-size:14px}
  .frame{max-width:420px;border-radius:calc(var(--radius) + 6px);overflow:hidden;box-shadow:var(--shadow);border:1px solid var(--line);transform:rotate(-2deg);animation:rise 1s ease both}
  .frame img{width:100%;height:100%;object-fit:cover}
  .chip,.badge{position:absolute;background:var(--bg);border:1px solid var(--line);box-shadow:var(--shadow);border-radius:999px;padding:9px 15px;font-weight:700;font-size:13px}
  .chip{top:6%;right:2%;color:var(--accent)}
  .chip-2{top:auto;bottom:8%;left:-2%;right:auto;color:var(--primary)}
  .badge{bottom:8%;left:4%;color:var(--primary)}
  .float-a{animation:bob 5s ease-in-out infinite}
  .float-b{animation:bob 6.5s ease-in-out infinite}
  @keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-12px)}}
  @keyframes rise{from{opacity:0;transform:translateY(24px)}to{opacity:1;transform:translateY(0)}}

  /* sections */
  section{padding:84px 0}
  .sec-head{text-align:center;max-width:640px;margin:0 auto 52px}
  .sec-head h2{font-size:clamp(26px,4vw,40px);margin:12px 0}
  .sec-head p{color:var(--muted);font-size:17px}

  /* stats */
  .stats{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;background:var(--surface);border:1px solid var(--line);border-radius:calc(var(--radius) + 4px);padding:34px;margin-top:-40px;position:relative;z-index:5;box-shadow:var(--shadow)}
  .stat{text-align:center}
  .stat .num{font-family:var(--fh);font-weight:800;font-size:clamp(28px,4vw,42px);background:linear-gradient(135deg,var(--primary),var(--accent));-webkit-background-clip:text;background-clip:text;color:transparent}
  .stat .lbl{color:var(--muted);font-weight:600;font-size:14px;margin-top:4px}

  /* about */
  .about .wrap{display:grid;grid-template-columns:1fr 1fr;gap:56px;align-items:center}
  .about .copy p{color:var(--muted);font-size:17px;margin-top:16px}
  .about .checks{list-style:none;margin-top:22px;display:grid;gap:12px}
  .about .checks li{display:flex;gap:12px;align-items:center;font-weight:600}
  .about .checks .tick{display:grid;place-items:center;width:26px;height:26px;border-radius:50%;background:var(--p15);color:var(--primary);font-size:14px;flex:none}
  .about .art{position:relative;aspect-ratio:4/3;border-radius:calc(var(--radius) + 8px);background:linear-gradient(135deg,var(--p25),var(--a20));border:1px solid var(--line);overflow:hidden;display:grid;place-items:center}
  .about .art img{width:100%;height:100%;object-fit:cover;position:absolute;inset:0}
  .about .art .glyph{font-size:96px;filter:drop-shadow(0 12px 24px rgba(0,0,0,.15))}
  .about .art .ring{position:absolute;width:140%;height:140%;border:1px dashed ${rgba(primary, 0.4)};border-radius:50%;animation:spin 30s linear infinite}
  @keyframes spin{to{transform:rotate(360deg)}}

  /* services */
  .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:22px}
  .card{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);padding:30px;transition:transform .2s,box-shadow .2s}
  .card:hover{transform:translateY(-6px);box-shadow:var(--shadow)}
  .card .ic{font-size:34px;margin-bottom:14px;display:inline-grid;place-items:center;width:60px;height:60px;border-radius:var(--btn);background:var(--p15)}
  .card h3{font-size:19px;margin-bottom:8px}
  .card p{color:var(--muted);font-size:14.5px}

  /* reviews */
  .reviews{background:var(--surface)}
  .review{background:var(--bg);border:1px solid var(--line);border-radius:var(--radius);padding:28px;display:flex;flex-direction:column;gap:14px}
  .review .stars{color:var(--accent);letter-spacing:2px;font-size:16px}
  .review blockquote{font-size:16px;line-height:1.6;flex:1}
  .review figcaption{display:flex;align-items:center;gap:12px}
  .review .ava{display:grid;place-items:center;width:42px;height:42px;border-radius:50%;background:linear-gradient(135deg,var(--primary),var(--accent));color:#fff;font-weight:800;font-size:14px}
  .review figcaption b{display:block;font-size:14.5px}
  .review figcaption small{color:var(--muted);font-size:12.5px}

  /* cta band */
  .band{background:linear-gradient(135deg,var(--primary),var(--accent));color:#fff;border-radius:calc(var(--radius) + 10px);padding:62px 28px;text-align:center;position:relative;overflow:hidden}
  .band h2{color:#fff;font-size:clamp(26px,4vw,40px)}
  .band p{opacity:.94;max-width:560px;margin:14px auto 0}
  .band .btn{background:#fff;color:var(--primary);margin-top:26px;box-shadow:0 12px 30px rgba(0,0,0,.18)}

  /* contact */
  .contact .wrap{display:grid;grid-template-columns:1fr 1fr;gap:48px;align-items:start}
  .contact .bits{display:grid;gap:14px;margin-top:24px}
  .contact .bits a,.contact .bits span{display:flex;align-items:center;gap:12px;font-weight:600;color:var(--text)}
  .contact .bits .ci{display:grid;place-items:center;width:40px;height:40px;border-radius:var(--btn);background:var(--surface);border:1px solid var(--line);font-size:17px}
  .contact .bits a:hover{color:var(--primary)}
  form.lead{background:var(--surface);border:1px solid var(--line);border-radius:calc(var(--radius) + 4px);padding:28px;display:grid;gap:14px}
  form.lead label{font-weight:600;font-size:13.5px;color:var(--muted)}
  form.lead input,form.lead textarea{width:100%;padding:13px 15px;border:1px solid var(--line);border-radius:var(--btn);background:var(--bg);color:var(--text);font:inherit;font-size:15px}
  form.lead input:focus,form.lead textarea:focus{outline:none;border-color:var(--primary);box-shadow:0 0 0 3px var(--p15)}
  form.lead .btn{justify-content:center;margin-top:4px}
  form.lead .ok{display:none;color:var(--primary);font-weight:700;font-size:14px;text-align:center}

  /* footer */
  footer{border-top:1px solid var(--line);padding:54px 0 30px}
  footer .top{display:flex;justify-content:space-between;gap:24px;flex-wrap:wrap;align-items:center}
  footer .soc{display:flex;gap:18px}
  footer .soc a{font-weight:600;font-size:14px;color:var(--muted)}
  footer .soc a:hover{color:var(--primary)}
  footer .copy{margin-top:30px;padding-top:22px;border-top:1px solid var(--line);color:var(--muted);font-size:13px;text-align:center}

  /* reveal animation */
  .reveal{opacity:0;transform:translateY(22px);transition:opacity .7s ease,transform .7s ease}
  .reveal.in{opacity:1;transform:none}
  @media(prefers-reduced-motion:reduce){.reveal{opacity:1;transform:none}.orb,.float-a,.float-b,.ring{animation:none}}

  @media(max-width:860px){
    nav.main{display:none}.burger{display:block}
    .hero.split .wrap,.about .wrap,.contact .wrap{grid-template-columns:1fr}
    .hero .wrap{padding:60px 24px 72px}
    .stats{grid-template-columns:1fr;gap:26px;margin-top:-26px}
    .about .art{order:-1}
  }
</style>
</head>
<body data-style="${style}">
<header><div class="wrap">
  <a class="brand" href="#top">${logoImg}<span>${name}</span></a>
  <nav class="main">
    <a href="#services">Services</a>
    <a href="#about">About</a>
    ${reviews.length ? '<a href="#reviews">Reviews</a>' : ''}
    <a href="#contact">Contact</a>
    <a class="btn nav-cta" href="${ctaLink}" ${ctaAttr}>${ctaText}</a>
  </nav>
  <button class="burger" aria-label="Menu" onclick="document.querySelector('nav.main').style.display='flex'">☰</button>
</div></header>

<main id="top">
<section class="hero ${heroStyle}">
  ${tok.deco === 'grid' ? '<div class="hero-grid"></div>' : '<div class="orbs"><span class="orb o1"></span><span class="orb o2"></span><span class="orb o3"></span></div>'}
  <div class="wrap">
    <div class="hero-copy">
      ${tagline ? `<span class="eyebrow">${tagline}</span>` : ''}
      <h1>${esc(s.hero?.headline || s.name || 'Welcome')}</h1>
      <p class="sub">${esc(s.hero?.subheadline || '')}</p>
      <div class="actions">
        <a class="btn" href="${ctaLink}" ${ctaAttr}>${ctaText}</a>
        <a class="btn ghost" href="#services">Explore</a>
      </div>
    </div>
    ${heroStyle === 'split' ? heroVisual : ''}
  </div>
  ${heroStyle !== 'split' ? `<div class="wrap" style="padding-top:0">${heroVisual}</div>` : ''}
</section>

${stats.length ? `<div class="wrap"><div class="stats">${statCards}</div></div>` : ''}

<section id="about" class="about"><div class="wrap">
  <div class="copy">
    <span class="eyebrow">About us</span>
    <h2>Why ${name}</h2>
    <p>${esc(s.about || `At ${s.name || 'our business'}, we care about getting it right for you, every time.`)}</p>
    <ul class="checks">
      <li><span class="tick">✓</span> Trusted by hundreds of happy customers</li>
      <li><span class="tick">✓</span> Friendly, on-time and reliable</li>
      <li><span class="tick">✓</span> Clear pricing, no surprises</li>
    </ul>
  </div>
  <div class="art reveal">
    <span class="ring"></span>
    ${s.hero?.imageUrl ? `<img src="${esc(s.hero.imageUrl)}" alt="${name}">` : `<span class="glyph">${esc(services[0]?.icon || '✨')}</span>`}
  </div>
</div></section>

${services.length ? `<section id="services"><div class="wrap">
  <div class="sec-head"><span class="eyebrow">What we do</span><h2>Our services</h2><p>Everything you need, done with care and craft.</p></div>
  <div class="grid">${serviceCards}</div>
</div></section>` : ''}

${reviews.length ? `<section id="reviews" class="reviews"><div class="wrap">
  <div class="sec-head"><span class="eyebrow">Loved by customers</span><h2>What people say</h2><p>Real words from people we've worked with.</p></div>
  <div class="grid">${reviewCards}</div>
</div></section>` : ''}

<section><div class="wrap">
  <div class="band reveal">
    <h2>Ready to get started?</h2>
    <p>Reach out today — we'd love to help. Quick replies, friendly service, real results.</p>
    <a class="btn" href="${ctaLink}" ${ctaAttr}>${ctaText}</a>
  </div>
</div></section>

<section id="contact" class="contact"><div class="wrap">
  <div>
    <span class="eyebrow">Contact</span>
    <h2>Get in touch</h2>
    <p style="color:var(--muted);margin-top:12px">Have a question or ready to book? Send a message and we'll get right back to you.</p>
    <div class="bits">${contactBits || '<span><span class="ci">💬</span>Contact us anytime.</span>'}</div>
  </div>
  <form class="lead" onsubmit="return sendLead(event)">
    <div><label>Your name</label><input name="name" required placeholder="Jane Doe" /></div>
    <div><label>Phone or email</label><input name="contact" required placeholder="How can we reach you?" /></div>
    <div><label>Message</label><textarea name="msg" rows="3" placeholder="Tell us what you need…"></textarea></div>
    <button class="btn" type="submit">Send message</button>
    <div class="ok" id="leadok">✓ Thanks! Opening ${waLink ? 'WhatsApp' : 'your email'}…</div>
  </form>
</div></section>
</main>

<footer><div class="wrap">
  <div class="top">
    <a class="brand" href="#top">${logoImg}<span>${name}</span></a>
    ${socialLinks ? `<div class="soc">${socialLinks}</div>` : ''}
  </div>
  <div class="copy">© ${new Date().getFullYear()} ${name}. All rights reserved. · Built with NovoX Media</div>
</div></footer>

<script>
(function(){
  // scroll reveal
  var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target);}})},{threshold:.14});
  document.querySelectorAll('.reveal').forEach(function(el){io.observe(el);});
  // animated count-up
  function run(el){var to=parseFloat(el.getAttribute('data-count'));if(isNaN(to))return;var suf=el.getAttribute('data-suffix')||'';var dec=(el.getAttribute('data-count').indexOf('.')>-1)?1:0;var t0=null,dur=1400;
    function step(ts){if(!t0)t0=ts;var p=Math.min((ts-t0)/dur,1);var v=(to*(1-Math.pow(1-p,3)));el.textContent=(dec?v.toFixed(1):Math.round(v).toLocaleString())+suf;if(p<1)requestAnimationFrame(step);}
    requestAnimationFrame(step);}
  var sio=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){run(e.target);sio.unobserve(e.target);}})},{threshold:.5});
  document.querySelectorAll('.num[data-count]').forEach(function(el){sio.observe(el);});
  // contact form -> WhatsApp / email
  var WA=${J(wa)}, MAIL=${J(s.contact?.email || '')}, BIZ=${J(s.name || 'your business')};
  window.sendLead=function(ev){ev.preventDefault();var f=ev.target;var n=f.name.value,c=f.contact.value,m=f.msg.value;
    var text='Hi '+BIZ+', I am '+n+' ('+c+').'+(m?' '+m:'');
    var url=WA?('https://wa.me/'+WA+'?text='+encodeURIComponent(text)):(MAIL?('mailto:'+MAIL+'?subject='+encodeURIComponent('Enquiry from '+n)+'&body='+encodeURIComponent(text)):'');
    document.getElementById('leadok').style.display='block';
    if(url){setTimeout(function(){window.open(url,'_blank');},350);}
    f.reset();return false;};
})();
</script>
</body>
</html>`;
}
