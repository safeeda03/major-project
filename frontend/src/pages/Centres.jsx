import React, { useEffect, useState } from 'react';
import Navbar from '../components/Navbar';
import Sidebar from '../components/Sidebar';
import { counts, MapLink, RiskCount, position } from '../components/CentreRisk';
import { MapContainer, TileLayer, CircleMarker, useMapEvents } from 'react-leaflet';
import { aiAPI, gisAPI } from '../services/api';

const blankForm = { centre_id: '', name: '', address: '', worker_id: '', worker_name: '', worker_phone: '', latitude: '', longitude: '' };

function PickPoint({ onPick, pin, suggested }) {
  const map = useMapEvents({ click: ({ latlng }) => onPick(latlng.wrap()) });
  const lat = pin?.[0], lng = pin?.[1];
  useEffect(() => {
    if (lat == null || lng == null) return;
    if (suggested) map.setView([lat, lng], 16, { animate:false });
    else if (!map.getBounds().contains([lat, lng])) map.panTo([lat, lng]);
  }, [lat, lng, map, suggested]);
  return null;
}

const Centres = () => {
  const [form, setForm] = useState(blankForm);
  const [summary, setSummary] = useState(null);
  const [centres, setCentres] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [lookup, setLookup] = useState(null);
  const [places, setPlaces] = useState([]);
  const [suggested, setSuggested] = useState(null);
  const [hint, setHint] = useState('');
  const [confirmed, setConfirmed] = useState(false);

  function resetLocation() {
    setLookup(null);
    setPlaces([]);
    setSuggested(null);
    setHint('');
    setConfirmed(false);
  }

  function selectPlace(place) {
    setSuggested(place);
    setConfirmed(false);
    setForm(current => ({ ...current, latitude:place.latitude, longitude:place.longitude }));
  }

  useEffect(() => {
    if (!lookup) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const { matches, areaOnly } = await gisAPI.locate(lookup.name, lookup.address, controller.signal);
        if (controller.signal.aborted) return;
        setPlaces(matches);
        if (matches.length) {
          selectPlace(matches[0]);
          setHint(areaOnly ? 'Only the area was found. Move the marker to the centre.' : 'Check that the marker is on the right building.');
        } else setHint('No match found. Add a district or PIN code, or click the map.');
      } catch {
        if (!controller.signal.aborted) setHint('Search unavailable. Click the map to choose the centre.');
      } finally {
        if (!controller.signal.aborted) setLookup(null);
      }
    }, 1100);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [lookup]);

  const loadCentres = async () => {
    setLoading(true);
    aiAPI.getSummary().then(setSummary).catch(() => setSummary(null));
    try { setCentres(await gisAPI.getCentres()); } catch (err) { setError(err.message || 'Could not load centres.'); } finally { setLoading(false); }
  };
  useEffect(() => { loadCentres(); }, []);
  const change = (event) => {
    const { name, value } = event.target;
    const next = { ...form, [name]:value };
    if (name === 'address' || name === 'name') {
      resetLocation();
      next.latitude = next.longitude = '';
      if (next.address.trim().length >= 3 && next.name.trim()) {
        setLookup({ name:next.name, address:next.address });
      }
    } else if (name === 'latitude' || name === 'longitude') resetLocation();
    setForm(next);
  };
  const submit = async (event) => {
    event.preventDefault();
    if (!pin || !confirmed || lookup || saving) return;
    setSaving(true); setError(''); setMessage('');
    try {
      if (editingId) await gisAPI.updateCentre(editingId, form);
      else await gisAPI.createCentre(form);
      resetLocation();
      await loadCentres();
      setForm(blankForm); setEditingId(null); setMessage(editingId ? 'Centre details updated successfully.' : 'Centre details saved successfully.');
    } catch (err) { setError(err.message || `Could not ${editingId ? 'update' : 'save'} centre details.`); } finally { setSaving(false); }
  };
  const editCentre = (centre) => {
    resetLocation();
    setEditingId(centre._id);
    setForm({ centre_id: centre.centre_id || '', name: centre.name || '', address: centre.address || '', worker_id: centre.worker_id || '', worker_name: centre.worker_name || '', worker_phone: centre.worker_phone || '', latitude: centre.latitude ?? '', longitude: centre.longitude ?? '' });
    setError(''); setMessage('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const cancelEdit = () => { resetLocation(); setEditingId(null); setForm(blankForm); setError(''); setMessage(''); };
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredCentres = centres.filter((centre) => [
    centre.centre_id,
    centre.name,
    centre.address,
    centre.worker_name,
    centre.worker_id,
    centre.worker_phone
  ].some((value) => String(value || '').toLowerCase().includes(normalizedQuery)));

  const pin = form.latitude !== '' && form.longitude !== '' && position({
    latitude: Number(form.latitude), longitude: Number(form.longitude),
  });
  const nearby = centres.map(position).find(Boolean);
  return <div className="page"><Navbar /><div className="page-content"><Sidebar role="supervisor" /><main className="main-content">
    <h2>Anganwadi Centres</h2>
    <div className="form-container"><h3>{editingId ? 'Update Centre Details' : 'Upload Centre Details'}</h3><form onSubmit={submit}>
      <Field label="Centre ID"><input name="centre_id" value={form.centre_id} onChange={change} placeholder="e.g. ANG001" required /></Field>
      <Field label="Centre name"><input name="name" maxLength={150} value={form.name} onChange={change} placeholder="e.g. Ward 12 Anganwadi" required /></Field>
      <Field label="Centre address"><textarea name="address" maxLength={300} value={form.address} onChange={change} placeholder="Village, district, state and PIN code" /></Field>
      <small>We use Photon to find the centre by name and address. Enter public centre details only.</small>
      <Field label="Anganwadi Worker ID"><input name="worker_id" value={form.worker_id} onChange={change} placeholder="e.g. AWW001" required /></Field>
      <Field label="Anganwadi worker name"><input name="worker_name" value={form.worker_name} onChange={change} placeholder="Worker's full name" required /></Field>
      <Field label="Anganwadi worker phone number"><input name="worker_phone" type="tel" value={form.worker_phone} onChange={change} placeholder="10-digit phone number" pattern="[0-9]{10}" title="Enter a 10-digit phone number" required /></Field>
      <div style={{gridColumn:'1 / -1'}}>
      <strong>Centre location</strong>
      <p aria-live="polite">{lookup ? 'Finding the centre on the map...' : hint || (pin ? 'Check the marker. Click the map to move it.' : 'Enter the centre name and address, or click the map.')}</p>
      {suggested && <p><strong>Suggested location</strong> {suggested.label}</p>}
      {places.length > 1 && <label>Choose another match
        <select value={places.indexOf(suggested)} onChange={e => selectPlace(places[Number(e.target.value)])}>
          {places.map((p,i) => <option key={i} value={i}>{p.label}</option>)}
        </select>
      </label>}
      <MapContainer key={editingId || (nearby ? 'nearby' : 'new')} center={pin || nearby || [22, 79]} zoom={pin ? 16 : nearby ? 12 : 4}
        style={{height:260, isolation:'isolate'}} scrollWheelZoom={false}>
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' />
        <PickPoint pin={pin} suggested={suggested} onPick={({lat,lng}) => {
          resetLocation();
          setForm(current => ({ ...current, latitude:lat.toFixed(6), longitude:lng.toFixed(6) }));
        }} />
        {pin && <CircleMarker center={pin} radius={9} pathOptions={{color:'#075985',fillOpacity:0.9}} />}
      </MapContainer>
      <details onInvalidCapture={event => { event.currentTarget.open = true; }}>
      <summary>Enter map coordinates manually</summary>
      <Field label="Latitude"><input name="latitude" min="-90" max="90" type="number" step="any" value={form.latitude} onChange={change} placeholder="e.g. 28.6139" required /></Field>
      <Field label="Longitude"><input name="longitude" min="-180" max="180" type="number" step="any" value={form.longitude} onChange={change} placeholder="e.g. 77.2090" required /></Field>
      </details>
      <label style={{display:'flex',gap:8,alignItems:'center',marginTop:14}}>
        <input type="checkbox" style={{width:'auto'}} disabled={!pin || !!lookup} checked={confirmed} onChange={e => setConfirmed(e.target.checked)} required />
        I checked the map. The marker is on the correct centre.
      </label></div>
      <button className="submit-btn" disabled={saving || !confirmed || !pin || !!lookup}>{saving ? 'Saving…' : editingId ? 'Update centre details' : 'Save centre'}</button>{editingId && <button type="button" className="secondary-btn" onClick={cancelEdit}>Cancel</button>}
    </form>{message && <div className="success-message">{message}</div>}{error && <div className="error-message">{error}</div>}</div>
    <div className="form-container records-container records-wide"><h3>Saved Centres ({filteredCentres.length}{normalizedQuery ? ` of ${centres.length}` : ''})</h3><input className="search-input" type="search" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Search by centre ID, name, address, worker, or phone" aria-label="Search saved centres" />{loading ? <p>Loading centres…</p> : <div className="records-table-wrapper"><table className="records-table"><thead><tr><th>Centre ID</th><th>Centre name</th><th>Location</th><th>Worker ID</th><th>Worker name</th><th>Worker phone</th><th>Children at high or critical risk</th><th>Map</th><th>Action</th></tr></thead><tbody>{filteredCentres.length ? filteredCentres.map((centre) => <tr key={centre._id || centre.centre_id}><td>{centre.centre_id}</td><td>{centre.name}</td><td>{centre.address || '—'}</td><td>{centre.worker_id || '—'}</td><td>{centre.worker_name || '—'}</td><td>{centre.worker_phone || '—'}</td><td><RiskCount row={counts(summary, centre.centre_id)} /></td><td><MapLink centre={centre} /></td><td><button type="button" className="edit-btn" onClick={() => editCentre(centre)}>Edit</button></td></tr>) : <tr><td colSpan="9">{normalizedQuery ? 'No centres match your search.' : 'No centre details have been uploaded yet.'}</td></tr>}</tbody></table></div>}</div>
  </main></div></div>;
};

const Field = ({ label, children }) => <div className="form-group"><label>{label}</label>{children}</div>;
export default Centres;
