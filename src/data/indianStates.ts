export interface IndianStateMeta {
  code: string;
  nameEn: string;
  nameTa: string;
  type: 'state' | 'union_territory';
  recommendedLangs: string[];
  sampleDistricts: string[];
}

export const INDIAN_STATES: IndianStateMeta[] = [
  { code: 'ALL', nameEn: 'All India', nameTa: 'இந்தியா முழுவதும்', type: 'state', recommendedLangs: ['en', 'ta', 'hi'], sampleDistricts: [] },
  { code: 'IN-TN', nameEn: 'Tamil Nadu', nameTa: 'தமிழ்நாடு', type: 'state', recommendedLangs: ['ta', 'en'], sampleDistricts: ['Chennai', 'Coimbatore', 'Madurai', 'Tirunelveli', 'Tiruchirappalli', 'Salem', 'Erode', 'Vellore', 'Thanjavur', 'Thoothukudi', 'Kanyakumari'] },
  { code: 'IN-PY', nameEn: 'Puducherry', nameTa: 'புதுச்சேரி', type: 'union_territory', recommendedLangs: ['ta', 'en'], sampleDistricts: ['Puducherry', 'Karaikal', 'Mahe', 'Yanam'] },
  { code: 'IN-KL', nameEn: 'Kerala', nameTa: 'கேரளா', type: 'state', recommendedLangs: ['ml', 'en'], sampleDistricts: ['Thiruvananthapuram', 'Ernakulam', 'Kozhikode', 'Thrissur'] },
  { code: 'IN-KA', nameEn: 'Karnataka', nameTa: 'கர்நாடகா', type: 'state', recommendedLangs: ['kn', 'en'], sampleDistricts: ['Bengaluru Urban', 'Mysuru', 'Mangaluru', 'Hubballi-Dharwad'] },
  { code: 'IN-AP', nameEn: 'Andhra Pradesh', nameTa: 'ஆந்திரப் பிரதேசம்', type: 'state', recommendedLangs: ['te', 'en'], sampleDistricts: ['Visakhapatnam', 'Vijayawada', 'Tirupati', 'Guntur'] },
  { code: 'IN-TG', nameEn: 'Telangana', nameTa: 'தெலங்கானா', type: 'state', recommendedLangs: ['te', 'ur', 'en'], sampleDistricts: ['Hyderabad', 'Warangal', 'Nizamabad', 'Karimnagar'] },
  { code: 'IN-MH', nameEn: 'Maharashtra', nameTa: 'மகாராஷ்டிரா', type: 'state', recommendedLangs: ['mr', 'hi', 'en'], sampleDistricts: ['Mumbai', 'Pune', 'Nagpur', 'Nashik'] },
  { code: 'IN-GJ', nameEn: 'Gujarat', nameTa: 'குஜராத்', type: 'state', recommendedLangs: ['gu', 'hi', 'en'], sampleDistricts: ['Ahmedabad', 'Surat', 'Vadodara', 'Rajkot'] },
  { code: 'IN-DL', nameEn: 'Delhi (NCT)', nameTa: 'டெல்லி', type: 'union_territory', recommendedLangs: ['hi', 'en'], sampleDistricts: ['Central Delhi', 'New Delhi', 'South Delhi', 'East Delhi'] },
  { code: 'IN-WB', nameEn: 'West Bengal', nameTa: 'மேற்கு வங்காளம்', type: 'state', recommendedLangs: ['bn', 'en'], sampleDistricts: ['Kolkata', 'Howrah', 'Darjeeling', 'Siliguri'] },
  { code: 'IN-UP', nameEn: 'Uttar Pradesh', nameTa: 'உத்தரப் பிரதேசம்', type: 'state', recommendedLangs: ['hi', 'ur', 'en'], sampleDistricts: ['Lucknow', 'Varanasi', 'Kanpur', 'Prayagraj'] },
  { code: 'IN-RJ', nameEn: 'Rajasthan', nameTa: 'ராஜஸ்தான்', type: 'state', recommendedLangs: ['hi', 'en'], sampleDistricts: ['Jaipur', 'Jodhpur', 'Udaipur', 'Kota'] },
  { code: 'IN-MP', nameEn: 'Madhya Pradesh', nameTa: 'மத்தியப் பிரதேசம்', type: 'state', recommendedLangs: ['hi', 'en'], sampleDistricts: ['Bhopal', 'Indore', 'Gwalior', 'Jabalpur'] },
  { code: 'IN-BR', nameEn: 'Bihar', nameTa: 'பீகார்', type: 'state', recommendedLangs: ['hi', 'mai', 'en'], sampleDistricts: ['Patna', 'Gaya', 'Muzaffarpur', 'Bhagalpur'] },
  { code: 'IN-OR', nameEn: 'Odisha', nameTa: 'ஒடிசா', type: 'state', recommendedLangs: ['or', 'en'], sampleDistricts: ['Bhubaneswar', 'Cuttack', 'Puri', 'Rourkela'] },
  { code: 'IN-PB', nameEn: 'Punjab', nameTa: 'பஞ்சாப்', type: 'state', recommendedLangs: ['pa', 'en'], sampleDistricts: ['Amritsar', 'Ludhiana', 'Jalandhar', 'Patiala'] },
  { code: 'IN-HR', nameEn: 'Haryana', nameTa: 'ஹரியானா', type: 'state', recommendedLangs: ['hi', 'pa', 'en'], sampleDistricts: ['Gurugram', 'Faridabad', 'Panipat', 'Ambala'] },
  { code: 'IN-AS', nameEn: 'Assam', nameTa: 'அசாம்', type: 'state', recommendedLangs: ['as', 'brx', 'en'], sampleDistricts: ['Guwahati', 'Dibrugarh', 'Silchar', 'Jorhat'] },
  { code: 'IN-JH', nameEn: 'Jharkhand', nameTa: 'ஜார்க்கண்ட்', type: 'state', recommendedLangs: ['hi', 'sat', 'en'], sampleDistricts: ['Ranchi', 'Jamshedpur', 'Dhanbad'] },
  { code: 'IN-CT', nameEn: 'Chhattisgarh', nameTa: 'சத்தீஸ்கர்', type: 'state', recommendedLangs: ['hi', 'en'], sampleDistricts: ['Raipur', 'Bilaspur', 'Durg'] },
  { code: 'IN-GA', nameEn: 'Goa', nameTa: 'கோவா', type: 'state', recommendedLangs: ['kok', 'mr', 'en'], sampleDistricts: ['North Goa', 'South Goa'] },
  { code: 'IN-HP', nameEn: 'Himachal Pradesh', nameTa: 'ஹிமாச்சலப் பிரதேசம்', type: 'state', recommendedLangs: ['hi', 'en'], sampleDistricts: ['Shimla', 'Kangra', 'Mandi'] },
  { code: 'IN-UT', nameEn: 'Uttarakhand', nameTa: 'உத்தரகாண்ட்', type: 'state', recommendedLangs: ['hi', 'en'], sampleDistricts: ['Dehradun', 'Haridwar', 'Nainital'] },
  { code: 'IN-TR', nameEn: 'Tripura', nameTa: 'திரிபுரா', type: 'state', recommendedLangs: ['bn', 'en'], sampleDistricts: ['Agartala'] },
  { code: 'IN-MN', nameEn: 'Manipur', nameTa: 'மணிப்பூர்', type: 'state', recommendedLangs: ['mni', 'en'], sampleDistricts: ['Imphal East', 'Imphal West'] },
  { code: 'IN-ML', nameEn: 'Meghalaya', nameTa: 'மேகாலயா', type: 'state', recommendedLangs: ['en'], sampleDistricts: ['Shillong'] },
  { code: 'IN-NL', nameEn: 'Nagaland', nameTa: 'நாகாலாந்து', type: 'state', recommendedLangs: ['en'], sampleDistricts: ['Kohima', 'Dimapur'] },
  { code: 'IN-MZ', nameEn: 'Mizoram', nameTa: 'மிசோரம்', type: 'state', recommendedLangs: ['en'], sampleDistricts: ['Aizawl'] },
  { code: 'IN-AR', nameEn: 'Arunachal Pradesh', nameTa: 'அருணாச்சலப் பிரதேசம்', type: 'state', recommendedLangs: ['en', 'hi'], sampleDistricts: ['Itanagar'] },
  { code: 'IN-SK', nameEn: 'Sikkim', nameTa: 'சிக்கிம்', type: 'state', recommendedLangs: ['ne', 'en'], sampleDistricts: ['Gangtok'] },
  { code: 'IN-CH', nameEn: 'Chandigarh', nameTa: 'சண்டிகர்', type: 'union_territory', recommendedLangs: ['pa', 'hi', 'en'], sampleDistricts: ['Chandigarh'] },
  { code: 'IN-JK', nameEn: 'Jammu and Kashmir', nameTa: 'ஜம்மு காஷ்மீர்', type: 'union_territory', recommendedLangs: ['ks', 'doi', 'ur', 'en'], sampleDistricts: ['Srinagar', 'Jammu'] },
  { code: 'IN-LA', nameEn: 'Ladakh', nameTa: 'லடாக்', type: 'union_territory', recommendedLangs: ['hi', 'ur', 'en'], sampleDistricts: ['Leh', 'Kargil'] },
  { code: 'IN-AN', nameEn: 'Andaman and Nicobar Islands', nameTa: 'அந்தமான் நிக்கோபார்', type: 'union_territory', recommendedLangs: ['hi', 'ta', 'bn', 'en'], sampleDistricts: ['Sri Vijaya Puram'] },
  { code: 'IN-DN', nameEn: 'Dadra & Nagar Haveli and Daman & Diu', nameTa: 'தாத்ரா & நாகர் ஹவேலி', type: 'union_territory', recommendedLangs: ['gu', 'hi', 'mr', 'en'], sampleDistricts: ['Daman', 'Silvassa'] },
  { code: 'IN-LD', nameEn: 'Lakshadweep', nameTa: 'லட்சத்தீவு', type: 'union_territory', recommendedLangs: ['ml', 'en'], sampleDistricts: ['Kavaratti'] },
];

export function getLocationRecommendation(stateCode: string): {
  recommendedPhase1: ('en' | 'ta')[];
  noteEn: string;
  noteTa: string;
} {
  if (stateCode === 'IN-TN' || stateCode === 'IN-PY') {
    return {
      recommendedPhase1: ['ta', 'en'],
      noteEn: 'Regional match: Tamil + English recommended for Tamil Nadu / Puducherry audiences. (Note: organic posts do not guarantee geographic reach.)',
      noteTa: 'பகுதி பரிந்துரை: தமிழ்நாடு / புதுச்சேரி மக்களுக்கு தமிழ் + ஆங்கிலம் பரிந்துரைக்கப்படுகிறது. (குறிப்பு: இயல்பான பதிவுகள் புவியியல் வரம்பை உறுதி செய்யாது.)',
    };
  }
  if (stateCode === 'ALL') {
    return {
      recommendedPhase1: ['en', 'ta'],
      noteEn: 'All-India opportunity: English + Tamil ready in Phase 1; Phase 2 adds all 22 scheduled Indian languages.',
      noteTa: 'இந்தியா முழுவதற்கும்: நிலை 1-ல் ஆங்கிலம் + தமிழ் தயார்; நிலை 2-ல் 22 இந்திய மொழிகளும் சேர்க்கப்படும்.',
    };
  }
  const state = INDIAN_STATES.find((s) => s.code === stateCode);
  return {
    recommendedPhase1: ['en'],
    noteEn: `Target state: ${state?.nameEn ?? stateCode}. Phase 1 supports English & Tamil; additional regional languages (${state?.recommendedLangs.join(', ')}) arrive in Phase 2.`,
    noteTa: `இலக்கு மாநிலம்: ${state?.nameTa ?? stateCode}. நிலை 1-ல் ஆங்கிலம் & தமிழ்; பிற மாநில மொழிகள் நிலை 2-ல் சேர்க்கப்படும்.`,
  };
}
