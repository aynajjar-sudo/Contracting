import os
import re
import sys
import json

sys.path.insert(0, '/app/applet/src/data')

from rawOcr1 import PAGE_1, PAGE_2, PAGE_3, PAGE_4, PAGE_5
from rawOcr2 import PAGE_6, PAGE_7, PAGE_8, PAGE_9, PAGE_10
from rawOcr3 import PAGE_11, PAGE_12, PAGE_13, PAGE_14, PAGE_15
from rawOcr4 import PAGE_16, PAGE_17, PAGE_18, PAGE_19, PAGE_20

pages = [
    PAGE_1, PAGE_2, PAGE_3, PAGE_4, PAGE_5,
    PAGE_6, PAGE_7, PAGE_8, PAGE_9, PAGE_10,
    PAGE_11, PAGE_12, PAGE_13, PAGE_14, PAGE_15,
    PAGE_16, PAGE_17, PAGE_18, PAGE_19, PAGE_20
]

COUNTRY_MAP = {
    # Khaled Farouk
    'armenia': 'Armenia',
    'azerbaijan': 'Azerbaijan',
    'lebanon': 'Lebanon',
    'morocco': 'Morocco',
    'russia': 'Russia',
    'tajikistan': 'Tajikistan',
    'turkey': 'Turkey',
    'türkiye': 'Turkey',
    'uzbekistan': 'Uzbekistan',
    
    # Amir Essam
    'saudi arabia': 'Saudi Arabia',
    'saudi': 'Saudi Arabia',
    'ksa': 'Saudi Arabia',
    
    # Tamer Mosaad
    'bahrain': 'Bahrain',
    'egypt': 'Egypt',
    'kuwait': 'Kuwait',
    'oman': 'Oman',
    'qatar': 'Qatar',
    'tunisia': 'Tunisia',
    'tunisie': 'Tunisia',
    
    # Mohamed Badawy
    'thailand': 'Thailand',
    'malaysia': 'Malaysia',
    'indonesia': 'Indonesia',
    'sri lanka': 'Sri Lanka',
    'united arab emirates': 'United Arab Emirates',
    'uae': 'United Arab Emirates',
    'dubai': 'United Arab Emirates',
    'abu dhabi': 'United Arab Emirates',
    
    # Toqa Mohamed
    'cyprus': 'Cyprus',
    'czech republic': 'Czech Republic',
    'czechia': 'Czech Republic',
    'greece': 'Greece',
    'italy': 'Italy',
    'kenya': 'Kenya',
    'maldives': 'Maldives',
    'mauritius': 'Mauritius',
    'reunion': 'Reunion Islands',
    'reunion island': 'Reunion Islands',
    'seychelles': 'Seychelles',
    'spain': 'Spain',
    'switzerland': 'Switzerland',
    'tanzania': 'Tanzania',
    'zanzibar': 'Tanzania',
    'uk': 'United Kingdom',
    'united kingdom': 'United Kingdom',
    
    # Sara Mohamed
    'albania': 'Albania',
    'austria': 'Austria',
    'bosnia & herzegovina': 'Bosnia & Herzegovina',
    'bosnia': 'Bosnia & Herzegovina',
    'denmark': 'Denmark',
    'france': 'France',
    'georgia': 'Georgia',
    'germany': 'Germany',
    'hong kong': 'Hong Kong',
    'hungary': 'Hungary',
    'jordan': 'Jordan',
    'montenegro': 'Montenegro',
    'netherlands': 'Netherlands',
    'north macedonia': 'North Macedonia',
    'macedonia': 'North Macedonia',
    'pakistan': 'Pakistan',
    'philippines': 'Philippines',
    'poland': 'Poland',
    'portugal': 'Portugal',
    'serbia': 'Serbia',
    'singapore': 'Singapore',
    'slovenia': 'Slovenia',
    "côte d’ivoire": "Cote d'Ivoire",
    "cote d'ivoire": "Cote d'Ivoire",
    'kosovo': 'Kosovo',
    'mexico': 'Mexico',
    'dominican republic': 'Dominican Republic',
}

MM_ALLOCATIONS = {
    'Khaled Farouk': ['Armenia', 'Azerbaijan', 'Lebanon', 'Morocco', 'Russia', 'Tajikistan', 'Turkey', 'Uzbekistan'],
    'Amir Essam': ['Saudi Arabia'],
    'Tamer Mosaad': ['Bahrain', 'Egypt', 'Kuwait', 'Oman', 'Qatar', 'Tunisia'],
    'Mohamed Badawy': ['Thailand', 'Malaysia', 'Indonesia', 'Sri Lanka', 'United Arab Emirates'],
    'Toqa Mohamed': ['Cyprus', 'Czech Republic', 'Greece', 'Italy', 'Kenya', 'Maldives', 'Mauritius', 'Reunion Islands', 'Seychelles', 'Spain', 'Switzerland', 'Tanzania', 'United Kingdom'],
    'Sara Mohamed': ['Albania', 'Austria', 'Bosnia & Herzegovina', 'Denmark', 'France', 'Georgia', 'Germany', 'Hong Kong', 'Hungary', 'Jordan', 'Montenegro', 'Netherlands', 'North Macedonia', 'Pakistan', 'Philippines', 'Poland', 'Portugal', 'Serbia', 'Singapore', 'Slovenia', "Cote d'Ivoire", 'Kosovo', 'Mexico', 'Dominican Republic']
}

def get_mm_for_country(country):
    for mm, countries in MM_ALLOCATIONS.items():
        if country in countries:
            return mm
    return 'Amer Alnajjar'

def get_region(country):
    if country in ['Thailand', 'Malaysia', 'Indonesia', 'Sri Lanka', 'Singapore', 'Philippines', 'Hong Kong']:
        return 'APAC'
    if country in ['Mexico', 'Dominican Republic']:
        return 'LATAM'
    return 'EMEA'

def clean_email(raw_contact):
    # Extract email addresses from raw text e.g. "Aida Tadevosyan <Aida.Tadevosyan@Hilton.com>" or multiple separated by ;
    emails = re.findall(r'[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+', raw_contact)
    if emails:
        return '; '.join(list(dict.fromkeys(emails)))
    return raw_contact.strip()

def clean_str(s):
    return s.strip().replace('"', '\\"').replace('\n', ' ')

hotels = []
seen_names = set()
hotel_count = 0

for page_idx, page_str in enumerate(pages):
    lines = page_str.strip().split('\n')
    for line in lines:
        line = line.strip()
        if not line or line.startswith('Chain\t') or line.startswith('Chain Hotel'):
            continue
        parts = [p.strip() for p in line.split('\t')]
        if len(parts) < 6:
            # Maybe less tabs, split by multiple spaces or 2+ spaces
            continue
        chain = parts[0]
        if chain == 'N/A' or chain == 'NA':
            chain = ''
        hotel_name = parts[1]
        contact_person = parts[2]
        designation = parts[3]
        address = parts[4]
        contact_details = parts[5]

        if not hotel_name or hotel_name.lower() in seen_names:
            continue
        seen_names.add(hotel_name.lower())

        # Determine country
        country = 'Other'
        search_text = (address + ' ' + hotel_name).lower()
        for c_key, c_val in sorted(COUNTRY_MAP.items(), key=lambda x: -len(x[0])):
            if re.search(r'\b' + re.escape(c_key) + r'\b', search_text):
                country = c_val
                break

        # Fallback city deduction
        city = ''
        city_candidates = [
            'Yerevan', 'Baku', 'Beirut', 'Jounieh', 'Agadir', 'Marrakech', 'Casablanca', 'Taghazout',
            'St Petersburg', 'Istanbul', 'Trabzon', 'Antalya', 'Bodrum', 'Izmir', 'Fethiye', 'Alanya',
            'Manavgat', 'Samarkand', 'Tashkent', 'Dushanbe', 'Makkah', 'Madinah', 'Riyadh', 'Jeddah',
            'Dammam', 'Al Khobar', 'Abha', 'Khamis Mushait', 'Jazan', 'Hail', 'Taif', 'Buraydah', 'Al Ahsa',
            'Al Hofuf', 'Hafar Al Batin', 'Al Jubail', 'Khafji', 'Al Bahah', 'Al Namas', 'Unaizah',
            'Manama', 'Juffair', 'Seef', 'Muharraq', 'Cairo', 'Giza', 'Alexandria', 'Hurghada',
            'Sharm El Sheikh', 'Luxor', 'Sahl Hasheesh', 'Kuwait City', 'Salmiya', 'Fintas', 'Muscat',
            'Salalah', 'Nizwa', 'Duqm', 'Doha', 'Lusail', 'Al Wakrah', 'Tunis', 'Sfax', 'Hammamet',
            'Bali', 'Seminyak', 'Ubud', 'Kuta', 'Jimbaran', 'Kalutara', 'Tangalle', 'Penang', 'Langkawi',
            'Cameron Highlands', 'Kuala Lumpur', 'Petaling Jaya', 'Port Dickson', 'Bangkok', 'Pattaya',
            'Hua Hin', 'Phuket', 'Krabi', 'Koh Samui', 'Chiang Mai', 'Khao Lak', 'Larnaca', 'Limassol',
            'Paphos', 'Athens', 'Crete', 'Heraklion', 'Chania', 'Santorini', 'Rome', 'Milan', 'Belle Mare',
            'Bel Ombre', 'Grand Baie', 'Le Morne', 'Mahé', 'Praslin', 'London', 'Manchester', 'Cardiff',
            'Slough', 'Plymouth', 'Geneva', 'Zurich', 'Cadiz', 'Barcelona', 'San Roque', 'Zanzibar',
            'Prague', 'Mombasa', 'Cancun', 'Riviera Maya', 'Punta Cana', 'Sarajevo', 'Valletta', 'Sliema',
            'Mellieha', 'Gzira', 'St Julian\'s', 'Manila', 'Makati', 'Budva', 'Petrovac', 'Sveti Stefan',
            'Tirana', 'Vlora', 'Singapore', 'Belgrade', 'Skopje', 'Kolobrzeg', 'Swinoujscie', 'Szklarska Poreba',
            'Ljubljana', 'Amman', 'Aqaba', 'Petra', 'Dead Sea', 'Nice', 'Paris', 'Borjomi', 'Tbilisi',
            'Batumi', 'Amsterdam', 'Düsseldorf', 'Frankfurt', 'Vienna', 'Porto', 'Lisbon', 'Copenhagen',
            'Budapest', 'Islamabad', 'Karachi', 'Lahore', 'Hunza', 'Murree', 'Abidjan'
        ]
        for c in city_candidates:
            if re.search(r'\b' + re.escape(c.lower()) + r'\b', search_text):
                city = c
                break
        if not city:
            city = country

        hotel_count += 1
        h_id = f"prev-h-{hotel_count}"
        email = clean_email(contact_details)
        mm = get_mm_for_country(country)
        reg = get_region(country)
        
        # Star rating: 5 for luxury/resort/palace/hilton/hyatt/marriott/kempinski/ritz, else 4
        stars = 4
        if any(w in (hotel_name + ' ' + chain).lower() for w in ['palace', 'luxury', 'resort', 'kempinski', 'ritz', 'hyatt', 'hilton', 'grand', 'marriott', 'banyan', 'intercontinental', 'five', 'regency']):
            stars = 5

        hotels.append({
            'id': h_id,
            'name': hotel_name,
            'chain': chain,
            'starRating': stars,
            'country': country,
            'city': city,
            'region': reg,
            'address': address,
            'recommendedMarketManager': mm,
            'contactPerson': contact_person,
            'designation': designation,
            'email': email,
            'phone': ''
        })

print(f"Successfully parsed {len(hotels)} unique contracted hotels from 20 pages!")

# Output as TypeScript file
ts_content = """import type { HotelAccount } from '../types/crm.ts';

/**
 * Nirvana Over The World (NOW) - Master Product List of Previously Contracted Hotels
 * Extracted from official Product-list-Nov-2026.pdf
 * Total Properties: """ + str(len(hotels)) + """ Hotels across Global Markets
 */
export const PREVIOUS_CONTRACTED_HOTELS: HotelAccount[] = [
"""

for h in hotels:
    ts_content += f"""  {{
    id: '{h['id']}',
    name: "{clean_str(h['name'])}",
    chain: "{clean_str(h['chain'])}",
    starRating: {h['starRating']},
    country: "{clean_str(h['country'])}",
    city: "{clean_str(h['city'])}",
    region: '{h['region']}',
    address: "{clean_str(h['address'])}",
    currency: 'USD',
    activeContractsCount: 1,
    sourceCatalog: 'global_catalog',
    recommendedMarketManager: "{clean_str(h['recommendedMarketManager'])}",
    contacts: [
      {{
        id: '{h['id']}-c1',
        name: "{clean_str(h['contactPerson'])}",
        role: "{clean_str(h['designation'])}",
        email: "{clean_str(h['email'])}",
        phone: "{clean_str(h['phone'])}",
      }},
    ],
  }},
"""

ts_content += """];
"""

with open('/app/applet/src/data/contractedHotelsProductList.ts', 'w', encoding='utf-8') as f:
    f.write(ts_content)

print("Saved /app/applet/src/data/contractedHotelsProductList.ts")
