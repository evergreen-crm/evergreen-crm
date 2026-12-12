'use client';
// Log a trip: a company vehicle shows start / end odometer (start filled from the vehicle); own car shows km.
import { useState } from 'react';

export default function TripForm({ action, homes, defaultHome, today, vehicles, allowOwn }) {
  const first = vehicles[0]?.id ?? (allowOwn ? 'own' : '');
  const [veh, setVeh] = useState(first);
  const [start, setStart] = useState(vehicles[0]?.odometer ?? '');
  const own = veh === 'own';
  const minDay = new Date(Date.parse(today + 'T12:00:00Z') - 60 * 864e5).toISOString().slice(0, 10);
  return (
    <form action={action} className="stack">
      <div className="row">
        <label>Vehicle<select name="vehicle_id" value={veh} onChange={(e) => { setVeh(e.target.value); setStart(vehicles.find((v) => v.id === e.target.value)?.odometer ?? ''); }}>
          {vehicles.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
          {allowOwn && <option value="own">My own car (mileage claim)</option>}
        </select></label>
        <label>House<select name="home_id" defaultValue={defaultHome}>{homes.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select></label>
        <label>Date<input type="date" name="trip_date" defaultValue={today} max={today} min={minDay} required /></label>
      </div>
      {own ? (
        <label>Kilometres driven<input type="number" name="km" step="0.1" min="0.1" max="1999" required style={{ width: 140 }} /></label>
      ) : (
        <div className="row">
          <label>Odometer at start<input type="number" name="start_km" min="0" value={start} onChange={(e) => setStart(e.target.value)} required style={{ width: 140 }} /></label>
          <label>Odometer at end<input type="number" name="end_km" min="0" required style={{ width: 140 }} /></label>
        </div>
      )}
      <label>What the trip was for<input name="purpose" required minLength={3} maxLength={300} placeholder="e.g. School drop-off (J.D.), groceries, dentist (A.B.)" /></label>
      <button>{own ? '🚗 Send the mileage claim' : '🚐 Log the trip'}</button>
    </form>
  );
}
