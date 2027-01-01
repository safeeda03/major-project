import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MapContainer, TileLayer, CircleMarker, Popup, Tooltip } from 'react-leaflet';
import Navbar from '../components/Navbar';
import Sidebar from '../components/Sidebar';
import { aiAPI, gisAPI } from '../services/api';
import { counts, colors, position, priority, RiskCount } from '../components/CentreRisk';

export default function CentreMap() {
  const [params, setParams] = useSearchParams();
  const selected = params.get('centre');
  const [centres, setCentres] = useState(null);
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');
  const [tileError, setTileError] = useState(false);
  useEffect(() => {
    gisAPI.getCentres().then(setCentres).catch(() => setError('Could not load centres. Please try again.'));
    aiAPI.getSummary().then(setSummary).catch(() => setSummary(false));
  }, []);
  const rows = (centres || []).map(c => ({ ...c, stats: counts(summary, c.centre_id) }))
    .sort((a,b) => (b.stats?.high || 0) - (a.stats?.high || 0));
  const shown = rows.filter(c => (!selected || c.centre_id === selected) && position(c));
  return <div className="page"><Navbar /><div className="page-content">
    <Sidebar role="supervisor" /><main className="main-content">
      <h2>Centre map</h2>
      <p>Choose a centre to see its location. Counts include children only.</p>
      <div className="section">
        <select aria-label="Choose a centre" value={selected || ''} onChange={e => setParams(e.target.value ? { centre: e.target.value } : {})}>
          <option value="">All centres</option>
          {rows.map(c => <option key={c.centre_id} value={c.centre_id}>{c.name} ({c.centre_id})</option>)}
        </select>
        {error && <p role="alert">{error}</p>}
        {summary === false && <p role="alert">Health results are unavailable. You can still view locations.</p>}
        {!centres && !error && <p>Loading centres...</p>}
        {centres && !shown.length && <p>No saved map location for this selection. <Link to="/centres">Check centre details</Link></p>}
        {selected && shown.length > 0 && <p><strong>{shown[0].name}</strong> &middot; {shown[0].address || 'Address missing'}</p>}
        {!!shown.length && <>
          <MapContainer key={selected || 'all'} bounds={shown.map(position)} boundsOptions={{ padding:[32,32], maxZoom:16 }}
            style={{ height:'min(52vh, 460px)', marginTop:16, isolation:'isolate' }}>
            <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              eventHandlers={{ tileerror: () => setTileError(true) }}
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' />
            {shown.map(c => <CircleMarker key={c.centre_id} center={position(c)} radius={11}
              pathOptions={{color:'#fff', weight:2, fillColor:colors[priority(c.stats)], fillOpacity:1}}>
              <Tooltip permanent={!!selected}>{c.name}</Tooltip>
              <Popup><strong>{c.name}</strong><br />{c.address || 'Address missing'}<br />
                High or critical risk: <RiskCount row={c.stats} /><br />
                Growth concerns: {c.stats?.growthConcerns ?? 'Unavailable'}<br />
                Waiting for a check: {c.stats?.pending ?? 'Unavailable'}
              </Popup>
            </CircleMarker>)}
          </MapContainer>
          {tileError && <p>Some map tiles could not load. See the addresses below.</p>}
          <div className="centre-key">{Object.entries(colors).map(([label,color]) =>
            <span key={label}><i style={{background:color}} />{label}</span>)}</div>
          <p>Red means at least one child has high or critical risk. Orange means moderate risk, a growth concern or a missing check. Grey means no results are available.</p>
        </>}
      </div>
      {!!rows.length && <div className="form-container records-container records-wide">
        <h3>Children by centre</h3>
        <p>Centres with the most high-risk children appear first. A child can have both a growth concern and a high risk result.</p>
        <div className="records-table-wrapper"><table className="records-table">
          <thead><tr><th>Centre</th><th>Location</th><th>Children</th><th>High or critical risk</th><th>Growth concerns</th><th>Waiting for a check</th><th>Map</th></tr></thead>
          <tbody>{rows.map(c => <tr key={c.centre_id}>
            <td>{c.name}</td><td>{c.address || 'Address missing'}</td><td>{c.stats?.children ?? '-'}</td>
            <td><RiskCount row={c.stats} /></td><td>{c.stats?.growthConcerns ?? '-'}</td><td>{c.stats?.pending ?? '-'}</td>
            <td>{position(c) ? <button className="edit-btn" onClick={() => { setParams({centre:c.centre_id}); window.scrollTo(0,0); }}>View map</button> : 'Location missing'}</td>
          </tr>)}</tbody>
        </table></div>
      </div>}
    </main></div></div>;
}
