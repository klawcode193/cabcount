// CabCount build: data/seed-data.json -> public/data/*.json + city pages + sitemap
import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = path.join(root, 'public');
const SITE = 'https://cabcount.app';
const seed = JSON.parse(fs.readFileSync(path.join(root, 'data/seed-data.json'), 'utf8'));
const warnings = [];
const BUILT = new Date();
const checkedPT = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).format(BUILT).replace(' at ', ', ') + ' PT';

const STATUS = {
  live_unsupervised: { label: 'Live – no monitor', color: '#22c55e' },
  live_safety_driver: { label: 'Live – safety driver', color: '#3b82f6' },
  preparing: { label: 'Preparing / Permitted', color: '#f59e0b' },
  testing_sightings: { label: 'Testing / Sightings', color: '#c084fc' },
  requested: { label: 'Requested', color: '#64748b' },
};
// Approximate centroids for reader-requested places (seed has no coords) — map placement only.
const REQ_COORDS = {
  'San Antonio, TX': [29.4241, -98.4936], 'Sydney, AU': [-33.8688, 151.2093],
  'Denver / Weld County, CO': [39.97, -104.9], 'Atlanta, GA': [33.749, -84.388],
  'Jacksonville, FL': [30.3322, -81.6557], 'North Houston metro, TX': [30.1, -95.42],
  'Canada / Toronto': [43.6532, -79.3832], 'South Korea': [37.5665, 126.978],
};
const slugify = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const cities = seed.cities.map(c => {
  if (!STATUS[c.status]) warnings.push(`${c.id}: unknown status ${c.status}`);
  if (c.launched && c.launched.length < 10) warnings.push(`${c.id}: launch date is month-only (${c.launched})`);
  if (c.status.startsWith('live') && !c.service_area_history) warnings.push(`${c.id}: no service-area history (single point only)`);
  const hist = c.service_area_history || (c.service_area_sq_mi ? [{ date: c.service_area_as_of || c.launched, sq_mi: c.service_area_sq_mi }] : []);
  return {
    slug: c.id, name: c.city, region: c.state, country: c.country, lat: c.lat, lng: c.lng,
    status: c.status, status_label: STATUS[c.status]?.label, launched: c.launched || null,
    unsupervised_since: c.unsupervised_since || null, vehicles: c.vehicles || [], cybercab: !!c.cybercab,
    cybercab_public_since: c.cybercab_public_since || null, cybercab_note: c.cybercab_note || null,
    service_area_sq_mi: c.service_area_sq_mi ?? null, service_area_as_of: c.service_area_as_of || null,
    service_area_history: hist, hours: c.hours || null, permit_date: c.permit_date || null,
    permitted_vehicles: c.permitted_vehicles || null, notes: c.notes || null, sources: c.sources || [],
    has_page: true,
  };
});
for (const r of seed.requested_cities_from_x) {
  const co = REQ_COORDS[r.city];
  if (!co) { warnings.push(`requested "${r.city}" has no coordinates – skipped on map`); continue; }
  cities.push({ slug: 'requested-' + slugify(r.city), name: r.city, status: 'requested', status_label: STATUS.requested.label,
    lat: co[0], lng: co[1], requested_on: r.date, sources: [r.url], approx_coords: true, has_page: false });
}
const fleet = seed.fleet_timeseries_texas_registry.map(f => ({ date: f.date, total: f.total ?? null, model_y: f.model_y ?? null, cybercab: f.cybercab ?? null, note: f.note || null }));
fleet.forEach(f => { if (f.total == null || f.cybercab == null || f.model_y == null) warnings.push(`fleet ${f.date}: incomplete breakdown`); });
const latestCyber = [...fleet].reverse().find(f => f.cybercab != null);
const live = cities.filter(c => c.status.startsWith('live'));
const summary = {
  updated: seed.meta.compiled, cities_live: live.length,
  service_sq_mi: live.reduce((a, c) => a + (c.service_area_sq_mi || 0), 0),
  cybercabs_registered: latestCyber?.cybercab ?? null, cybercabs_as_of: latestCyber?.date,
  fleet_total: [...fleet].reverse().find(f => f.total != null)?.total,
  other_metrics: seed.other_metrics,
};
fs.writeFileSync(path.join(out, 'data/cities.json'), JSON.stringify({ updated: seed.meta.compiled, last_checked: BUILT.toISOString(), last_checked_pt: checkedPT, numbers_last_changed: seed.meta.compiled, statuses: STATUS, summary, cities }, null, 2));
fs.writeFileSync(path.join(out, 'data/fleet.json'), JSON.stringify({ updated: seed.meta.compiled, last_checked: BUILT.toISOString(), last_checked_pt: checkedPT, numbers_last_changed: seed.meta.compiled, basis: 'Texas DMV registrations (not confirmed active vehicles)', sources: seed.fleet_sources, series: fleet }, null, 2));

// ---------- templates ----------
const fmtDate = d => { if (!d) return '—'; const [y, m, dd] = d.split('-'); const M = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+m - 1]; return dd ? `${M} ${+dd}, ${y}` : `${M} ${y}`; };
const head = ({ title, desc, url, img = "/assets/og.png", extraHead = "" }) => `<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${SITE}${url}"><meta name="theme-color" content="#0b0f17">
<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="icon" href="/favicon.ico" sizes="32x32"><link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
<meta property="og:type" content="website"><meta property="og:site_name" content="CabCount"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${SITE}${url}"><meta property="og:image" content="${SITE}${img}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${SITE}${img}">
${extraHead}<link rel="stylesheet" href="/css/style.css"></head><body>
<header class="nav"><a class="brand" href="/"><img src="/favicon.svg" alt="" width="26" height="26"> CabCount</a>
<nav><a href="/#map">Map</a><a href="/sightings.html">Sightings</a><a href="/about.html">About</a><a href="/privacy.html">Privacy</a></nav></header>`;
const sponsor = `<aside class="card sponsor"><span class="small muted">SPONSOR</span><h3>Sponsor CabCount</h3><p>Sponsorship slots on the homepage and city pages. <a href="/about.html#sponsor">Learn more</a></p></aside>`;
const foot = (scripts = '') => `<footer class="foot"><p>CabCount is an independent tracker. <strong>Not affiliated with Tesla, Inc.</strong> Fleet numbers are registrations; service areas are estimates.</p>
<p>Made by <a href="https://beam42.space" rel="noopener">Beam42</a> · <a href="https://www.youtube.com/@beam42space" rel="noopener">Beam42 on YouTube</a> · <a href="/about.html">About &amp; sources</a> · <a href="/privacy.html">Privacy</a> · <a href="/terms.html">Terms</a> · <a href="/sitemap.xml">Sitemap</a></p></footer>${scripts}</body></html>`;
const freshness = () => `<div class="freshness"><p class="checked">Last checked: <time datetime="${BUILT.toISOString()}">${checkedPT}</time></p><p class="small muted">Numbers last changed: <time datetime="${seed.meta.compiled}">${fmtDate(seed.meta.compiled)}</time></p></div>`;
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
const srcList = s => `<ul class="sources">${s.map(u => `<li><a href="${esc(u)}" rel="noopener nofollow" target="_blank">${esc(host(u))}</a> <span class="muted small">${esc(u.length > 70 ? u.slice(0, 70) + '…' : u)}</span></li>`).join('')}</ul>`;

// ---------- home ----------
fs.writeFileSync(path.join(out, 'index.html'), head({ title: 'CabCount — Is Tesla Robotaxi coming to your city?', desc: `Live tracker of Tesla Robotaxi and Cybercab rollout: ${summary.cities_live} cities live, ${summary.service_sq_mi.toLocaleString()} sq mi of service, ${summary.cybercabs_registered} Cybercabs registered.`, url: "/", extraHead: "<link rel=\"stylesheet\" href=\"/vendor/leaflet.css\">" }) + `
<main>
<section class="hero"><h1>Is Robotaxi coming to <span class="accent">your city?</span></h1>
<p class="lede">Every Tesla Robotaxi city, geofence and Cybercab — tracked, sourced, and mapped.</p>
${freshness()}</section>
<section class="scoreboard">
<div class="stat"><b id="s-live">${summary.cities_live}</b><span>cities live</span></div>
<div class="stat"><b id="s-area">${summary.service_sq_mi.toLocaleString()}</b><span>sq mi of service*</span></div>
<div class="stat"><b id="s-cc">${summary.cybercabs_registered}</b><span>Cybercabs registered†</span></div></section>
<section id="map" class="card mapcard"><div id="leaflet" role="region" aria-label="Map of Robotaxi cities"></div><div id="legend" class="legend"></div></section>
<section class="card"><h2>City status</h2><div id="citylist" class="citylist"></div></section>
<section class="grid2">
<div class="card"><h2>Texas fleet registrations</h2><div class="chartbox"><canvas id="fleetChart" aria-label="Fleet over time"></canvas></div><p class="small muted">† Texas DMV registrations, not cars confirmed in service. As of ${fmtDate(summary.cybercabs_as_of)}.</p></div>
<div class="card"><h2>Service-area growth</h2><div class="chartbox"><canvas id="areaChart" aria-label="Service area over time"></canvas></div><p class="small muted">* Estimated from in-app maps; trackers differ by a few %.</p></div>
</section>
${sponsor}
</main>` + foot('<script src="/vendor/leaflet.js" defer></script><script src="/vendor/chart.umd.min.js" defer></script><script src="/js/home.js" defer></script>'));

// ---------- city pages ----------
const pages = ['/', '/sightings.html', '/about.html', '/privacy.html', '/terms.html'];
for (const c of cities.filter(c => c.has_page)) {
  const st = STATUS[c.status];
  const tl = [];
  if (c.permit_date) tl.push([c.permit_date, `Permit approved${c.permitted_vehicles ? ` for up to ${c.permitted_vehicles.toLocaleString()} vehicles` : ''}`]);
  if (c.launched) tl.push([c.launched, 'Public Robotaxi service launched']);
  if (c.unsupervised_since) tl.push([c.unsupervised_since, 'Rides with no safety monitor begin']);
  if (c.cybercab_public_since) tl.push([c.cybercab_public_since, 'Cybercab enters public service']);
  (c.service_area_history || []).forEach(h => { if (h.date !== c.launched) tl.push([h.date, `Service area ≈ ${h.sq_mi} sq mi${h.note ? ` (${h.note})` : ''}`]); });
  tl.sort((a, b) => a[0].localeCompare(b[0]));
  const place = [c.name, c.region].filter(Boolean).join(', ');
  const desc = `Tesla Robotaxi in ${place}: ${st.label}${c.launched ? `, launched ${fmtDate(c.launched)}` : ''}${c.service_area_sq_mi ? `, ~${c.service_area_sq_mi} sq mi` : ''}.`;
  const html = head({ title: `Tesla Robotaxi in ${place} — status & timeline | CabCount`, desc, url: `/city/${c.slug}.html` }) + `
<main><p class="small"><a href="/">← All cities</a></p>
<section class="hero left"><span class="pill" style="--c:${st.color}">${st.label}</span><h1>Tesla Robotaxi in ${esc(place)}</h1>
<p class="lede">${esc(c.notes || '')}</p>${freshness()}</section>
<section class="scoreboard">
<div class="stat"><b>${c.launched ? fmtDate(c.launched) : '—'}</b><span>launched</span></div>
<div class="stat"><b>${c.service_area_sq_mi ? '~' + c.service_area_sq_mi : '—'}</b><span>sq mi (est.)${c.service_area_as_of ? ', ' + fmtDate(c.service_area_as_of) : ''}</span></div>
<div class="stat"><b>${c.vehicles.length ? esc(c.vehicles.join(' + ')) : '—'}</b><span>vehicles</span></div></section>
${c.cybercab_note ? `<div class="card note"><strong>Cybercab watch:</strong> ${esc(c.cybercab_note)}</div>` : ''}
${c.hours ? `<p class="muted">Hours: ${esc(c.hours)}</p>` : ''}
<section class="grid2"><div class="card"><h2>Timeline</h2>${tl.length ? `<ol class="timeline">${tl.map(([d, t]) => `<li><time>${fmtDate(d)}</time><span>${esc(t)}</span></li>`).join('')}</ol>` : '<p class="muted">No dated milestones yet.</p>'}</div>
<div class="card"><h2>Service area</h2>${c.service_area_history.length ? `<div class="chartbox"><canvas id="cityArea"></canvas></div><p class="small muted">Estimates traced from the Robotaxi app map.</p>` : '<p class="muted">No public service area yet.</p>'}</div></section>
<section class="card"><h2>Sources</h2>${srcList(c.sources)}</section>
${sponsor}</main>
<script type="application/json" id="city-data">${JSON.stringify({ name: c.name, history: c.service_area_history }).replace(/</g, '\\u003c')}</script>` + foot('<script src="/vendor/chart.umd.min.js" defer></script><script src="/js/city.js" defer></script>');
  fs.writeFileSync(path.join(out, 'city', c.slug + '.html'), html);
  pages.push(`/city/${c.slug}.html`);
}

// ---------- sightings ----------
fs.writeFileSync(path.join(out, 'sightings.html'), head({ title: 'Sightings | CabCount', desc: 'How CabCount shows testing and sighting statuses from published sources. The site does not collect sighting reports or visitor details.', url: '/sightings.html' }) + `
<main><section class="hero left"><h1>Sightings</h1>
<p class="lede">Cities marked Testing / Sightings on the map use published reports already compiled into CabCount. This page does not accept photos, locations, or other submissions.</p></section>
<section class="card"><h2>Where a sighting status comes from</h2>
<p>Testing / Sightings is a public-source status, like the other city statuses. It is not a visitor inbox. Open the map to see those cities, then open a city page for the sources behind its status.</p>
<p><a href="/#map">Open the map</a> · <a href="/about.html">How statuses are sourced</a></p></section>
<section class="card"><h2>No submissions</h2>
<p>CabCount does not collect sighting reports or other details from visitors. There is no form on this page.</p></section>
</main>` + foot());

// ---------- about ----------
fs.writeFileSync(path.join(out, 'about.html'), head({ title: 'About CabCount & sources', desc: 'How CabCount tracks Tesla Robotaxi and Cybercab: methodology, sources and disclaimers. Not affiliated with Tesla.', url: '/about.html' }) + `
<main><section class="hero left"><h1>About CabCount</h1><p class="lede">CabCount is an independent, source-linked tracker of Tesla's Robotaxi and Cybercab rollout.</p></section>
<section class="card disclaimer"><h2>Not affiliated with Tesla</h2><p>CabCount is not affiliated with, endorsed by, or sponsored by Tesla, Inc. "Tesla", "Robotaxi" and "Cybercab" are trademarks of their owners.</p></section>
<section class="card"><h2>Methodology</h2><ul>
<li><strong>Fleet numbers are registrations.</strong> Counts come from Texas DMV registration records as summarized by public trackers and news — they are not cars confirmed driving riders.</li>
<li><strong>Service areas are estimates.</strong> Tesla doesn't publish geofence sizes; figures are traced from the in-app map and differ by a few percent between trackers.</li>
<li><strong>Statuses:</strong> ${Object.entries(seed.meta.status_values).map(([k, v]) => `<br><span class="dot" style="--c:${STATUS[k].color}"></span><b>${STATUS[k].label}</b> — ${esc(v)}`).join('')}</li>
<li>Requested cities are reader demand only — they're placed approximately and imply no Tesla activity.</li></ul></section>
<section class="card"><h2>Other metrics</h2><ul><li>Cumulative autonomous Robotaxi miles: ${esc(seed.other_metrics.unsupervised_miles_cumulative.value)} (as of ${fmtDate(seed.other_metrics.unsupervised_miles_cumulative.date)})</li><li>NHTSA Cybercab review: ${esc(seed.other_metrics.nhtsa_cybercab_review.status)}</li>${seed.other_metrics.cybercab_personal_sales ? `<li>Cybercab for personal buyers: ${esc(seed.other_metrics.cybercab_personal_sales.status)}</li>` : ''}${seed.other_metrics.tesla_cybercab_count_texas ? `<li>Cybercabs in Texas (Tesla): ${esc(seed.other_metrics.tesla_cybercab_count_texas.status)}</li>` : ''}${seed.other_metrics.first_responder_plan_update ? `<li>Robotaxi first-responder plan update: ${esc(seed.other_metrics.first_responder_plan_update.status)}</li>` : ''}${seed.other_metrics.rider_app_changes ? `<li>Rider app: ${esc(seed.other_metrics.rider_app_changes.status)}</li>` : ''}</ul></section>
<section class="card"><h2>Sources</h2><h3>Fleet</h3>${srcList(seed.fleet_sources)}<h3>Cities</h3>${srcList([...new Set(seed.cities.flatMap(c => c.sources))])}<h3>Other trackers worth reading</h3>${srcList(seed.existing_trackers_competitors)}</section>
<section class="card" id="privacy"><h2>Privacy</h2><p>CabCount does not take email signups or sighting submissions. Hosting logs, OpenStreetMap map tiles, and a Cloudflare analytics tag the host may insert are described on the <a href="/privacy.html">privacy page</a>.</p></section>
<section class="card" id="sponsor"><h2>Sponsor CabCount</h2><p>Sponsorship slots on the homepage and city pages. CabCount does not take sponsor applications on this website.</p></section>
<p><a href="https://beam42.space">beam42.space</a> · <a href="https://www.youtube.com/@beam42space">Beam42 on YouTube</a></p></main>` + foot());

// ---------- privacy ----------
fs.writeFileSync(path.join(out, 'privacy.html'), head({ title: 'Privacy | CabCount', desc: 'What CabCount does and does not ask from visitors, and which hosting, map, and analytics requests can still occur.', url: '/privacy.html' }) + `
<main><section class="hero left"><h1>Privacy</h1>
<p class="lede">CabCount publishes a tracker of Robotaxi information that is already public. It does not ask visitors for an email address, an account, a sighting report, or other personal details.</p></section>
<section class="card"><h2>What you can do here</h2>
<p>You can read the pages, move the map, and open a city. The city list and charts are drawn from files on this site. There is no search box, account, or form, so the pages have no field that submits what you type.</p></section>
<section class="card"><h2>What a visit can still create</h2>
<ul>
<li><strong>Host logs.</strong> The site is hosted on Cloudflare. A request can be recorded in Cloudflare access and security logs, including IP address, user agent, the URL, and the time. This repository cannot turn those logs off.</li>
<li><strong>Network-error reporting.</strong> Cloudflare may add network-error reporting headers on responses. This site does not set those headers, and it cannot remove headers the host adds.</li>
<li><strong>Web Analytics tag.</strong> Cloudflare Pages can insert a Cloudflare Web Analytics script on the live site. That script is not part of this repository. Responses include a Content Security Policy that allows that script from <span class="muted">static.cloudflareinsights.com</span>, analytics reports back to this site or <span class="muted">cloudflareinsights.com</span>, and map images from OpenStreetMap. Other remote scripts, forms, and frames stay blocked. Turning the tag off entirely is a Cloudflare project setting, not a change in this repository.</li>
<li><strong>Map images.</strong> The homepage map loads tiles from OpenStreetMap (<span class="muted">tile.openstreetmap.org</span>). Your IP address, the map area you view, and this site's address as the referrer are sent to OpenStreetMap so those images can be drawn. Links to sources, Beam42, YouTube, and OpenStreetMap load those sites only if you follow them. Page scripts and styles are files on this site.</li>
</ul>
<p>This page does not say that a visit creates no data. CabCount does not ask you to submit information. Hosting logs, map tiles, and a host-inserted analytics tag can still involve another party.</p>
</section>
<section class="card"><h2>Children under 13</h2>
<p>CabCount is a general-audience informational site. It is not directed to children under 13, and it does not knowingly collect personal information from children under 13. If you believe we have received information from a child under 13, contact us using the contact below and we will delete it.</p></section>
<section class="card"><h2>Contact</h2>
<p>For privacy questions or requests, use the contact listed on the <a href="https://beam42.space/privacy" rel="noopener">Beam42 privacy page</a>. CabCount is made by Beam42.</p></section></main>` + foot());

// ---------- terms ----------
fs.writeFileSync(path.join(out, 'terms.html'), head({ title: 'Terms & Conditions | CabCount', desc: 'Terms for using CabCount, an informational Tesla Robotaxi tracker with no accounts or email collection.', url: '/terms.html' }) + `
<main><section class="hero left"><h1>Terms &amp; Conditions</h1>
<p class="lede">CabCount is an informational tracker of Tesla Robotaxi and Cybercab rollout details that are already public. Using the site means you accept these terms.</p></section>
<section class="card"><h2>What this site is</h2>
<p>CabCount publishes city statuses, estimated service areas, fleet registration counts, and source links. The pages are for general information. They are not Tesla communications, and they are not an offer of rides, vehicles, or other services.</p></section>
<section class="card"><h2>No accounts or email collection</h2>
<p>CabCount does not ask visitors for an email address, an account, a password, a sighting report, or other personal details. There is no signup, alert list, or contact form on this site. You can read the pages, move the map, and open a city without submitting information.</p></section>
<section class="card"><h2>Accuracy</h2>
<p>Fleet numbers are registrations, service areas are estimates, and statuses can lag public reports. Check the linked sources before relying on a figure. CabCount is not affiliated with Tesla, Inc.</p></section>
<section class="card"><h2>Acceptable use</h2>
<p>Use the site as a public information source. Do not attempt to disrupt the pages, scrape them in a way that harms availability, or present CabCount as an official Tesla product.</p></section>
<section class="card"><h2>Privacy</h2>
<p>Hosting logs, map tiles, and a host-inserted analytics tag are described on the <a href="/privacy.html">privacy page</a>.</p></section>
<section class="card"><h2>Contact</h2>
<p>Questions about these terms can go through the contact listed on the <a href="https://beam42.space/privacy" rel="noopener">Beam42 privacy page</a>. CabCount is made by Beam42.</p></section></main>` + foot());

// ---------- 404 ----------
fs.writeFileSync(path.join(out, '404.html'), head({ title: 'Page not found | CabCount', desc: 'That CabCount page does not exist. Return to the Robotaxi tracker homepage.', url: '/404.html', extraHead: '<meta name="robots" content="noindex">' }) + `
<main><section class="hero left"><h1>Page not found</h1>
<p class="lede">That address is not a CabCount page. The tracker homepage still has the map, city list, and latest public figures.</p>
<p><a href="/">Back to CabCount</a></p></section></main>` + foot());

// ---------- sitemap / robots ----------
fs.writeFileSync(path.join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map(p => `  <url><loc>${SITE}${p}</loc><lastmod>${seed.meta.compiled}</lastmod></url>`).join('\n')}\n</urlset>\n`);
fs.writeFileSync(path.join(out, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
console.log(`Built ${pages.length} pages, ${cities.length} map points.`);
if (warnings.length) console.log('Data warnings:\n - ' + warnings.join('\n - '));
