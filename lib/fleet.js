// Vehicles and mileage (supabase/vehicles.sql). Same rules as the database, for showing the right buttons.
import { levelOf, groupOf } from '@/lib/levels';
import { canFinance } from '@/lib/billing';

export const canFleet = (p) => canFinance(p) || (levelOf(p) >= 3 && !groupOf(p));
export const canDrivers = (p) => p?.role === 'admin' || groupOf(p) === 'hr' || (levelOf(p) >= 4 && !groupOf(p));
export const CHECK_ITEMS = ['Tires and wheels', 'Lights and signals', 'Brakes', 'Windshield, wipers and mirrors', 'Warning lights or leaks',
  'Seatbelts (and car seats if needed)', 'First aid kit', 'Fire extinguisher', 'Clean inside'];
export const VEHICLE_STATUS = ['Active', 'Out of service', 'Retired'];
