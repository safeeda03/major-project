const cache = new Map();

async function search(query) {
  const key = query.toLowerCase();
  const saved = cache.get(key);
  if (saved?.expires > Date.now()) return saved.matches;
  const url = new URL('https://photon.komoot.io/api/');
  url.search = new URLSearchParams({ q: query, lang: 'en', limit: '6' });
  const res = await fetch(url, { signal: AbortSignal.timeout(6500) });
  if (!res.ok) throw Error('Location service unavailable');
  const { features } = await res.json();
  const matches = [];
  for (const feature of features) {
    const p = feature.properties;
    if (p?.countrycode?.toUpperCase() !== 'IN' || feature.geometry?.type !== 'Point') continue;
    const [longitude, latitude] = feature.geometry.coordinates;
    if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
        !Number.isFinite(longitude) || Math.abs(longitude) > 180) continue;
    const label = [...new Set([p.name, p.street, p.district, p.city, p.county, p.state, p.postcode].filter(Boolean))].join(', ');
    if (label) matches.push({ label, latitude, longitude });
  }
  if (cache.size >= 200) cache.delete(cache.keys().next().value);
  cache.set(key, { matches, expires: Date.now() + 3600000 });
  return matches;
}

module.exports = async function locateCentre(req, res) {
  if (req.user?.role !== 'supervisor') return res.sendStatus(403);
  const name = String(req.body?.name || '').trim();
  const address = String(req.body?.address || '').trim();
  if (address.length < 3 || address.length > 300 || name.length > 150) {
    return res.status(400).json({ message: 'Check the centre name and address.' });
  }
  try {
    const matches = name ? await search(name + ', ' + address) : [];
    if (matches.length) return res.json({ matches, areaOnly: false });
    return res.json({ matches: await search(address), areaOnly: true });
  } catch {
    return res.status(503).json({ message: 'Search unavailable. Choose the location on the map.' });
  }
};
