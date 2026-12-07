// B.C. cities, towns and villages (all incorporated municipalities plus larger communities), each with the
// Careers page region it belongs to (Dec 7, 2026). Used for the "City or town" list on job postings and to
// pick the region automatically. Sea-to-Sky and Sunshine Coast go under Metro Vancouver (nearest tab).
const R = {
  'Metro Vancouver': [
    'Anmore', 'Belcarra', 'Bowen Island', 'Burnaby', 'Coquitlam', 'Delta', 'Ladner', 'Tsawwassen', 'Langley (City)', 'Langley (Township)',
    'Aldergrove', 'Fort Langley', 'Lions Bay', 'Maple Ridge', 'New Westminster', 'North Vancouver (City)', 'North Vancouver (District)',
    'Pitt Meadows', 'Port Coquitlam', 'Port Moody', 'Richmond', 'Surrey', 'Cloverdale', 'Vancouver', 'West Vancouver', 'White Rock',
    'Squamish', 'Whistler', 'Pemberton', 'Gibsons', 'Sechelt', 'Roberts Creek', 'Pender Harbour',
  ],
  'Fraser Valley': [
    'Abbotsford', 'Mission', 'Chilliwack', 'Sardis', 'Agassiz', 'Kent', 'Harrison Hot Springs', 'Hope', 'Boston Bar', 'Yale', 'Deroche',
  ],
  'Vancouver Island': [
    'Victoria', 'Saanich', 'Central Saanich', 'North Saanich', 'Sidney', 'Oak Bay', 'Esquimalt', 'View Royal', 'Colwood', 'Langford',
    'Metchosin', 'Highlands', 'Sooke', 'Duncan', 'North Cowichan', 'Ladysmith', 'Lake Cowichan', 'Chemainus', 'Mill Bay', 'Nanaimo',
    'Lantzville', 'Parksville', 'Qualicum Beach', 'Port Alberni', 'Tofino', 'Ucluelet', 'Courtenay', 'Comox', 'Cumberland',
    'Campbell River', 'Gold River', 'Sayward', 'Tahsis', 'Zeballos', 'Port McNeill', 'Port Hardy', 'Port Alice', 'Alert Bay',
    'Salt Spring Island', 'Gabriola Island', 'Powell River',
  ],
  Interior: [
    'Kelowna', 'West Kelowna', 'Lake Country', 'Peachland', 'Vernon', 'Coldstream', 'Armstrong', 'Spallumcheen', 'Enderby', 'Lumby',
    'Salmon Arm', 'Sicamous', 'Revelstoke', 'Golden', 'Penticton', 'Summerland', 'Oliver', 'Osoyoos', 'Keremeos', 'Princeton',
    'Kamloops', 'Chase', 'Barriere', 'Clearwater', 'Logan Lake', 'Merritt', 'Ashcroft', 'Cache Creek', 'Clinton', 'Lillooet',
    'Lytton', 'Sun Peaks', 'Cranbrook', 'Kimberley', 'Fernie', 'Sparwood', 'Elkford', 'Invermere', 'Radium Hot Springs',
    'Canal Flats', 'Creston', 'Nelson', 'Castlegar', 'Trail', 'Rossland', 'Fruitvale', 'Montrose', 'Warfield', 'Salmo', 'Kaslo',
    'Nakusp', 'New Denver', 'Silverton', 'Slocan', 'Grand Forks', 'Greenwood', 'Midway',
  ],
  'Northern BC': [
    'Prince George', 'Quesnel', 'Wells', 'Williams Lake', '100 Mile House', 'Vanderhoof', 'Fort St. James', 'Fraser Lake',
    'Burns Lake', 'Houston', 'Smithers', 'Telkwa', 'Hazelton', 'New Hazelton', 'Terrace', 'Kitimat', 'Prince Rupert', 'Port Edward',
    'Daajing Giids (Queen Charlotte)', 'Masset', 'Port Clements', 'Stewart', 'Mackenzie', 'McBride', 'Valemount', 'Dawson Creek',
    'Pouce Coupe', 'Chetwynd', 'Tumbler Ridge', 'Fort St. John', 'Taylor', 'Hudson\'s Hope', 'Fort Nelson', 'Bella Coola',
  ],
};

export const BC_PLACES = Object.entries(R).flatMap(([region, names]) => names.map((name) => ({ name, region })))
  .sort((a, b) => a.name.localeCompare(b.name));

const norm = (s) => String(s ?? '').toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const INDEX = new Map(BC_PLACES.map((p) => [norm(p.name), p.region]));

// The region for a typed city or town ("Surrey", "Surrey, BC", "surrey (Newton)"). Null when it isn't known.
export function placeRegion(location) {
  const l = norm(String(location ?? '').split(',')[0]);
  if (!l) return null;
  if (INDEX.has(l)) return INDEX.get(l);
  // Longest place name found inside the text, e.g. "Downtown Kelowna".
  let best = null;
  for (const [k, r] of INDEX) if ((` ${l} `).includes(` ${k} `) && (!best || k.length > best.k.length)) best = { k, r };
  return best?.r ?? null;
}
