import type { LanguageCode } from '../types/studio';

export interface IndianStateMeta {
  code: string;
  nameEn: string;
  nameTa: string;
  type: 'state' | 'union_territory';
  recommendedLangs: LanguageCode[];
  sampleDistricts: string[];
}

export const INDIAN_STATES: IndianStateMeta[] = [
  { code: 'ALL', nameEn: 'All India', nameTa: 'இந்தியா முழுவதும்', type: 'state', recommendedLangs: ['en', 'hi', 'ta'], sampleDistricts: [] },
  {
    code: 'IN-TN',
    nameEn: 'Tamil Nadu',
    nameTa: 'தமிழ்நாடு',
    type: 'state',
    recommendedLangs: ['ta', 'en'],
    sampleDistricts: [
      'Ariyalur', 'Chengalpattu', 'Chennai', 'Coimbatore', 'Cuddalore', 'Dharmapuri', 'Dindigul',
      'Erode', 'Kallakurichi', 'Kanchipuram', 'Kanyakumari', 'Karur', 'Krishnagiri', 'Madurai',
      'Mayiladuthurai', 'Nagapattinam', 'Namakkal', 'Nilgiris', 'Perambalur', 'Pudukkottai',
      'Ramanathapuram', 'Ranipet', 'Salem', 'Sivaganga', 'Tenkasi', 'Thanjavur', 'Theni',
      'Thoothukudi', 'Tiruchirappalli', 'Tirunelveli', 'Tirupathur', 'Tiruppur', 'Tiruvallur',
      'Tiruvannamalai', 'Tiruvarur', 'Vellore', 'Viluppuram', 'Virudhunagar',
    ],
  },
  { code: 'IN-PY', nameEn: 'Puducherry', nameTa: 'புதுச்சேரி', type: 'union_territory', recommendedLangs: ['ta', 'ml', 'te', 'en'], sampleDistricts: ['Puducherry', 'Karaikal', 'Mahe', 'Yanam'] },
  { code: 'IN-KL', nameEn: 'Kerala', nameTa: 'கேரளா', type: 'state', recommendedLangs: ['ml', 'en'], sampleDistricts: ['Alappuzha', 'Ernakulam', 'Idukki', 'Kannur', 'Kasaragod', 'Kollam', 'Kottayam', 'Kozhikode', 'Malappuram', 'Palakkad', 'Pathanamthitta', 'Thiruvananthapuram', 'Thrissur', 'Wayanad'] },
  { code: 'IN-KA', nameEn: 'Karnataka', nameTa: 'கர்நாடகா', type: 'state', recommendedLangs: ['kn', 'en'], sampleDistricts: ['Bengaluru Urban', 'Bengaluru Rural', 'Belagavi', 'Ballari', 'Dakshina Kannada', 'Dharwad', 'Kalaburagi', 'Mysuru', 'Shivamogga', 'Tumakuru', 'Udupi'] },
  { code: 'IN-AP', nameEn: 'Andhra Pradesh', nameTa: 'ஆந்திரப் பிரதேசம்', type: 'state', recommendedLangs: ['te', 'en'], sampleDistricts: ['Anantapur', 'Chittoor', 'East Godavari', 'Guntur', 'Krishna', 'Kurnool', 'NTR', 'Nellore', 'Prakasam', 'Tirupati', 'Visakhapatnam', 'Vizianagaram'] },
  { code: 'IN-TG', nameEn: 'Telangana', nameTa: 'தெலங்கானா', type: 'state', recommendedLangs: ['te', 'ur', 'en'], sampleDistricts: ['Adilabad', 'Hyderabad', 'Karimnagar', 'Khammam', 'Mahabubnagar', 'Medchal-Malkajgiri', 'Nalgonda', 'Nizamabad', 'Rangareddy', 'Warangal'] },
  { code: 'IN-MH', nameEn: 'Maharashtra', nameTa: 'மகாராஷ்டிரா', type: 'state', recommendedLangs: ['mr', 'hi', 'en'], sampleDistricts: ['Ahmednagar', 'Amravati', 'Chhatrapati Sambhajinagar', 'Kolhapur', 'Mumbai City', 'Mumbai Suburban', 'Nagpur', 'Nashik', 'Pune', 'Solapur', 'Thane'] },
  { code: 'IN-GJ', nameEn: 'Gujarat', nameTa: 'குஜராத்', type: 'state', recommendedLangs: ['gu', 'hi', 'en'], sampleDistricts: ['Ahmedabad', 'Amreli', 'Anand', 'Bhavnagar', 'Gandhinagar', 'Jamnagar', 'Kutch', 'Rajkot', 'Surat', 'Vadodara'] },
  { code: 'IN-DL', nameEn: 'Delhi (NCT)', nameTa: 'டெல்லி', type: 'union_territory', recommendedLangs: ['hi', 'pa', 'ur', 'en'], sampleDistricts: ['Central Delhi', 'East Delhi', 'New Delhi', 'North Delhi', 'North East Delhi', 'North West Delhi', 'Shahdara', 'South Delhi', 'South East Delhi', 'South West Delhi', 'West Delhi'] },
  { code: 'IN-WB', nameEn: 'West Bengal', nameTa: 'மேற்கு வங்காளம்', type: 'state', recommendedLangs: ['bn', 'ne', 'en'], sampleDistricts: ['Alipurduar', 'Bankura', 'Birbhum', 'Cooch Behar', 'Darjeeling', 'Hooghly', 'Howrah', 'Jalpaiguri', 'Kolkata', 'Malda', 'Murshidabad', 'Nadia', 'North 24 Parganas', 'Siliguri'] },
  { code: 'IN-UP', nameEn: 'Uttar Pradesh', nameTa: 'உத்தரப் பிரதேசம்', type: 'state', recommendedLangs: ['hi', 'ur', 'en'], sampleDistricts: ['Agra', 'Aligarh', 'Ayodhya', 'Bareilly', 'Ghaziabad', 'Gorakhpur', 'Jhansi', 'Kanpur Nagar', 'Lucknow', 'Meerut', 'Noida (Gautam Buddha Nagar)', 'Prayagraj', 'Varanasi'] },
  { code: 'IN-RJ', nameEn: 'Rajasthan', nameTa: 'ராஜஸ்தான்', type: 'state', recommendedLangs: ['hi', 'en'], sampleDistricts: ['Ajmer', 'Alwar', 'Bikaner', 'Jaipur', 'Jaisalmer', 'Jodhpur', 'Kota', 'Sikar', 'Udaipur'] },
  { code: 'IN-MP', nameEn: 'Madhya Pradesh', nameTa: 'மத்தியப் பிரதேசம்', type: 'state', recommendedLangs: ['hi', 'en'], sampleDistricts: ['Bhopal', 'Gwalior', 'Indore', 'Jabalpur', 'Rewa', 'Sagar', 'Satna', 'Ujjain'] },
  { code: 'IN-BR', nameEn: 'Bihar', nameTa: 'பீகார்', type: 'state', recommendedLangs: ['hi', 'mai', 'ur', 'en'], sampleDistricts: ['Begusarai', 'Bhagalpur', 'Darbhanga', 'Gaya', 'Madhubani', 'Muzaffarpur', 'Nalanda', 'Patna', 'Purnia'] },
  { code: 'IN-OR', nameEn: 'Odisha', nameTa: 'ஒடிசா', type: 'state', recommendedLangs: ['or', 'en'], sampleDistricts: ['Balasore', 'Berhampur', 'Bhubaneswar (Khordha)', 'Cuttack', 'Koraput', 'Mayurbhanj', 'Puri', 'Rourkela (Sundargarh)', 'Sambalpur'] },
  { code: 'IN-PB', nameEn: 'Punjab', nameTa: 'பஞ்சாப்', type: 'state', recommendedLangs: ['pa', 'hi', 'en'], sampleDistricts: ['Amritsar', 'Bathinda', 'Jalandhar', 'Ludhiana', 'Mohali', 'Patiala', 'Pathankot'] },
  { code: 'IN-HR', nameEn: 'Haryana', nameTa: 'ஹரியானா', type: 'state', recommendedLangs: ['hi', 'pa', 'en'], sampleDistricts: ['Ambala', 'Faridabad', 'Gurugram', 'Hisar', 'Karnal', 'Kurukshetra', 'Panipat', 'Rohtak', 'Sonipat'] },
  { code: 'IN-AS', nameEn: 'Assam', nameTa: 'அசாம்', type: 'state', recommendedLangs: ['as', 'brx', 'bn', 'en'], sampleDistricts: ['Barpeta', 'Cachar (Silchar)', 'Dibrugarh', 'Jorhat', 'Kamrup Metropolitan (Guwahati)', 'Kokrajhar', 'Nagaon', 'Tinsukia'] },
  { code: 'IN-JH', nameEn: 'Jharkhand', nameTa: 'ஜார்க்கண்ட்', type: 'state', recommendedLangs: ['hi', 'sat', 'en'], sampleDistricts: ['Bokaro', 'Deoghar', 'Dhanbad', 'Dumka', 'East Singhbhum (Jamshedpur)', 'Hazaribagh', 'Ranchi'] },
  { code: 'IN-CT', nameEn: 'Chhattisgarh', nameTa: 'சத்தீஸ்கர்', type: 'state', recommendedLangs: ['hi', 'en'], sampleDistricts: ['Bastar', 'Bilaspur', 'Durg', 'Korba', 'Raigarh', 'Raipur'] },
  { code: 'IN-GA', nameEn: 'Goa', nameTa: 'கோவா', type: 'state', recommendedLangs: ['kok', 'mr', 'en'], sampleDistricts: ['North Goa', 'South Goa'] },
  { code: 'IN-HP', nameEn: 'Himachal Pradesh', nameTa: 'ஹிமாச்சலப் பிரதேசம்', type: 'state', recommendedLangs: ['hi', 'en'], sampleDistricts: ['Chamba', 'Hamirpur', 'Kangra', 'Kullu', 'Mandi', 'Shimla', 'Solan'] },
  { code: 'IN-UT', nameEn: 'Uttarakhand', nameTa: 'உத்தரகாண்ட்', type: 'state', recommendedLangs: ['hi', 'sa', 'en'], sampleDistricts: ['Almora', 'Dehradun', 'Haridwar', 'Nainital', 'Pauri Garhwal', 'Udham Singh Nagar'] },
  { code: 'IN-TR', nameEn: 'Tripura', nameTa: 'திரிபுரா', type: 'state', recommendedLangs: ['bn', 'en'], sampleDistricts: ['Dhalai', 'Gomati', 'North Tripura', 'West Tripura (Agartala)'] },
  { code: 'IN-MN', nameEn: 'Manipur', nameTa: 'மணிப்பூர்', type: 'state', recommendedLangs: ['mni', 'en'], sampleDistricts: ['Bishnupur', 'Churachandpur', 'Imphal East', 'Imphal West', 'Thoubal'] },
  { code: 'IN-ML', nameEn: 'Meghalaya', nameTa: 'மேகாலயா', type: 'state', recommendedLangs: ['en'], sampleDistricts: ['East Khasi Hills (Shillong)', 'Ri-Bhoi', 'West Garo Hills (Tura)'] },
  { code: 'IN-NL', nameEn: 'Nagaland', nameTa: 'நாகாலாந்து', type: 'state', recommendedLangs: ['en'], sampleDistricts: ['Dimapur', 'Kohima', 'Mokokchung'] },
  { code: 'IN-MZ', nameEn: 'Mizoram', nameTa: 'மிசோரம்', type: 'state', recommendedLangs: ['en'], sampleDistricts: ['Aizawl', 'Lunglei'] },
  { code: 'IN-AR', nameEn: 'Arunachal Pradesh', nameTa: 'அருணாச்சலப் பிரதேசம்', type: 'state', recommendedLangs: ['en', 'hi'], sampleDistricts: ['Itanagar (Papum Pare)', 'Tawang'] },
  { code: 'IN-SK', nameEn: 'Sikkim', nameTa: 'சிக்கிம்', type: 'state', recommendedLangs: ['ne', 'en'], sampleDistricts: ['Gangtok', 'Namchi'] },
  { code: 'IN-CH', nameEn: 'Chandigarh', nameTa: 'சண்டிகர்', type: 'union_territory', recommendedLangs: ['pa', 'hi', 'en'], sampleDistricts: ['Chandigarh'] },
  { code: 'IN-JK', nameEn: 'Jammu and Kashmir', nameTa: 'ஜம்மு காஷ்மீர்', type: 'union_territory', recommendedLangs: ['ks', 'doi', 'ur', 'en'], sampleDistricts: ['Anantnag', 'Baramulla', 'Jammu', 'Kathua', 'Srinagar', 'Udhampur'] },
  { code: 'IN-LA', nameEn: 'Ladakh', nameTa: 'லடாக்', type: 'union_territory', recommendedLangs: ['hi', 'ur', 'en'], sampleDistricts: ['Kargil', 'Leh'] },
  { code: 'IN-AN', nameEn: 'Andaman and Nicobar Islands', nameTa: 'அந்தமான் நிக்கோபார்', type: 'union_territory', recommendedLangs: ['hi', 'ta', 'bn', 'en'], sampleDistricts: ['Nicobar', 'North and Middle Andaman', 'South Andaman (Sri Vijaya Puram)'] },
  { code: 'IN-DN', nameEn: 'Dadra & Nagar Haveli and Daman & Diu', nameTa: 'தாத்ரா & நாகர் ஹவேலி', type: 'union_territory', recommendedLangs: ['gu', 'hi', 'mr', 'en'], sampleDistricts: ['Dadra & Nagar Haveli (Silvassa)', 'Daman', 'Diu'] },
  { code: 'IN-LD', nameEn: 'Lakshadweep', nameTa: 'லட்சத்தீவு', type: 'union_territory', recommendedLangs: ['ml', 'en'], sampleDistricts: ['Lakshadweep (Kavaratti)'] },
];

export function getSmartLocationRecommendations(
  stateCodes: string[],
  districtNames: string[] = [],
): {
  recommendedLanguages: LanguageCode[];
  noteEn: string;
  noteTa: string;
} {
  const cleanCodes = stateCodes.length > 0 ? stateCodes : ['ALL'];
  if (cleanCodes.includes('ALL')) {
    return {
      recommendedLanguages: ['en', 'hi', 'ta', 'bn', 'te', 'mr'],
      noteEn:
        'All-India opportunity: Recommend broad regional language versions (English, Hindi, Tamil, Bengali, Telugu, Marathi — or select all 23). Organic posts do not guarantee geographic reach.',
      noteTa:
        'இந்தியா முழுவதுமான வாய்ப்பு: பரந்த மொழிப் பதிப்புகள் பரிந்துரைக்கப்படுகின்றன. இயல்பான சமூக வலைதளப் பதிவுகள் புவியியல் வரம்பை உறுதி செய்யாது.',
    };
  }

  const langSet = new Set<LanguageCode>();
  const stateNames: string[] = [];
  for (const code of cleanCodes) {
    const st = INDIAN_STATES.find((s) => s.code === code);
    if (st) {
      stateNames.push(st.nameEn);
      for (const l of st.recommendedLangs) langSet.add(l);
    }
  }
  if (!langSet.has('en')) langSet.add('en');

  const langs = Array.from(langSet);
  const districtNote = districtNames.length > 0 ? ` (${districtNames.join(', ')})` : '';
  return {
    recommendedLanguages: langs,
    noteEn: `Recommended for ${stateNames.join(' + ')}${districtNote}: ${langs.map((l) => l.toUpperCase()).join(', ')}. Location targeting organizes content versions & intended audience, not guaranteed organic platform delivery.`,
    noteTa: `${stateNames.join(' + ')}${districtNote} பகுதிக்குப் பரிந்துரைக்கப்பட்ட மொழிகள்: ${langs.map((l) => l.toUpperCase()).join(', ')}. இடம் தேர்வு உள்ளடக்கப் பதிப்புகளை மட்டுமே நிர்வகிக்கிறது.`,
  };
}

export function getLocationRecommendation(stateCode: string) {
  const res = getSmartLocationRecommendations([stateCode]);
  return {
    recommendedPhase1: res.recommendedLanguages,
    noteEn: res.noteEn,
    noteTa: res.noteTa,
  };
}
