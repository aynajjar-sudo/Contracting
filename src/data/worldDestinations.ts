/**
 * Global World Countries and Destination Cities Database
 * Comprehensive list of all world countries and major travel destination cities.
 */

export interface WorldCountry {
  name: string;
  flag: string;
  currency: string;
  region: 'EMEA' | 'APAC' | 'Americas' | 'LATAM' | 'Africa' | 'Other';
}

export const ALL_WORLD_COUNTRIES: WorldCountry[] = [
  // Primary / Flagship
  { name: 'United Arab Emirates', flag: '🇦🇪', currency: 'AED', region: 'EMEA' },

  // A
  { name: 'Afghanistan', flag: '🇦🇫', currency: 'USD', region: 'EMEA' },
  { name: 'Albania', flag: '🇦🇱', currency: 'EUR', region: 'EMEA' },
  { name: 'Algeria', flag: '🇩🇿', currency: 'USD', region: 'EMEA' },
  { name: 'Andorra', flag: '🇦🇩', currency: 'EUR', region: 'EMEA' },
  { name: 'Angola', flag: '🇦🇴', currency: 'USD', region: 'Africa' },
  { name: 'Antigua and Barbuda', flag: '🇦🇬', currency: 'USD', region: 'Americas' },
  { name: 'Argentina', flag: '🇦🇷', currency: 'USD', region: 'LATAM' },
  { name: 'Armenia', flag: '🇦🇲', currency: 'USD', region: 'EMEA' },
  { name: 'Australia', flag: '🇦🇺', currency: 'AUD', region: 'APAC' },
  { name: 'Austria', flag: '🇦🇹', currency: 'EUR', region: 'EMEA' },
  { name: 'Azerbaijan', flag: '🇦🇿', currency: 'USD', region: 'EMEA' },

  // B
  { name: 'Bahamas', flag: '🇧🇸', currency: 'USD', region: 'Americas' },
  { name: 'Bahrain', flag: '🇧🇭', currency: 'BHD', region: 'EMEA' },
  { name: 'Bangladesh', flag: '🇧🇩', currency: 'USD', region: 'APAC' },
  { name: 'Barbados', flag: '🇧🇧', currency: 'USD', region: 'Americas' },
  { name: 'Belarus', flag: '🇧🇾', currency: 'USD', region: 'EMEA' },
  { name: 'Belgium', flag: '🇧🇪', currency: 'EUR', region: 'EMEA' },
  { name: 'Belize', flag: '🇧🇿', currency: 'USD', region: 'LATAM' },
  { name: 'Benin', flag: '🇧🇯', currency: 'USD', region: 'Africa' },
  { name: 'Bhutan', flag: '🇧🇹', currency: 'USD', region: 'APAC' },
  { name: 'Bolivia', flag: '🇧🇴', currency: 'USD', region: 'LATAM' },
  { name: 'Bosnia and Herzegovina', flag: '🇧🇦', currency: 'EUR', region: 'EMEA' },
  { name: 'Botswana', flag: '🇧🇼', currency: 'USD', region: 'Africa' },
  { name: 'Brazil', flag: '🇧🇷', currency: 'USD', region: 'LATAM' },
  { name: 'Brunei', flag: '🇧🇳', currency: 'USD', region: 'APAC' },
  { name: 'Bulgaria', flag: '🇧🇬', currency: 'EUR', region: 'EMEA' },

  // C
  { name: 'Cambodia', flag: '🇰🇭', currency: 'USD', region: 'APAC' },
  { name: 'Cameroon', flag: '🇨🇲', currency: 'USD', region: 'Africa' },
  { name: 'Canada', flag: '🇨🇦', currency: 'CAD', region: 'Americas' },
  { name: 'Cape Verde', flag: '🇨🇻', currency: 'EUR', region: 'Africa' },
  { name: 'Chile', flag: '🇨🇱', currency: 'USD', region: 'LATAM' },
  { name: 'China', flag: '🇨🇳', currency: 'CNY', region: 'APAC' },
  { name: 'Colombia', flag: '🇨🇴', currency: 'USD', region: 'LATAM' },
  { name: 'Costa Rica', flag: '🇨🇷', currency: 'USD', region: 'LATAM' },
  { name: 'Croatia', flag: '🇭🇷', currency: 'EUR', region: 'EMEA' },
  { name: 'Cuba', flag: '🇨🇺', currency: 'USD', region: 'Americas' },
  { name: 'Cyprus', flag: '🇨🇾', currency: 'EUR', region: 'EMEA' },
  { name: 'Czech Republic', flag: '🇨🇿', currency: 'EUR', region: 'EMEA' },

  // D
  { name: 'Denmark', flag: '🇩🇰', currency: 'EUR', region: 'EMEA' },
  { name: 'Djibouti', flag: '🇩🇯', currency: 'USD', region: 'EMEA' },
  { name: 'Dominica', flag: '🇩🇲', currency: 'USD', region: 'Americas' },
  { name: 'Dominican Republic', flag: '🇩🇴', currency: 'USD', region: 'Americas' },

  // E
  { name: 'Ecuador', flag: '🇪🇨', currency: 'USD', region: 'LATAM' },
  { name: 'Egypt', flag: '🇪🇬', currency: 'USD', region: 'EMEA' },
  { name: 'El Salvador', flag: '🇸🇻', currency: 'USD', region: 'LATAM' },
  { name: 'Estonia', flag: '🇪🇪', currency: 'EUR', region: 'EMEA' },
  { name: 'Ethiopia', flag: '🇪🇹', currency: 'USD', region: 'Africa' },

  // F
  { name: 'Fiji', flag: '🇫🇯', currency: 'USD', region: 'APAC' },
  { name: 'Finland', flag: '🇫🇮', currency: 'EUR', region: 'EMEA' },
  { name: 'France', flag: '🇫🇷', currency: 'EUR', region: 'EMEA' },

  // G
  { name: 'Georgia', flag: '🇬🇪', currency: 'USD', region: 'EMEA' },
  { name: 'Germany', flag: '🇩🇪', currency: 'EUR', region: 'EMEA' },
  { name: 'Ghana', flag: '🇬🇭', currency: 'USD', region: 'Africa' },
  { name: 'Greece', flag: '🇬🇷', currency: 'EUR', region: 'EMEA' },
  { name: 'Grenada', flag: '🇬🇩', currency: 'USD', region: 'Americas' },
  { name: 'Guatemala', flag: '🇬🇹', currency: 'USD', region: 'LATAM' },

  // H
  { name: 'Honduras', flag: '🇭🇳', currency: 'USD', region: 'LATAM' },
  { name: 'Hong Kong', flag: '🇭🇰', currency: 'HKD', region: 'APAC' },
  { name: 'Hungary', flag: '🇭🇺', currency: 'EUR', region: 'EMEA' },

  // I
  { name: 'Iceland', flag: '🇮🇸', currency: 'EUR', region: 'EMEA' },
  { name: 'India', flag: '🇮🇳', currency: 'USD', region: 'APAC' },
  { name: 'Indonesia', flag: '🇮🇩', currency: 'USD', region: 'APAC' },
  { name: 'Iran', flag: '🇮🇷', currency: 'USD', region: 'EMEA' },
  { name: 'Iraq', flag: '🇮🇶', currency: 'USD', region: 'EMEA' },
  { name: 'Ireland', flag: '🇮🇪', currency: 'EUR', region: 'EMEA' },
  { name: 'Italy', flag: '🇮🇹', currency: 'EUR', region: 'EMEA' },
  { name: 'Ivory Coast', flag: '🇨🇮', currency: 'USD', region: 'Africa' },

  // J
  { name: 'Jamaica', flag: '🇯🇲', currency: 'USD', region: 'Americas' },
  { name: 'Japan', flag: '🇯🇵', currency: 'JPY', region: 'APAC' },
  { name: 'Jordan', flag: '🇯🇴', currency: 'USD', region: 'EMEA' },

  // K
  { name: 'Kazakhstan', flag: '🇰🇿', currency: 'USD', region: 'EMEA' },
  { name: 'Kenya', flag: '🇰🇪', currency: 'USD', region: 'Africa' },
  { name: 'Kuwait', flag: '🇰🇼', currency: 'KWD', region: 'EMEA' },
  { name: 'Kyrgyzstan', flag: '🇰🇬', currency: 'USD', region: 'EMEA' },

  // L
  { name: 'Laos', flag: '🇱🇦', currency: 'USD', region: 'APAC' },
  { name: 'Latvia', flag: '🇱🇻', currency: 'EUR', region: 'EMEA' },
  { name: 'Lebanon', flag: '🇱🇧', currency: 'USD', region: 'EMEA' },
  { name: 'Libya', flag: '🇱🇾', currency: 'USD', region: 'EMEA' },
  { name: 'Liechtenstein', flag: '🇱🇮', currency: 'CHF', region: 'EMEA' },
  { name: 'Lithuania', flag: '🇱🇹', currency: 'EUR', region: 'EMEA' },
  { name: 'Luxembourg', flag: '🇱🇺', currency: 'EUR', region: 'EMEA' },

  // M
  { name: 'Madagascar', flag: '🇲🇬', currency: 'USD', region: 'Africa' },
  { name: 'Malaysia', flag: '🇲🇾', currency: 'USD', region: 'APAC' },
  { name: 'Maldives', flag: '🇲🇻', currency: 'USD', region: 'APAC' },
  { name: 'Malta', flag: '🇲🇹', currency: 'EUR', region: 'EMEA' },
  { name: 'Mauritius', flag: '🇲🇺', currency: 'USD', region: 'Africa' },
  { name: 'Mexico', flag: '🇲🇽', currency: 'USD', region: 'LATAM' },
  { name: 'Monaco', flag: '🇲🇨', currency: 'EUR', region: 'EMEA' },
  { name: 'Mongolia', flag: '🇲🇳', currency: 'USD', region: 'APAC' },
  { name: 'Montenegro', flag: '🇲🇪', currency: 'EUR', region: 'EMEA' },
  { name: 'Morocco', flag: '🇲🇦', currency: 'EUR', region: 'EMEA' },

  // N
  { name: 'Namibia', flag: '🇳🇦', currency: 'USD', region: 'Africa' },
  { name: 'Nepal', flag: '🇳🇵', currency: 'USD', region: 'APAC' },
  { name: 'Netherlands', flag: '🇳🇱', currency: 'EUR', region: 'EMEA' },
  { name: 'New Zealand', flag: '🇳🇿', currency: 'NZD', region: 'APAC' },
  { name: 'Nicaragua', flag: '🇳🇮', currency: 'USD', region: 'LATAM' },
  { name: 'Nigeria', flag: '🇳🇬', currency: 'USD', region: 'Africa' },
  { name: 'Norway', flag: '🇳🇴', currency: 'EUR', region: 'EMEA' },

  // O
  { name: 'Oman', flag: '🇴🇲', currency: 'OMR', region: 'EMEA' },

  // P
  { name: 'Pakistan', flag: '🇵🇰', currency: 'USD', region: 'APAC' },
  { name: 'Panama', flag: '🇵🇦', currency: 'USD', region: 'LATAM' },
  { name: 'Paraguay', flag: '🇵🇾', currency: 'USD', region: 'LATAM' },
  { name: 'Peru', flag: '🇵🇪', currency: 'USD', region: 'LATAM' },
  { name: 'Philippines', flag: '🇵🇭', currency: 'USD', region: 'APAC' },
  { name: 'Poland', flag: '🇵🇱', currency: 'EUR', region: 'EMEA' },
  { name: 'Portugal', flag: '🇵🇹', currency: 'EUR', region: 'EMEA' },

  // Q
  { name: 'Qatar', flag: '🇶🇦', currency: 'QAR', region: 'EMEA' },

  // R
  { name: 'Romania', flag: '🇷🇴', currency: 'EUR', region: 'EMEA' },
  { name: 'Rwanda', flag: '🇷🇼', currency: 'USD', region: 'Africa' },

  // S
  { name: 'Saudi Arabia', flag: '🇸🇦', currency: 'SAR', region: 'EMEA' },
  { name: 'Senegal', flag: '🇸🇳', currency: 'USD', region: 'Africa' },
  { name: 'Serbia', flag: '🇷🇸', currency: 'EUR', region: 'EMEA' },
  { name: 'Seychelles', flag: '🇸🇨', currency: 'EUR', region: 'Africa' },
  { name: 'Singapore', flag: '🇸🇬', currency: 'SGD', region: 'APAC' },
  { name: 'Slovakia', flag: '🇸🇰', currency: 'EUR', region: 'EMEA' },
  { name: 'Slovenia', flag: '🇸🇮', currency: 'EUR', region: 'EMEA' },
  { name: 'South Africa', flag: '🇿🇦', currency: 'USD', region: 'Africa' },
  { name: 'South Korea', flag: '🇰🇷', currency: 'USD', region: 'APAC' },
  { name: 'Spain', flag: '🇪🇸', currency: 'EUR', region: 'EMEA' },
  { name: 'Sri Lanka', flag: '🇱🇰', currency: 'USD', region: 'APAC' },
  { name: 'Sweden', flag: '🇸🇪', currency: 'EUR', region: 'EMEA' },
  { name: 'Switzerland', flag: '🇨🇭', currency: 'CHF', region: 'EMEA' },

  // T
  { name: 'Taiwan', flag: '🇹🇼', currency: 'USD', region: 'APAC' },
  { name: 'Tanzania', flag: '🇹🇿', currency: 'USD', region: 'Africa' },
  { name: 'Thailand', flag: '🇹🇭', currency: 'THB', region: 'APAC' },
  { name: 'Tunisia', flag: '🇹🇳', currency: 'EUR', region: 'EMEA' },
  { name: 'Turkey', flag: '🇹🇷', currency: 'EUR', region: 'EMEA' },

  // U
  { name: 'Uganda', flag: '🇺🇬', currency: 'USD', region: 'Africa' },
  { name: 'Ukraine', flag: '🇺🇦', currency: 'EUR', region: 'EMEA' },
  { name: 'United Kingdom', flag: '🇬🇧', currency: 'GBP', region: 'EMEA' },
  { name: 'United States', flag: '🇺🇸', currency: 'USD', region: 'Americas' },
  { name: 'Uruguay', flag: '🇺🇾', currency: 'USD', region: 'LATAM' },
  { name: 'Uzbekistan', flag: '🇺🇿', currency: 'USD', region: 'EMEA' },

  // V
  { name: 'Vatican City', flag: '🇻🇦', currency: 'EUR', region: 'EMEA' },
  { name: 'Venezuela', flag: '🇻🇪', currency: 'USD', region: 'LATAM' },
  { name: 'Vietnam', flag: '🇻🇳', currency: 'USD', region: 'APAC' },

  // Z
  { name: 'Zambia', flag: '🇿🇲', currency: 'USD', region: 'Africa' },
  { name: 'Zimbabwe', flag: '🇿🇼', currency: 'USD', region: 'Africa' },
];

/**
 * Built-in Worldwide Destination Cities dictionary
 * Mapped by country name.
 */
export const WORLD_CITIES_BY_COUNTRY: Record<string, string[]> = {
  'United Arab Emirates': [
    'Dubai',
    'Abu Dhabi',
    'Ras Al Khaimah',
    'Sharjah',
    'Fujairah',
    'Ajman',
    'Umm Al Quwain',
    'Al Ain'
  ],
  'France': [
    'Paris',
    'Nice',
    'Cannes',
    'Lyon',
    'Marseille',
    'Bordeaux',
    'St. Tropez',
    'Monaco / French Riviera'
  ],
  'United Kingdom': [
    'London',
    'Edinburgh',
    'Manchester',
    'Bath',
    'Oxford',
    'Cambridge',
    'Belfast',
    'Glasgow'
  ],
  'Italy': [
    'Rome',
    'Venice',
    'Milan',
    'Florence',
    'Lake Como',
    'Amalfi Coast',
    'Naples',
    'Capri',
    'Palermo'
  ],
  'Spain': [
    'Madrid',
    'Barcelona',
    'Seville',
    'Ibiza',
    'Mallorca',
    'Marbella',
    'Valencia',
    'Malaga'
  ],
  'Japan': [
    'Tokyo',
    'Kyoto',
    'Osaka',
    'Hokkaido',
    'Okinawa',
    'Hakone',
    'Nagoya',
    'Fukuoka'
  ],
  'Thailand': [
    'Bangkok',
    'Phuket',
    'Koh Samui',
    'Chiang Mai',
    'Krabi',
    'Pattaya',
    'Hua Hin'
  ],
  'United States': [
    'New York',
    'Miami',
    'Los Angeles',
    'Las Vegas',
    'San Francisco',
    'Orlando',
    'Chicago',
    'Honolulu',
    'Boston',
    'Washington D.C.'
  ],
  'Egypt': [
    'Cairo',
    'Sharm El Sheikh',
    'Hurghada',
    'Luxor',
    'Aswan',
    'Alexandria',
    'El Gouna',
    'Marsa Alam'
  ],
  'Saudi Arabia': [
    'Riyadh',
    'Jeddah',
    'Al Ula',
    'Makkah',
    'Madinah',
    'Dammam',
    'Khobar',
    'Red Sea Project'
  ],
  'Qatar': [
    'Doha',
    'Al Wakrah',
    'Lusail',
    'Al Khor'
  ],
  'Oman': [
    'Muscat',
    'Salalah',
    'Nizwa',
    'Jabal Akhdar',
    'Musandam'
  ],
  'Jordan': [
    'Amman',
    'Dead Sea',
    'Petra',
    'Aqaba',
    'Wadi Rum'
  ],
  'Turkey': [
    'Istanbul',
    'Antalya',
    'Bodrum',
    'Cappadocia',
    'Izmir',
    'Fethiye',
    'Ankara'
  ],
  'Greece': [
    'Athens',
    'Santorini',
    'Mykonos',
    'Crete',
    'Rhodes',
    'Corfu',
    'Thessaloniki'
  ],
  'Switzerland': [
    'Zurich',
    'Geneva',
    'St. Moritz',
    'Zermatt',
    'Lucerne',
    'Interlaken',
    'Basel'
  ],
  'Germany': [
    'Berlin',
    'Munich',
    'Frankfurt',
    'Hamburg',
    'Cologne',
    'Dusseldorf'
  ],
  'Austria': [
    'Vienna',
    'Salzburg',
    'Innsbruck',
    'Kitzbuhel',
    'Graz'
  ],
  'Indonesia': [
    'Bali',
    'Jakarta',
    'Lombok',
    'Yogyakarta',
    'Komodo Island'
  ],
  'Maldives': [
    'Male',
    'North Male Atoll',
    'South Male Atoll',
    'Baa Atoll',
    'Ari Atoll',
    'Raa Atoll'
  ],
  'Mexico': [
    'Cancun',
    'Riviera Maya',
    'Mexico City',
    'Los Cabos',
    'Puerto Vallarta',
    'Tulum'
  ],
  'Morocco': [
    'Marrakech',
    'Casablanca',
    'Rabat',
    'Fes',
    'Tangier',
    'Agadir'
  ],
  'Netherlands': [
    'Amsterdam',
    'Rotterdam',
    'The Hague',
    'Utrecht'
  ],
  'Portugal': [
    'Lisbon',
    'Porto',
    'Algarve',
    'Madeira',
    'Sintra'
  ],
  'Singapore': [
    'Singapore'
  ],
  'South Africa': [
    'Cape Town',
    'Johannesburg',
    'Kruger National Park',
    'Durban'
  ],
  'Bahrain': [
    'Manama',
    'Muharraq',
    'Riffa'
  ],
  'Kuwait': [
    'Kuwait City',
    'Salmiya',
    'Hawalli'
  ],
  'Cyprus': [
    'Limassol',
    'Paphos',
    'Larnaca',
    'Ayia Napa',
    'Nicosia'
  ],
  'Malaysia': [
    'Kuala Lumpur',
    'Penang',
    'Langkawi',
    'Kota Kinabalu'
  ],
  'Seychelles': [
    'Mahe',
    'Praslin',
    'La Digue'
  ],
  'Mauritius': [
    'Port Louis',
    'Grand Baie',
    'Flic en Flac',
    'Le Morne'
  ],
  'Brazil': [
    'Rio de Janeiro',
    'Sao Paulo',
    'Salvador',
    'Florianopolis'
  ],
  'Argentina': [
    'Buenos Aires',
    'Bariloche',
    'Mendoza',
    'Iguazu'
  ],
  'Australia': [
    'Sydney',
    'Melbourne',
    'Brisbane',
    'Gold Coast',
    'Perth',
    'Cairns'
  ],
  'Canada': [
    'Toronto',
    'Vancouver',
    'Montreal',
    'Banff',
    'Calgary',
    'Quebec City'
  ],
  'China': [
    'Beijing',
    'Shanghai',
    'Guangzhou',
    'Shenzhen',
    'Hangzhou',
    'Chengdu'
  ],
  'Czech Republic': [
    'Prague',
    'Brno',
    'Cesky Krumlov',
    'Karlovy Vary'
  ],
  'Hungary': [
    'Budapest',
    'Debrecen',
    'Lake Balaton'
  ],
  'India': [
    'New Delhi',
    'Mumbai',
    'Goa',
    'Jaipur',
    'Bengaluru',
    'Udaipur',
    'Kerala'
  ],
  'Ireland': [
    'Dublin',
    'Galway',
    'Cork',
    'Killarney'
  ],
  'South Korea': [
    'Seoul',
    'Busan',
    'Jeju Island',
    'Incheon'
  ],
  'Vietnam': [
    'Hanoi',
    'Ho Chi Minh City',
    'Da Nang',
    'Phu Quoc',
    'Hoi An',
    'Nha Trang'
  ],
};

/**
 * Returns unique sorted cities for a country, merging built-in world cities
 * with any custom/existing hotels belonging to that country.
 */
export function getAllCitiesForCountry(
  countryName: string, 
  customHotels: { country: string; city: string }[] = []
): string[] {
  const set = new Set<string>();

  // 1. Add known dictionary cities
  const dictCities = WORLD_CITIES_BY_COUNTRY[countryName] || [];
  dictCities.forEach(c => set.add(c.trim()));

  // 2. Add any cities present in active or catalog hotels
  customHotels.forEach(h => {
    if (h.country && h.country.toLowerCase() === countryName.toLowerCase() && h.city && h.city.trim()) {
      set.add(h.city.trim());
    }
  });

  // If no cities found for this country, provide default capital/major city fallback
  if (set.size === 0) {
    set.add('Central Destination');
  }

  return Array.from(set).sort((a, b) => a.localeCompare(b));
}
