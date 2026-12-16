import { FlightPhase, LZ_POS, SHRINE_POS, WeatherKey } from './constants';

export type RadioCategory =
  | 'ground'
  | 'takeoff'
  | 'thermal'
  | 'shrine'
  | 'gusty'
  | 'lz'
  | 'low_alt'
  | 'landing_plain'
  | 'crash'
  | 'ambient';
export type RadioVoiceName = 'Charon' | 'Fenrir' | 'Puck' | 'Orus';
export type InstructorId = 'yasemi' | 'sohrabi' | 'abdolmohammadi';
export type RadioIntensity = 'normal' | 'furious';

export interface RadioTransmission {
  id: string;
  instructorId: InstructorId;
  caller: string;
  channel: string;
  textFa: string;
  ttsTextFa?: string;
  fallbackAudioId?: string;
  voiceName: RadioVoiceName;
  voiceStyle: string;
  intensity: RadioIntensity;
  tonePitchHz: number;
  cadenceCount: number;
  category: RadioCategory;
}

const YASEMI_FURIOUS_STYLE =
  'Extremely angry, harsh, gravelly Iranian male paragliding instructor screaming furiously and losing his temper over a distorted handheld VHF walkie-talkie';

export const VEYS_RADIO_BANK: ReadonlyArray<RadioTransmission> = [
  // Ground / Takeoff & Off A-Riser — استاد یاسمی (فوق‌العاده خشن و عصبی)، استاد سهرابی، استاد عبدالمحمدی
  {
    id: 'yasemi_ground_wind',
    instructorId: 'yasemi',
    caller: 'استاد یاسمی (عصبی روی تیکاف)',
    channel: 'CH 144.800',
    textFa: 'هی! حواست کجاست لعنتی؟! صد بار گفتم مثل آدم بندهای A رو بگیر و تو باد وایسا! مگه خوابی؟! زود باش تا باد نخوابیده!',
    voiceName: 'Fenrir',
    voiceStyle: YASEMI_FURIOUS_STYLE,
    intensity: 'furious',
    tonePitchHz: 118,
    cadenceCount: 9,
    category: 'ground',
  },
  {
    id: 'yasemi_angry_ariser',
    instructorId: 'yasemi',
    caller: 'استاد یاسمی (فریاد در بی‌سیم)',
    channel: 'CH 144.800',
    textFa: 'آخه کله‌خر، بال اومد رو سرت دیگه! دستت رو از رو اِی-رایزر بردار! چته [بوق]؟! بدو رو به شیب تا گند نزدی به تیکاف!',
    ttsTextFa: 'آخه کله‌خر، بال اومد رو سرت دیگه! دستت رو از رو اِی-رایزر بردار! چته؟! مگه لالی؟! بدو رو به شیب تا گند نزدی به تیکاف!',
    voiceName: 'Fenrir',
    voiceStyle: YASEMI_FURIOUS_STYLE,
    intensity: 'furious',
    tonePitchHz: 114,
    cadenceCount: 10,
    category: 'ground',
  },
  {
    id: 'sohrabi_off_ariser',
    instructorId: 'sohrabi',
    caller: 'استاد سهرابی (کنار تیکاف)',
    channel: 'CH 144.800',
    textFa: 'سهرابی هستم؛ به محض اینکه بال اومد بالای سرت دستت رو حتماً آف اِی‌رایزر کن، یه چک کوتاه بزن و با انرژی تو شیب بدو!',
    voiceName: 'Charon',
    voiceStyle: 'Energetic experienced Persian flight instructor speaking clearly into a mountain walkie-talkie',
    intensity: 'normal',
    tonePitchHz: 152,
    cadenceCount: 8,
    category: 'ground',
  },
  {
    id: 'abdolmohammadi_ground_ready',
    instructorId: 'abdolmohammadi',
    caller: 'استاد عبدالمحمدی (سایت ویس)',
    channel: 'CH 144.800',
    textFa: 'عبدالمحمدی از کنار فرش تیکاف؛ ویندساک کاملاً بازه، مسیر جاده و دشت خالیه، به امید یه پرواز ایمن و عالی!',
    voiceName: 'Puck',
    voiceStyle: 'Focused calm Persian paragliding safety instructor speaking on VHF radio',
    intensity: 'normal',
    tonePitchHz: 165,
    cadenceCount: 7,
    category: 'ground',
  },

  // Launch callouts
  {
    id: 'yasemi_clean_launch',
    instructorId: 'yasemi',
    caller: 'استاد یاسمی (تیکاف ویس)',
    channel: 'CH 144.800',
    textFa: 'بالاخره بلند شدی مرتیکه! دستت رو انقدر نکش تو برک‌ها، [بوق]! بشین تو هارنس و مستقیم برو سمت یال ویس نازار!',
    ttsTextFa: 'بالاخره بلند شدی مرتیکه! دستت رو انقدر نکش تو برک‌ها، اعصابم رو خورد کردی! بشین تو هارنس و مستقیم برو سمت یال ویس نازار!',
    voiceName: 'Fenrir',
    voiceStyle: YASEMI_FURIOUS_STYLE,
    intensity: 'furious',
    tonePitchHz: 116,
    cadenceCount: 9,
    category: 'takeoff',
  },
  {
    id: 'abdolmohammadi_launch_trim',
    instructorId: 'abdolmohammadi',
    caller: 'استاد عبدالمحمدی (تیکاف)',
    channel: 'CH 144.800',
    textFa: 'عالی بلند شدی! دستت رو خیلی نرم روی برک‌ها بذار و سرعت هوائیت رو روی بیشه‌کوه حفظ کن.',
    voiceName: 'Puck',
    voiceStyle: 'Reassuring Persian flight coach over VHF radio',
    intensity: 'normal',
    tonePitchHz: 164,
    cadenceCount: 7,
    category: 'takeoff',
  },

  // Thermal climb
  {
    id: 'sohrabi_thermal_core',
    instructorId: 'sohrabi',
    caller: 'استاد سهرابی (زیر ابر غربی)',
    channel: 'CH 144.800',
    textFa: 'بچه‌ها من زیر کومولوس دیواره غربی هسته مثبت چهار متری گرفتم! دایره رو تنگ بچرخید و بیایید بالا، شاهو کاملاً واضحه.',
    voiceName: 'Charon',
    voiceStyle: 'Excited yet composed Persian XC paraglider pilot speaking on VHF radio in flight',
    intensity: 'normal',
    tonePitchHz: 155,
    cadenceCount: 8,
    category: 'thermal',
  },
  {
    id: 'yasemi_hawks_thermal',
    instructorId: 'yasemi',
    caller: 'استاد یاسمی (فراز بیشه‌کوه)',
    channel: 'CH 144.800',
    textFa: 'اون بال رو صاف نگه دار بی‌عرضه! عقابا دارن زیر ابر اوج می‌گیرن، تو مثل گیج‌ها وسط دره می‌چرخی؟! بپیچ تو هسته، اعصاب واسم نذاشتی!',
    voiceName: 'Fenrir',
    voiceStyle: YASEMI_FURIOUS_STYLE,
    intensity: 'furious',
    tonePitchHz: 115,
    cadenceCount: 9,
    category: 'thermal',
  },

  // Shrine flyby
  {
    id: 'yasemi_shrine_ridge',
    instructorId: 'yasemi',
    caller: 'استاد یاسمی (روی ویس نازار)',
    channel: 'CH 144.800',
    textFa: 'هی [بوق]! کجا سرت رو انداختی پایین میری طرف گنبد؟! دیواره سنگی رو نمی‌بینی؟! ده سانت دیگه نزدیک شی پاره‌ت می‌کنم، فاصله رو باز کن!',
    ttsTextFa: 'هی! کجا سرت رو انداختی پایین میری طرف گنبد؟! دیواره سنگی رو نمی‌بینی؟! ده سانت دیگه نزدیک شی پاره‌ت می‌کنم، فاصله رو باز کن!',
    voiceName: 'Fenrir',
    voiceStyle: YASEMI_FURIOUS_STYLE,
    intensity: 'furious',
    tonePitchHz: 112,
    cadenceCount: 9,
    category: 'shrine',
  },

  // Gusty / SIV turbulence & Pilot Mistakes
  {
    id: 'yasemi_stall_yell',
    instructorId: 'yasemi',
    caller: 'استاد یاسمی (هشدار استال!)',
    channel: 'CH 144.800',
    textFa: 'چته دستت رو تا ته کشیدی پایین؟! مگه می‌خوای [بوق] بزنی زمین؟! برک‌ها رو بده بالا کله‌خر، الان بال استال می‌خوره!',
    ttsTextFa: 'چته دستت رو تا ته کشیدی پایین؟! مگه می‌خوای بزنی تو کوه؟! برک‌ها رو بده بالا کله‌خر، الان بال استال می‌خوره!',
    voiceName: 'Fenrir',
    voiceStyle: YASEMI_FURIOUS_STYLE,
    intensity: 'furious',
    tonePitchHz: 110,
    cadenceCount: 10,
    category: 'gusty',
  },
  {
    id: 'abdolmohammadi_rotor_warning',
    instructorId: 'abdolmohammadi',
    caller: 'استاد عبدالمحمدی (کنترل SIV)',
    channel: 'CH 144.800',
    textFa: 'توجه دوستان، باد روی خط‌الراس گاستی شده؛ فشار داخلی بال رو با برک فعال کنترل کنید و به هیچ وجه پشت یال در روتور نرید.',
    voiceName: 'Puck',
    voiceStyle: 'Alert, authoritative Persian SIV instructor speaking urgently on VHF radio',
    intensity: 'normal',
    tonePitchHz: 168,
    cadenceCount: 9,
    category: 'gusty',
  },
  {
    id: 'yasemi_collapse_yell',
    instructorId: 'yasemi',
    caller: 'استاد یاسمی (فریاد SIV)',
    channel: 'CH 144.800',
    textFa: 'باز گند زدی که! [بوق] بال کلاپس خورد، وزنت رو بنداز سمت مخالف و برک رو پمپ کن، آخه چقدر بگم پشت روتور نرو لعنتی!',
    ttsTextFa: 'باز گند زدی که! بال کلاپس خورد، وزنت رو بنداز سمت مخالف و برک رو پمپ کن، آخه چقدر بگم پشت روتور نرو!',
    voiceName: 'Fenrir',
    voiceStyle: YASEMI_FURIOUS_STYLE,
    intensity: 'furious',
    tonePitchHz: 112,
    cadenceCount: 10,
    category: 'gusty',
  },

  // LZ Approach
  {
    id: 'sohrabi_lz_clear',
    instructorId: 'sohrabi',
    caller: 'استاد سهرابی (پد فرود بریموند)',
    channel: 'CH 144.800',
    textFa: 'من کنار دایره فرود بریموند هستم؛ زمین کاملاً باز و امنه، ویندساک مستقیم رو به جنوب‌غربه، برای فلیر آخر آماده شو.',
    voiceName: 'Charon',
    voiceStyle: 'Clear Persian radio transmission from landing zone coordinator',
    intensity: 'normal',
    tonePitchHz: 150,
    cadenceCount: 8,
    category: 'lz',
  },
  {
    id: 'yasemi_lz_yell',
    instructorId: 'yasemi',
    caller: 'استاد یاسمی (کنار فرودگاه)',
    channel: 'CH 144.800',
    textFa: 'هی کله‌خر! چشت رو وا کن، دایره فرود اینجاست! مثل دیوونه‌ها نیا سمت جاده، ارتفاعت رو بسوزون و سر باد فلیر بزن!',
    voiceName: 'Fenrir',
    voiceStyle: YASEMI_FURIOUS_STYLE,
    intensity: 'furious',
    tonePitchHz: 114,
    cadenceCount: 9,
    category: 'lz',
  },

  // Randomized ambient VHF chatter across Veys frequency
  {
    id: 'ambient_yasemi_traffic',
    instructorId: 'yasemi',
    caller: 'استاد یاسمی (سایت ویس)',
    channel: 'CH 144.800',
    textFa: 'بابا صد دفعه تو این بی‌سیمِ لامصب گفتم سر راه هم نپیچید! شورش رو درآوردین دیگه، یه کم شعور پروازی داشته باشید لعنتی‌ها!',
    voiceName: 'Fenrir',
    voiceStyle: YASEMI_FURIOUS_STYLE,
    intensity: 'furious',
    tonePitchHz: 115,
    cadenceCount: 9,
    category: 'ambient',
  },
  {
    id: 'ambient_sohrabi_ridge',
    instructorId: 'sohrabi',
    caller: 'استاد سهرابی (خط‌الراس شرقی)',
    channel: 'CH 144.800',
    textFa: 'اینجا روی یال شرقی لیفت یک‌دست و مخملی داریم، یکی از بچه‌ها هم الان یه تاپلندینگ عالی روی کاسه ویس زد.',
    voiceName: 'Charon',
    voiceStyle: 'Friendly Persian paraglider pilot sharing wind report over VHF radio',
    intensity: 'normal',
    tonePitchHz: 154,
    cadenceCount: 8,
    category: 'ambient',
  },
  {
    id: 'ambient_abdolmohammadi_alt',
    instructorId: 'abdolmohammadi',
    caller: 'استاد عبدالمحمدی (فرکانس ویس)',
    channel: 'CH 144.800',
    textFa: 'تیکاف ویس به بچه‌های توی هوا؛ جهت باد ۲۱۰ درجه جنوب‌غربع ثابته، ارتفاع و زاویه گلایدتون تا پد فرود رو همیشه چک کنید.',
    voiceName: 'Puck',
    voiceStyle: 'Professional Persian flight safety check over VHF radio',
    intensity: 'normal',
    tonePitchHz: 165,
    cadenceCount: 8,
    category: 'ambient',
  },

  // Low-altitude terrain proximity yelling ("برو تو دشت کجا میای!")
  {
    id: 'yasemi_low_alt_plain',
    instructorId: 'yasemi',
    caller: 'استاد یاسمی (فریاد هشدار ارتفاع!)',
    channel: 'CH 144.800',
    textFa: 'هی کله‌خر! [بوق] برو تو دشت کجا میای؟! ارتفاعت ریخت که، الان می‌کوبی تو کوه و صخره لعنتی! فرار کن سمت دشت!',
    ttsTextFa: 'هی کله‌خر! برو تو دشت کجا میای؟! ارتفاعت ریخت که، الان می‌کوبی تو کوه و صخره لعنتی! فرار کن سمت دشت!',
    fallbackAudioId: 'yasemi_lz_yell',
    voiceName: 'Fenrir',
    voiceStyle: YASEMI_FURIOUS_STYLE,
    intensity: 'furious',
    tonePitchHz: 112,
    cadenceCount: 10,
    category: 'low_alt',
  },
  {
    id: 'sohrabi_low_alt_plain',
    instructorId: 'sohrabi',
    caller: 'استاد سهرابی (فریاد روی بی‌سیم!)',
    channel: 'CH 144.800',
    textFa: 'هی هی داداش برو تو دشت کجا میای؟! زمین خیلی نزدیکه! پشتت رو بکن به دامنه و مستقیم فرار کن وسط دشت باز!',
    fallbackAudioId: 'sohrabi_lz_clear',
    voiceName: 'Charon',
    voiceStyle: 'Panicked, urgent Persian paragliding instructor shouting loudly over VHF walkie-talkie to fly away from the mountain',
    intensity: 'furious',
    tonePitchHz: 160,
    cadenceCount: 10,
    category: 'low_alt',
  },
  {
    id: 'abdolmohammadi_low_alt_plain',
    instructorId: 'abdolmohammadi',
    caller: 'استاد عبدالمحمدی (اخطار اضطراری!)',
    channel: 'CH 144.800',
    textFa: 'فوری! برو تو دشت کجا میای؟! سمت دامنه و درخت‌ها نرو، همین الان مسیرت رو باز کن به سمت دشت بریموند!',
    fallbackAudioId: 'abdolmohammadi_rotor_warning',
    voiceName: 'Puck',
    voiceStyle: 'Urgent shouting Persian flight safety instructor warning pilot to head out into the valley immediately',
    intensity: 'furious',
    tonePitchHz: 174,
    cadenceCount: 10,
    category: 'low_alt',
  },

  // Near-ground (Altitude AGL < 20m) landing-spot selection in the open plain
  {
    id: 'sohrabi_landing_plain_20m',
    instructorId: 'sohrabi',
    caller: 'استاد سهرابی (هشدار ارتفاع زیر ۲۰ متر)',
    channel: 'CH 144.800',
    textFa: 'ارتفاعت اومد زیر بیست متر! الان وقتشه یه زمین صاف و باز وسط دشت بریموند برای فرود انتخاب کنی، سمت درخت و کابل برق نرو!',
    fallbackAudioId: 'sohrabi_lz_clear',
    voiceName: 'Charon',
    voiceStyle: 'Urgent yet clear Persian paragliding instructor guiding pilot to pick a safe flat field in the plain below 20m AGL',
    intensity: 'furious',
    tonePitchHz: 158,
    cadenceCount: 9,
    category: 'landing_plain',
  },
  {
    id: 'abdolmohammadi_landing_plain_20m',
    instructorId: 'abdolmohammadi',
    caller: 'استاد عبدالمحمدی (انتخاب محل فرود)',
    channel: 'CH 144.800',
    textFa: 'فاصله تا زمین زیر بیست متره! یک جای هموار و بدون مانع توی دشت مشخص کن، رو به باد بمون و آماده فلیر فرود شو!',
    fallbackAudioId: 'abdolmohammadi_rotor_warning',
    voiceName: 'Puck',
    voiceStyle: 'Focused urgent Persian flight safety instructor coaching low-altitude final approach into the valley plain',
    intensity: 'furious',
    tonePitchHz: 170,
    cadenceCount: 9,
    category: 'landing_plain',
  },
  {
    id: 'yasemi_landing_plain_20m',
    instructorId: 'yasemi',
    caller: 'استاد یاسمی (فریاد فرود در دشت!)',
    channel: 'CH 144.800',
    textFa: 'هی! ارتفاعت زیر بیست متره کله‌خر، برو تو دشت کجا میای؟! یه تیکه زمین صاف وسط دشت باز انتخاب کن و مثل آدم فلیر بزن!',
    ttsTextFa: 'هی! ارتفاعت زیر بیست متره کله‌خر، برو تو دشت کجا میای؟! یه تیکه زمین صاف وسط دشت باز انتخاب کن و مثل آدم فلیر بزن!',
    fallbackAudioId: 'yasemi_lz_yell',
    voiceName: 'Fenrir',
    voiceStyle: YASEMI_FURIOUS_STYLE,
    intensity: 'furious',
    tonePitchHz: 112,
    cadenceCount: 10,
    category: 'landing_plain',
  },

  // Crash aftermath yelling
  {
    id: 'yasemi_crash_yell',
    instructorId: 'yasemi',
    caller: 'استاد یاسمی (فریاد بعد از برخورد!)',
    channel: 'CH 144.800',
    textFa: 'آخه احمق [بوق]! صد دفعه فریاد زدم برو تو دشت کجا میای؟! زدی بال و خودت رو داغون کردی که لعنتی! زود بگو سالمی یا نه؟!',
    ttsTextFa: 'آخه احمق! صد دفعه فریاد زدم برو تو دشت کجا میای؟! زدی بال و خودت رو داغون کردی که لعنتی! زود بگو سالمی یا نه؟!',
    fallbackAudioId: 'yasemi_stall_yell',
    voiceName: 'Fenrir',
    voiceStyle: YASEMI_FURIOUS_STYLE,
    intensity: 'furious',
    tonePitchHz: 110,
    cadenceCount: 10,
    category: 'crash',
  },
];

export interface RadioContextInput {
  phase: FlightPhase;
  pos: { x: number; y: number; z: number };
  altAGL: number;
  vario: number;
  flightTime: number;
  collapseAmt: number;
  weatherKey: WeatherKey;
  stalling?: boolean;
  justLaunched?: boolean;
  justOffARiser?: boolean;
  nearGroundLandingWarn?: boolean;
  lowAltitudeDanger?: boolean;
  crashed?: boolean;
}

const PHASE_ELIGIBLE_CATEGORIES: Record<FlightPhase, ReadonlyArray<RadioCategory>> = {
  MENU: ['ambient'],
  GROUND: ['ground', 'ambient', 'takeoff'],
  FLYING: ['ambient', 'thermal', 'shrine', 'gusty', 'lz', 'takeoff'],
  LANDED: ['lz', 'ambient'],
  CRASHED: ['crash', 'gusty', 'lz', 'ambient'],
};

export function pickContextualRadioMessage(
  ctx: RadioContextInput,
  recentIds: ReadonlyArray<string>,
  rng: () => number = Math.random,
  lastInstructorId: InstructorId | null = null
): RadioTransmission {
  const diffInstructor = (m: RadioTransmission) =>
    lastInstructorId === null || m.instructorId !== lastInstructorId;

  if (ctx.crashed || ctx.phase === 'CRASHED') {
    const crashMsg = VEYS_RADIO_BANK.find((m) => m.category === 'crash');
    if (crashMsg) return crashMsg;
  }

  if (
    ctx.phase === 'FLYING' &&
    (ctx.nearGroundLandingWarn || (ctx.altAGL < 20 && ctx.flightTime > 1.5))
  ) {
    let plainPool = VEYS_RADIO_BANK.filter(
      (m) => m.category === 'landing_plain' && !recentIds.includes(m.id) && diffInstructor(m)
    );
    if (plainPool.length === 0) {
      plainPool = VEYS_RADIO_BANK.filter((m) => m.category === 'landing_plain' && diffInstructor(m));
    }
    if (plainPool.length === 0) {
      plainPool = VEYS_RADIO_BANK.filter((m) => m.category === 'landing_plain');
    }
    if (plainPool.length > 0) {
      return plainPool[Math.min(plainPool.length - 1, Math.floor(rng() * plainPool.length))];
    }
  }

  if (ctx.lowAltitudeDanger && ctx.phase === 'FLYING') {
    let lowPool = VEYS_RADIO_BANK.filter(
      (m) => m.category === 'low_alt' && !recentIds.includes(m.id) && diffInstructor(m)
    );
    if (lowPool.length === 0) {
      lowPool = VEYS_RADIO_BANK.filter((m) => m.category === 'low_alt' && diffInstructor(m));
    }
    if (lowPool.length === 0) {
      lowPool = VEYS_RADIO_BANK.filter((m) => m.category === 'low_alt');
    }
    if (lowPool.length > 0) {
      return lowPool[Math.min(lowPool.length - 1, Math.floor(rng() * lowPool.length))];
    }
  }

  if (ctx.stalling) {
    const stallMsg = VEYS_RADIO_BANK.find((m) => m.id === 'yasemi_stall_yell');
    if (stallMsg && !recentIds.includes(stallMsg.id)) {
      return stallMsg;
    }
  }
  if (ctx.justOffARiser) {
    const offMsg = VEYS_RADIO_BANK.find((m) => m.id === 'yasemi_angry_ariser');
    if (offMsg && !recentIds.includes(offMsg.id)) {
      return offMsg;
    }
  }

  const distShrine = Math.hypot(ctx.pos.x - SHRINE_POS.x, ctx.pos.z - SHRINE_POS.z);
  const distLz = Math.hypot(ctx.pos.x - LZ_POS.x, ctx.pos.z - LZ_POS.z);

  let targetCat: RadioCategory = 'ambient';
  if (ctx.justLaunched) {
    targetCat = 'takeoff';
  } else if (ctx.phase === 'GROUND') {
    targetCat = rng() < 0.55 ? 'ground' : 'ambient';
  } else if (ctx.collapseAmt > 0.22 || (ctx.weatherKey === 'pro_gusty' && rng() < 0.45)) {
    targetCat = 'gusty';
  } else if (ctx.phase === 'FLYING' && distLz < 580 && ctx.altAGL < 220 && rng() < 0.65) {
    targetCat = 'lz';
  } else if (ctx.phase === 'FLYING' && distShrine < 360 && rng() < 0.6) {
    targetCat = 'shrine';
  } else if (ctx.phase === 'FLYING' && ctx.vario > 1.9 && rng() < 0.65) {
    targetCat = 'thermal';
  } else if (ctx.phase === 'FLYING') {
    targetCat = rng() < 0.45 ? 'thermal' : 'ambient';
  }

  const notRecent = (m: RadioTransmission) =>
    !recentIds.includes(m.id) &&
    (ctx.justOffARiser || m.id !== 'yasemi_angry_ariser') &&
    m.category !== 'low_alt' &&
    m.category !== 'landing_plain' &&
    m.category !== 'crash';

  // 1. Contextual category, unplayed, alternating instructor
  let pool = VEYS_RADIO_BANK.filter(
    (m) => m.category === targetCat && notRecent(m) && diffInstructor(m)
  );
  // 2. Contextual category, unplayed (any instructor)
  if (pool.length === 0) {
    pool = VEYS_RADIO_BANK.filter((m) => m.category === targetCat && notRecent(m));
  }
  // 3. Expand to all phase-eligible categories that haven't been played recently (alternating instructor)
  const eligibleCats = PHASE_ELIGIBLE_CATEGORIES[ctx.phase] ?? ['ambient'];
  if (pool.length === 0) {
    pool = VEYS_RADIO_BANK.filter(
      (m) => eligibleCats.includes(m.category) && notRecent(m) && diffInstructor(m)
    );
  }
  if (pool.length === 0) {
    pool = VEYS_RADIO_BANK.filter(
      (m) => eligibleCats.includes(m.category) && notRecent(m)
    );
  }
  // 4. Any unplayed clip across the entire bank before ever repeating a recent clip
  if (pool.length === 0) {
    pool = VEYS_RADIO_BANK.filter((m) => notRecent(m) && diffInstructor(m));
  }
  if (pool.length === 0) {
    pool = VEYS_RADIO_BANK.filter(notRecent);
  }
  // 5. All clips played recently -> allow older clips except last 4 & last instructor
  if (pool.length === 0) {
    const veryRecent = recentIds.slice(-4);
    pool = VEYS_RADIO_BANK.filter(
      (m) => !veryRecent.includes(m.id) && diffInstructor(m)
    );
  }
  if (pool.length === 0) {
    pool = [...VEYS_RADIO_BANK];
  }
  const idx = Math.min(pool.length - 1, Math.floor(rng() * pool.length));
  return pool[idx];
}
