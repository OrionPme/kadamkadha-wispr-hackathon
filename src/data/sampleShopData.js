import lexicon from './malayalamLexicon.json' with { type: 'json' };
import defaultPriceList from './defaultPriceList.json' with { type: 'json' };

export const DEMO_DEFAULT_PIN = '1234';

export function buildDefaultItemPrices() {
  return defaultPriceList.map((item) => ({ ...item, aliases: [...item.aliases] }));
}

export function buildDefaultItemRateMemory() {
  const memory = {};
  for (const item of lexicon.items) {
    memory[item.key] = {
      rate: item.defaultRate,
      unit: item.defaultUnit,
      locked: true
    };
  }
  for (const item of defaultPriceList) {
    memory[item.id] = {
      id: item.id,
      name: item.name,
      rate: item.rate,
      unit: item.unit,
      gstSlab: item.gstSlab,
      hsn: item.hsn || '9999',
      updatedAt: item.updatedAt,
      locked: true
    };
  }
  return memory;
}

export function createSampleKeralaShopState() {
  const now = Date.now();
  const minAgo = (m) => new Date(now - m * 60 * 1000).toISOString();

  const itemPrices = buildDefaultItemPrices();
  const itemRateMemory = buildDefaultItemRateMemory();

  const shopProfile = {
    shopName: 'Sree Krishna Stores',
    ownerName: 'Suresh Nair',
    location: 'Vaikom, Kottayam, Kerala',
    phone: '9847012345',
    languagePref: 'Manglish',
    taxMode: 'regular_gst',
    gstin: '32ABCDE1234F1Z5',
    rushHourMorning: '07:30 - 10:30',
    rushHourEvening: '17:30 - 20:30',
    createdAt: minAgo(240)
  };

  const customers = [
    {
      id: 'cust_ramesh_master',
      name: 'Ramesh Master (Govt HS)',
      aliases: ['ramesh master', 'master'],
      phone: '9447100112',
      neighborhood: 'West Nada, Vaikom',
      balance: 491,
      lastUpdated: minAgo(12)
    },
    {
      id: 'cust_ramesh_auto',
      name: 'Ramesh Auto (Stand #4)',
      aliases: ['ramesh auto', 'auto ramesh'],
      phone: '9846220334',
      neighborhood: 'Boat Jetty Stand',
      balance: 210,
      lastUpdated: minAgo(42)
    },
    {
      id: 'cust_fathima',
      name: 'Fathima Teacher',
      aliases: ['fathima', 'teacher'],
      phone: '9495331220',
      neighborhood: 'Convent Road',
      balance: 300,
      lastUpdated: minAgo(25)
    },
    {
      id: 'cust_babu',
      name: 'Babu Chettan (Chaya Kada)',
      aliases: ['babu', 'babu chettan'],
      phone: '9745889901',
      neighborhood: 'Market Junction',
      balance: 645,
      lastUpdated: minAgo(68)
    },
    {
      id: 'cust_anjali',
      name: 'Anjali Menon',
      aliases: ['anjali'],
      phone: '9995112233',
      neighborhood: 'Temple East Gate',
      balance: 0,
      lastUpdated: minAgo(95)
    }
  ];

  const entries = [
    {
      id: 'ent_101',
      customerId: 'cust_babu',
      customerName: 'Babu Chettan (Chaya Kada)',
      intent: 'kadam_given',
      amount: 645,
      paymentChannel: 'CREDIT',
      items: [
        { key: 'paal', nameEn: 'Fresh Milk', nameMl: 'പാൽ (Paal)', qty: 5, unit: 'packet', unitRate: 28, lineTotal: 140, gstSlab: 0, hsn: '0401' },
        { key: 'panchasara', nameEn: 'Sugar', nameMl: 'പഞ്ചസാര (Panchasara)', qty: 5, unit: 'kg', unitRate: 44, lineTotal: 220, gstSlab: 5, hsn: '1701' },
        { key: 'chaya_podi', nameEn: 'Tea Powder', nameMl: 'ചായപ്പൊടി (Chaya Podi)', qty: 3, unit: 'packet', unitRate: 95, lineTotal: 285, gstSlab: 5, hsn: '0902' }
      ],
      rawTranscript: 'Babukku 5 packet paal, 5 kilo panchasara, 3 packet chaya podi kadam',
      timestamp: minAgo(68)
    },
    {
      id: 'ent_102',
      customerId: 'cust_ramesh_auto',
      customerName: 'Ramesh Auto (Stand #4)',
      intent: 'kadam_given',
      amount: 210,
      paymentChannel: 'CREDIT',
      items: [
        { key: 'cola', nameEn: 'Aerated Drink (Pepsi / Cola)', nameMl: 'പെപ്സി / കോള (Cola)', qty: 2, unit: 'bottle', unitRate: 45, lineTotal: 90, gstSlab: 40, hsn: '2202' },
        { key: 'battery', nameEn: 'AA Alkaline Battery Pack', nameMl: 'ബാറ്ററി (Battery)', qty: 1.5, unit: 'packet', unitRate: 80, lineTotal: 120, gstSlab: 18, hsn: '8506' }
      ],
      rawTranscript: 'Ramesh Auto 2 kuppi pepsi, battery 210 baki ezhuthu',
      timestamp: minAgo(42)
    },
    {
      id: 'ent_103',
      customerId: 'cust_fathima',
      customerName: 'Fathima Teacher',
      intent: 'split_payment',
      amount: 500,
      paymentChannel: 'UPI',
      splitDetails: {
        isSplit: true,
        totalAmount: 500,
        paidAmount: 200,
        paidChannel: 'UPI',
        kadamAmount: 300
      },
      items: [
        { key: 'velichenna', nameEn: 'Coconut Oil', nameMl: 'വെളിച്ചെണ്ണ (Velichenna)', qty: 2, unit: 'ltr', unitRate: 190, lineTotal: 380, gstSlab: 5, hsn: '1513' },
        { key: 'ari', nameEn: 'Rice (Unpackaged)', nameMl: 'അരി (Ari)', qty: 2.5, unit: 'kg', unitRate: 48, lineTotal: 120, gstSlab: 0, hsn: '1006' }
      ],
      rawTranscript: 'Fathima Teacher 500-il 200 GPay thannu, baki kadam',
      timestamp: minAgo(25)
    },
    {
      id: 'ent_104',
      customerId: 'cust_anjali',
      customerName: 'Anjali Menon',
      intent: 'payment_received',
      amount: 180,
      paymentChannel: 'UPI',
      items: [],
      rawTranscript: 'Anjaliyil ninnu 180 GPay kitti kadam theerthu',
      timestamp: minAgo(18)
    },
    {
      id: 'ent_105',
      customerId: 'cust_ramesh_master',
      customerName: 'Ramesh Master (Govt HS)',
      intent: 'kadam_given',
      amount: 491,
      paymentChannel: 'CREDIT',
      selfCorrectionApplied: true,
      items: [
        { key: 'ari', nameEn: 'Rice (Unpackaged)', nameMl: 'അരി (Ari)', qty: 5, unit: 'kg', unitRate: 48, lineTotal: 240, gstSlab: 0, hsn: '1006' },
        { key: 'velichenna', nameEn: 'Coconut Oil', nameMl: 'വെളിച്ചെണ്ണ (Velichenna)', qty: 1, unit: 'ltr', unitRate: 190, lineTotal: 190, gstSlab: 5, hsn: '1513' },
        { key: 'toothpaste', nameEn: 'Toothpaste', nameMl: 'ടൂത്ത് പേസ്റ്റ് (Toothpaste)', qty: 1, unit: 'pcs', unitRate: 61, lineTotal: 61, gstSlab: 5, hsn: '3306' }
      ],
      rawTranscript: 'Ramesh Master 600 alla 491 roopa kadam ezhuthu',
      timestamp: minAgo(12)
    }
  ];

  const quietReviewQueue = [
    {
      id: 'qr_201',
      type: 'duplicate_neighborhood_name',
      rawTranscript: 'Rameshinu 2 kilo ari kadam ezhuthu',
      spokenRootName: 'Ramesh',
      amount: 96,
      intent: 'kadam_given',
      paymentChannel: 'CREDIT',
      items: [
        { key: 'ari', nameEn: 'Rice (Unpackaged)', nameMl: 'അരി (Ari)', qty: 2, unit: 'kg', unitRate: 48, lineTotal: 96, gstSlab: 0, hsn: '1006' }
      ],
      candidates: [
        { id: 'cust_ramesh_master', name: 'Ramesh Master (Govt HS)', neighborhood: 'West Nada, Vaikom' },
        { id: 'cust_ramesh_auto', name: 'Ramesh Auto (Stand #4)', neighborhood: 'Boat Jetty Stand' }
      ],
      createdAt: minAgo(6)
    }
  ];

  const stockAlerts = [
    {
      id: 'stk_301',
      itemKey: 'mutta',
      itemNameEn: 'Eggs',
      itemNameMl: 'മുട്ട (Mutta)',
      rawTranscript: 'Mutta stock theernnu',
      timestamp: minAgo(15),
      resolved: false
    }
  ];

  return {
    shopProfile,
    customers,
    entries,
    quietReviewQueue,
    stockAlerts,
    itemPrices,
    itemRateMemory
  };
}
