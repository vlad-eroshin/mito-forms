/**
 * Which columns can be drawn on a map, and how their values name a place.
 *
 * The map outlines identify regions by code, not by name: US states by FIPS code, countries by
 * ISO 3166-1 numeric code. These tables turn the names found in data into those codes.
 */
export type GeoKind = 'us-state' | 'country';

export const GEO_LABEL: Record<GeoKind, string> = { 'us-state': 'US states', country: 'countries' };

// name, postal abbreviation, FIPS code
const US_STATES: [string, string, number][] = [
  ['Alabama', 'AL', 1], ['Alaska', 'AK', 2], ['Arizona', 'AZ', 4], ['Arkansas', 'AR', 5], ['California', 'CA', 6],
  ['Colorado', 'CO', 8], ['Connecticut', 'CT', 9], ['Delaware', 'DE', 10], ['District of Columbia', 'DC', 11],
  ['Florida', 'FL', 12], ['Georgia', 'GA', 13], ['Hawaii', 'HI', 15], ['Idaho', 'ID', 16], ['Illinois', 'IL', 17],
  ['Indiana', 'IN', 18], ['Iowa', 'IA', 19], ['Kansas', 'KS', 20], ['Kentucky', 'KY', 21], ['Louisiana', 'LA', 22],
  ['Maine', 'ME', 23], ['Maryland', 'MD', 24], ['Massachusetts', 'MA', 25], ['Michigan', 'MI', 26],
  ['Minnesota', 'MN', 27], ['Mississippi', 'MS', 28], ['Missouri', 'MO', 29], ['Montana', 'MT', 30],
  ['Nebraska', 'NE', 31], ['Nevada', 'NV', 32], ['New Hampshire', 'NH', 33], ['New Jersey', 'NJ', 34],
  ['New Mexico', 'NM', 35], ['New York', 'NY', 36], ['North Carolina', 'NC', 37], ['North Dakota', 'ND', 38],
  ['Ohio', 'OH', 39], ['Oklahoma', 'OK', 40], ['Oregon', 'OR', 41], ['Pennsylvania', 'PA', 42],
  ['Rhode Island', 'RI', 44], ['South Carolina', 'SC', 45], ['South Dakota', 'SD', 46], ['Tennessee', 'TN', 47],
  ['Texas', 'TX', 48], ['Utah', 'UT', 49], ['Vermont', 'VT', 50], ['Virginia', 'VA', 51], ['Washington', 'WA', 53],
  ['West Virginia', 'WV', 54], ['Wisconsin', 'WI', 55], ['Wyoming', 'WY', 56], ['Puerto Rico', 'PR', 72],
];

// ISO 3166-1 numeric code, then the names it goes by in data
const COUNTRIES: [number, ...string[]][] = [
  [4, 'Afghanistan'], [8, 'Albania'], [12, 'Algeria'], [24, 'Angola'], [32, 'Argentina'], [51, 'Armenia'],
  [36, 'Australia'], [40, 'Austria'], [31, 'Azerbaijan'], [44, 'Bahamas', 'The Bahamas'], [50, 'Bangladesh'],
  [112, 'Belarus'], [56, 'Belgium'], [84, 'Belize'], [204, 'Benin'], [64, 'Bhutan'], [68, 'Bolivia'],
  [70, 'Bosnia and Herzegovina', 'Bosnia'], [72, 'Botswana'], [76, 'Brazil'], [96, 'Brunei'], [100, 'Bulgaria'],
  [854, 'Burkina Faso'], [108, 'Burundi'], [116, 'Cambodia'], [120, 'Cameroon'], [124, 'Canada'],
  [140, 'Central African Republic'], [148, 'Chad'], [152, 'Chile'], [156, 'China'], [170, 'Colombia'],
  [178, 'Congo', 'Republic of the Congo', 'Congo, Rep.'],
  [180, 'Democratic Republic of the Congo', 'DR Congo', 'Congo, Dem. Rep.'], [188, 'Costa Rica'],
  [384, "Cote d'Ivoire", "Côte d'Ivoire", 'Ivory Coast'], [191, 'Croatia'], [192, 'Cuba'], [196, 'Cyprus'],
  [203, 'Czech Republic', 'Czechia'], [208, 'Denmark'], [262, 'Djibouti'], [214, 'Dominican Republic'],
  [218, 'Ecuador'], [818, 'Egypt'], [222, 'El Salvador'], [226, 'Equatorial Guinea'], [232, 'Eritrea'],
  [233, 'Estonia'], [748, 'Eswatini', 'Swaziland'], [231, 'Ethiopia'], [242, 'Fiji'], [246, 'Finland'],
  [250, 'France'], [266, 'Gabon'], [270, 'Gambia', 'The Gambia'], [268, 'Georgia'], [276, 'Germany'], [288, 'Ghana'],
  [300, 'Greece'], [304, 'Greenland'], [320, 'Guatemala'], [324, 'Guinea'], [624, 'Guinea-Bissau'], [328, 'Guyana'],
  [332, 'Haiti'], [340, 'Honduras'], [348, 'Hungary'], [352, 'Iceland'], [356, 'India'], [360, 'Indonesia'],
  [364, 'Iran'], [368, 'Iraq'], [372, 'Ireland'], [376, 'Israel'], [380, 'Italy'], [388, 'Jamaica'], [392, 'Japan'],
  [400, 'Jordan'], [398, 'Kazakhstan'], [404, 'Kenya'], [414, 'Kuwait'], [417, 'Kyrgyzstan', 'Kyrgyz Republic'],
  [418, 'Laos', 'Lao PDR'], [428, 'Latvia'], [422, 'Lebanon'], [426, 'Lesotho'], [430, 'Liberia'], [434, 'Libya'],
  [440, 'Lithuania'], [442, 'Luxembourg'], [807, 'North Macedonia', 'Macedonia'], [450, 'Madagascar'],
  [454, 'Malawi'], [458, 'Malaysia'], [466, 'Mali'], [478, 'Mauritania'], [484, 'Mexico'], [498, 'Moldova'],
  [496, 'Mongolia'], [499, 'Montenegro'], [504, 'Morocco'], [508, 'Mozambique'], [104, 'Myanmar', 'Burma'],
  [516, 'Namibia'], [524, 'Nepal'], [528, 'Netherlands'], [554, 'New Zealand'], [558, 'Nicaragua'], [562, 'Niger'],
  [566, 'Nigeria'], [408, 'North Korea', 'Korea, Dem. Rep.'], [578, 'Norway'], [512, 'Oman'], [586, 'Pakistan'],
  [591, 'Panama'], [598, 'Papua New Guinea'], [600, 'Paraguay'], [604, 'Peru'], [608, 'Philippines'],
  [616, 'Poland'], [620, 'Portugal'], [630, 'Puerto Rico'], [634, 'Qatar'], [642, 'Romania'],
  [643, 'Russia', 'Russian Federation'], [646, 'Rwanda'], [682, 'Saudi Arabia'], [686, 'Senegal'], [688, 'Serbia'],
  [694, 'Sierra Leone'], [703, 'Slovakia', 'Slovak Republic'], [705, 'Slovenia'], [90, 'Solomon Islands'],
  [706, 'Somalia'], [710, 'South Africa'], [410, 'South Korea', 'Korea, Rep.', 'Republic of Korea'],
  [728, 'South Sudan'], [724, 'Spain'], [144, 'Sri Lanka'], [729, 'Sudan'], [740, 'Suriname'], [752, 'Sweden'],
  [756, 'Switzerland'], [760, 'Syria'], [158, 'Taiwan'], [762, 'Tajikistan'], [834, 'Tanzania'], [764, 'Thailand'],
  [626, 'Timor-Leste', 'East Timor'], [768, 'Togo'], [780, 'Trinidad and Tobago'], [788, 'Tunisia'],
  [792, 'Turkey', 'Türkiye'], [795, 'Turkmenistan'], [800, 'Uganda'], [804, 'Ukraine'],
  [784, 'United Arab Emirates', 'UAE'], [826, 'United Kingdom', 'UK', 'Great Britain'],
  [840, 'United States', 'United States of America', 'USA', 'US'], [858, 'Uruguay'], [860, 'Uzbekistan'],
  [548, 'Vanuatu'], [862, 'Venezuela'], [704, 'Vietnam', 'Viet Nam'], [887, 'Yemen'], [894, 'Zambia'],
  [716, 'Zimbabwe'],
];

const key = (value: unknown) => String(value ?? '').trim().toLowerCase();

const STATE_IDS = new Map<string, number>();
for (const [name, abbreviation, id] of US_STATES) {
  STATE_IDS.set(key(name), id);
  STATE_IDS.set(key(abbreviation), id);
}
const COUNTRY_IDS = new Map<string, number>();
for (const [id, ...names] of COUNTRIES) for (const name of names) COUNTRY_IDS.set(key(name), id);

/** The outline code for a place name, or undefined when the name is not one the map knows. */
export const regionId = (kind: GeoKind, value: unknown): number | undefined =>
  (kind === 'us-state' ? STATE_IDS : COUNTRY_IDS).get(key(value));

/** Share of a column's distinct values that must name a place before the column counts as mappable. */
const MATCH_SHARE = 0.7;
const MIN_PLACES = 3;

/**
 * Whether a column's values name places a map can draw. States are tried first: "Georgia" alone
 * is both a state and a country, and a column of states names many more of them.
 */
export function detectGeo(values: Iterable<unknown>): GeoKind | undefined {
  const distinct = Array.from(values).filter(value => typeof value === 'string' && value.trim() !== '');
  if (distinct.length < MIN_PLACES) return undefined;
  for (const kind of ['us-state', 'country'] as const) {
    const matched = distinct.filter(value => regionId(kind, value) !== undefined).length;
    if (matched >= MIN_PLACES && matched / distinct.length >= MATCH_SHARE) return kind;
  }
  return undefined;
}
