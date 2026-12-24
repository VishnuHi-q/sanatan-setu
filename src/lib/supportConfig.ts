export const SUPPORT_CONFIG = {
  phone: (process.env.EXPO_PUBLIC_SUPPORT_PHONE || '').trim(),
  whatsapp: (process.env.EXPO_PUBLIC_SUPPORT_WHATSAPP || '').trim(),
  email: (process.env.EXPO_PUBLIC_SUPPORT_EMAIL || '').trim(),
  hoursEn:
    (process.env.EXPO_PUBLIC_SUPPORT_HOURS || '').trim() ||
    'Daily, 7:00 AM – 9:00 PM IST',
  hoursHi: 'प्रतिदिन, सुबह 7:00 – रात 9:00 बजे तक',
};

export function getSupportDigits(value: string): string {
  return value.replace(/\D/g, '');
}

export function buildSupportWhatsAppUrl(params: {
  role: 'devotee' | 'priest';
  userId?: string | null;
  bookingId?: string | null;
  subject?: string;
}): string | null {
  const digits = getSupportDigits(SUPPORT_CONFIG.whatsapp || SUPPORT_CONFIG.phone);
  if (!digits) return null;

  const lines = [
    'Namaste Sanatan Setu Support,',
    `Role: ${params.role === 'priest' ? 'Acharya' : 'Devotee'}`,
  ];
  if (params.bookingId) lines.push(`Booking ID: ${params.bookingId}`);
  if (params.userId) lines.push(`User ID: ${params.userId.slice(0, 8)}`);
  if (params.subject) lines.push(`Topic: ${params.subject}`);
  lines.push('Issue: ');

  return `https://wa.me/${digits}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export interface SupportFaqItem {
  qEn: string;
  aEn: string;
  qHi: string;
  aHi: string;
}

export const SUPPORT_FAQS: SupportFaqItem[] = [
  {
    qEn: 'How does the 20% / 80% Dakshina split work?',
    aEn: '20% secures your Muhurat slot as an advance; the remaining 80% is paid directly to the Acharya after puja completion via Cash or UPI.',
    qHi: '20% / 80% दक्षिणा विभाजन कैसे काम करता है?',
    aHi: '20% अग्रिम राशि आपका मुहूर्त स्लॉट सुरक्षित करती है; शेष 80% पूजा पूर्ण होने पर सीधे आचार्य जी को नकद या UPI से दी जाती है।',
  },
  {
    qEn: 'What if an Acharya cancels or is delayed?',
    aEn: 'Emergency drops automatically trigger SOS Priority Rescue to dispatch a verified backup Acharya near your location. Reach our helpline anytime if your Muhurat is close.',
    qHi: 'यदि आचार्य जी रद्द करें या देरी हो तो क्या होगा?',
    aHi: 'आपात स्थिति में सिस्टम अपने-आप SOS प्रायोरिटी रेस्क्यू शुरू करके नज़दीकी सत्यापित आचार्य जी को भेजता है। मुहूर्त नज़दीक हो तो तुरंत हेल्पलाइन पर संपर्क करें।',
  },
  {
    qEn: 'Can I reschedule or cancel a booking?',
    aEn: 'Each booking includes 1 free reschedule. Cancellations follow the refund tier shown in your Bookings tab before you confirm.',
    qHi: 'क्या मैं बुकिंग रीशेड्यूल या रद्द कर सकता हूँ?',
    aHi: 'प्रत्येक बुकिंग में 1 निःशुल्क रीशेड्यूल शामिल है। रद्दीकरण पर आपके बुकिंग टैब में दिखाया गया रिफंड नियम लागू होता है।',
  },
  {
    qEn: 'Why is my contact number hidden before acceptance?',
    aEn: 'For safety and privacy of both families and Acharyas, Call/WhatsApp buttons unlock only for active, confirmed bookings.',
    qHi: 'स्वीकृति से पहले फ़ोन नंबर क्यों छिपा रहता है?',
    aHi: 'भक्त परिवार और आचार्य जी की गोपनीयता व सुरक्षा के लिए कॉल/व्हाट्सएप केवल सक्रिय व कन्फर्म बुकिंग पर ही खुलते हैं।',
  },
];
