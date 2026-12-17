export type Lang = 'en' | 'hi';

export const translations: Record<Lang, Record<string, string>> = {
  en: {
    brand: 'Green Habit',
    tagline: 'One Nation. One Green Ecosystem.',
    pilotBadge: 'Kanpur Pilot',
    overview: 'Overview',
    habits: 'Log & Verify Habit',
    rewards: 'EcoCoins Rewards',
    civic: 'Civic GIS Map',
    dharti: 'Dharti Mitra AI',
    certificates: 'Certificates',
    balance: 'EcoCoins Balance (Immutable Ledger)',
    jurisdiction: 'Active Jurisdiction',
    liveEnv: 'Live Kanpur Environment',
    submitHabit: 'Submit for Verification',
  },
  hi: {
    brand: 'ग्रीन हैबिट',
    tagline: 'एक राष्ट्र। एक हरित पारिस्थितिकी तंत्र।',
    pilotBadge: 'कानपुर पायलट',
    overview: 'अवलोकन',
    habits: 'हरित गतिविधि दर्ज करें',
    rewards: 'इकोकॉइन्स पुरस्कार',
    civic: 'नागरिक GIS मानचित्र',
    dharti: 'धरती मित्र AI',
    certificates: 'प्रमाणपत्र',
    balance: 'इकोकॉइन्स बैलेंस (सुरक्षित खाता)',
    jurisdiction: 'सक्रिय क्षेत्र',
    liveEnv: 'कानपुर लाइव पर्यावरण',
    submitHabit: 'सत्यापन के लिए भेजें',
  },
};
