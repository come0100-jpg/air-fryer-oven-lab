/* =====================================================================
 * Air Fryer, Oven & Microwave Converter Lab — app.js
 *   #airfryer   Oven ↔ air fryer time & temperature converter
 *   #microwave  Microwave watt correction (t2 = t1 × W1 ÷ W2) + presets
 *   #guides     Cook-time cheat sheet for 20 foods + USDA safe temps
 *   #timer      Up to 3 browser kitchen timers with halfway shake alert
 * Static, no server. Everything runs in the browser; inputs stay in localStorage.
 * ===================================================================== */
(function () {
  'use strict';

  /* =====================================================================
   * 1. Constants
   * ===================================================================== */

  var TAB_IDS = ['airfryer', 'microwave', 'guides', 'timer'];
  var DEFAULT_LANG = 'en';
  var STORE_LANG = 'afm-lang';
  var STORE_THEME = 'afm-theme';
  var STORE_UNIT = 'afm-unit';
  var STORE_AF = 'afm-af';
  var STORE_MW = 'afm-mw';
  var AFFILIATE_TRACKING_ID = 'utility-kitchen-timer-gear';
  var PAGE_URL = 'https://come0100-jpg.github.io/air-fryer-oven-lab/';
  var MAX_TIMERS = 3;

  /* Conversion rules (see README for the basis):
   *   oven → air fryer        temp −15°C (range −20 to −15°C), time × 0.80 (range × 0.75–0.85)
   *   convection → air fryer  temp −10°C (range −15 to −10°C), time × 0.85 (range × 0.80–0.90)
   *   air fryer → oven        temp +15°C (range +15 to +20°C), time × 1.25 (range × 1.176–1.333)
   *   air fryer → convection  temp +10°C (range +10 to +15°C), time × 1.176 (range × 1.111–1.25)
   * The reverse time factors are the exact inverses of the forward ones so a
   * round trip returns the original time. */
  var DIRECTIONS = {
    oven2af: { tempDelta: -15, tempLo: -20, tempHi: -15, timeFactor: 0.80, timeLo: 0.75, timeHi: 0.85, toAF: true },
    conv2af: { tempDelta: -10, tempLo: -15, tempHi: -10, timeFactor: 0.85, timeLo: 0.80, timeHi: 0.90, toAF: true },
    af2oven: { tempDelta: 15, tempLo: 15, tempHi: 20, timeFactor: 1.25, timeLo: 1 / 0.85, timeHi: 1 / 0.75, toAF: false },
    af2conv: { tempDelta: 10, tempLo: 10, tempHi: 15, timeFactor: 1 / 0.85, timeLo: 1 / 0.90, timeHi: 1 / 0.80, toAF: false }
  };

  /* Food-type correction (applied when converting TO an air fryer). */
  var FOOD_MOD = {
    meat: { time: 1.00, temp: 0 },
    frozen: { time: 1.10, temp: 0 },
    veg: { time: 0.90, temp: 0 },
    baking: { time: 1.10, temp: -10 }
  };

  /* Basket size / overlap (applied when converting TO an air fryer). */
  var BASKET_MOD = { single: 1.00, half: 1.10, full: 1.25 };

  /* Microwave recipe presets (source wattage + time). */
  var MW_PRESETS = [
    { id: 'egg', name: ['Steamed egg (gyeran-jjim)', '계란찜'], watt: 700, sec: 180 },
    { id: 'soyRice', name: ['Soy butter rice', '간장버터밥'], watt: 700, sec: 120 },
    { id: 'frozenRice', name: ['Frozen rice', '냉동밥'], watt: 700, sec: 150 },
    { id: 'potato', name: ['Whole potato', '통감자'], watt: 700, sec: 240 },
    { id: 'milk', name: ['Warm milk (1 cup)', '우유 데우기 (1컵)'], watt: 700, sec: 90 },
    { id: 'popcorn', name: ['Microwave popcorn', '전자레인지 팝콘'], watt: 1000, sec: 150 }
  ];

  /* Cook-time cheat sheet. Times are starting points; safe = USDA FSIS minimum
   * internal temperature [°C, °F] or null where USDA gives none. */
  var GUIDES = [
    { id: 'fries', cat: 'frozen', name: ['Frozen french fries', '냉동 감자튀김'], kw: 'fries chips potato 감자 감자튀김', afC: 200, afMin: [16, 20], ovenC: 220, ovenMin: [22, 26], micro: null, safe: null,
      note: ['Shake the basket halfway. Do not pile them up — a single layer crisps best.', '중간에 바구니를 흔들어 주세요. 겹치지 않게 한 층으로 깔면 가장 바삭합니다.'] },
    { id: 'nuggets', cat: 'frozen', name: ['Chicken nuggets', '치킨 너겟'], kw: 'nuggets chicken 너겟 치킨', afC: 200, afMin: [10, 12], ovenC: 220, ovenMin: [12, 15], micro: null, safe: [74, 165],
      note: ['Flip or shake halfway. Cook until the center is piping hot.', '중간에 뒤집거나 흔들고, 속까지 뜨거워질 때까지 익히세요.'] },
    { id: 'dumplings', cat: 'frozen', name: ['Frozen dumplings (pan-fried style)', '냉동 만두 (군만두)'], kw: 'dumplings mandu 만두 군만두', afC: 190, afMin: [8, 10], ovenC: 220, ovenMin: [12, 15], micro: null, safe: [74, 165],
      note: ['Brush with a little oil and shake halfway.', '기름을 살짝 바르고 중간에 흔드세요.'] },
    { id: 'pizza', cat: 'frozen', name: ['Mini frozen pizza', '냉동 미니피자'], kw: 'pizza 피자', afC: 190, afMin: [8, 10], ovenC: 220, ovenMin: [10, 12], micro: null, safe: [74, 165],
      note: ['Done when the cheese bubbles and the center is hot.', '치즈가 끓고 가운데까지 뜨거워지면 완성입니다.'] },
    { id: 'katsu', cat: 'frozen', name: ['Frozen breaded pork cutlet (tonkatsu)', '냉동 돈까스'], kw: 'katsu pork cutlet tonkatsu 돈까스', afC: 200, afMin: [12, 15], ovenC: 220, ovenMin: [16, 20], micro: null, safe: [71, 160],
      note: ['Flip halfway. Ground pork should reach 71°C (160°F).', '중간에 뒤집으세요. 다진 돼지고기는 71°C(160°F)까지 익혀야 합니다.'] },

    { id: 'chickenBreast', cat: 'meat', name: ['Chicken breast', '닭가슴살'], kw: 'chicken breast 닭가슴살 닭', afC: 190, afMin: [15, 18], ovenC: 210, ovenMin: [20, 25], micro: null, safe: [74, 165],
      note: ['Flip halfway. Pull at 74°C (165°F) and rest 3 minutes.', '중간에 뒤집고, 74°C(165°F)에 꺼내 3분 휴지하세요.'] },
    { id: 'chickenThigh', cat: 'meat', name: ['Chicken thigh', '닭다리살'], kw: 'chicken thigh 닭다리 닭', afC: 200, afMin: [20, 25], ovenC: 220, ovenMin: [30, 35], micro: null, safe: [74, 165],
      note: ['Skin side down for the first half, then flip.', '앞 절반은 껍질을 아래로 두고 뒤집으세요.'] },
    { id: 'wings', cat: 'meat', name: ['Chicken wings', '닭날개'], kw: 'wings chicken 닭날개 닭', afC: 200, afMin: [18, 22], ovenC: 220, ovenMin: [25, 30], micro: null, safe: [74, 165],
      note: ['Shake halfway and check the thickest part reaches 74°C.', '중간에 흔들고 가장 두꺼운 부위가 74°C인지 확인하세요.'] },
    { id: 'porkBelly', cat: 'meat', name: ['Pork belly slices', '삼겹살'], kw: 'pork belly samgyeopsal 삼겹살 돼지고기', afC: 190, afMin: [15, 18], ovenC: 210, ovenMin: [20, 25], micro: null, safe: [63, 145],
      note: ['Flip halfway. 63°C (145°F) plus a 3-minute rest is the USDA minimum for fresh pork.', '중간에 뒤집으세요. 신선한 돼지고기의 USDA 최소 기준은 63°C(145°F) + 3분 휴지입니다.'] },
    { id: 'salmon', cat: 'meat', name: ['Salmon fillet', '연어 필렛'], kw: 'salmon fish 연어 생선', afC: 190, afMin: [9, 12], ovenC: 200, ovenMin: [12, 15], micro: null, safe: [63, 145],
      note: ['Done when it flakes and the center reaches 63°C (145°F).', '살이 잘 부서지고 가운데가 63°C(145°F)가 되면 완성입니다.'] },
    { id: 'steak', cat: 'meat', name: ['Steak (2.5 cm thick)', '스테이크 (두께 2.5cm)'], kw: 'steak beef 스테이크 소고기', afC: 200, afMin: [10, 14], ovenC: 200, ovenMin: [6, 10], micro: null, safe: [63, 145],
      note: ['Flip halfway. 63°C (145°F) with a 3-minute rest is the USDA minimum; medium-rare is 54–57°C (130–135°F).', '중간에 뒤집으세요. USDA 최소 기준은 63°C(145°F) + 3분 휴지이며, 미디엄 레어는 54~57°C(130~135°F)입니다.'] },

    { id: 'broccoli', cat: 'veg', name: ['Broccoli florets', '브로콜리'], kw: 'broccoli vegetable 브로콜리 채소', afC: 190, afMin: [8, 10], ovenC: 220, ovenMin: [15, 18], micro: null, safe: null,
      note: ['Toss with oil and salt; shake halfway.', '기름과 소금을 버무리고 중간에 흔드세요.'] },
    { id: 'sweetPotatoCubes', cat: 'veg', name: ['Sweet potato cubes', '고구마 큐브'], kw: 'sweet potato 고구마 채소', afC: 200, afMin: [15, 18], ovenC: 210, ovenMin: [25, 30], micro: null, safe: null,
      note: ['Cut into 2 cm cubes and shake halfway.', '2cm 크기로 썰고 중간에 흔드세요.'] },
    { id: 'potatoWedges', cat: 'veg', name: ['Potato wedges', '감자 웨지'], kw: 'potato wedges 감자 웨지 채소', afC: 200, afMin: [15, 20], ovenC: 220, ovenMin: [25, 30], micro: null, safe: null,
      note: ['Soak in cold water 10 minutes and pat dry for extra crisp.', '찬물에 10분 담갔다가 물기를 닦으면 더 바삭합니다.'] },
    { id: 'mushrooms', cat: 'veg', name: ['Button mushrooms', '양송이버섯'], kw: 'mushroom 버섯 양송이 채소', afC: 190, afMin: [8, 10], ovenC: 210, ovenMin: [12, 15], micro: null, safe: null,
      note: ['Do not crowd the basket; shake halfway.', '바구니에 겹치지 않게 넣고 중간에 흔드세요.'] },
    { id: 'asparagus', cat: 'veg', name: ['Asparagus', '아스파라거스'], kw: 'asparagus vegetable 아스파라거스 채소', afC: 190, afMin: [6, 8], ovenC: 220, ovenMin: [10, 12], micro: null, safe: null,
      note: ['Trim the ends and toss with oil; thin spears cook faster.', '끝을 자르고 기름을 바르세요. 가는 순은 더 빨리 익습니다.'] },

    { id: 'bakedSweetPotato', cat: 'easy', name: ['Baked sweet potato (whole)', '군고구마 (통고구마)'], kw: 'baked sweet potato 군고구마 고구마', afC: 180, afMin: [30, 35], ovenC: 200, ovenMin: [45, 55], micro: null, safe: null,
      note: ['Pierce with a fork and flip halfway; ready when soft in the center.', '포크로 구멍을 내고 중간에 뒤집으세요. 가운데가 부드러우면 완성입니다.'] },
    { id: 'eggBoiled', cat: 'easy', name: ['“Boiled-egg style” eggs (no water)', '삶은달걀풍 (물 없이)'], kw: 'egg boiled egg 삶은달걀 달걀 계란', afC: 150, afMin: [14, 16], ovenC: 160, ovenMin: [25, 30], micro: null, safe: [71, 160],
      note: ['Air-fryer trick: a firm white and hard-boiled-like yolk without boiling water. Egg dishes: 71°C (160°F).', '물 없이 완숙에 가깝게 익히는 에어프라이어 방법입니다. 달걀 요리 USDA 기준은 71°C(160°F)입니다.'] },
    { id: 'steamedEgg', cat: 'easy', name: ['Microwave steamed egg (gyeran-jjim)', '전자레인지 계란찜'], kw: 'steamed egg gyeranjjim 계란찜 달걀찜', afC: null, afMin: null, ovenC: null, ovenMin: null, micro: { watt: 700, sec: 180 }, safe: [71, 160],
      note: ['Microwave only: cover with a lid, 700 W 3:00 → 1000 W 2:06, rest 1 minute.', '전자레인지 전용: 뚜껑을 덮고 700W 3:00 → 1000W 2:06, 1분 뜸을 들이세요.'] },
    { id: 'soyRice', cat: 'easy', name: ['Microwave soy butter rice', '전자레인지 간장버터밥'], kw: 'soy butter rice 간장버터밥 밥', afC: null, afMin: null, ovenC: null, ovenMin: null, micro: { watt: 700, sec: 120 }, safe: [74, 165],
      note: ['Microwave only: 700 W 2:00 → 1000 W 1:24, then mix well.', '전자레인지 전용: 700W 2:00 → 1000W 1:24, 잘 비벼 드세요.'] }
  ];

  /* =====================================================================
   * 2. Strings (English / Korean)
   * ===================================================================== */

  var STR = {
    skipLink: ['Skip to content', '본문으로 건너뛰기'],
    brand: ['Air Fryer, Oven & Microwave Lab', '에어프라이어·오븐·전자레인지 랩'],
    brandTag: ['Oven ↔ air fryer · Watt converter · Cheat sheet · Timer', '오븐↔에어프라이어 · 와트 변환 · 치트시트 · 타이머'],
    themeDark: ['Dark', '다크'],
    themeLight: ['Light', '라이트'],
    heroKicker: ['Kitchen time & temperature · Air fryer · Oven · Microwave', '주방 시간·온도 · 에어프라이어 · 오븐 · 전자레인지'],
    heroTitle: ['Oven recipe, air fryer recipe, or a different-watt microwave? Get the time and temperature right.', '오븐 레시피를 에어프라이어로, 다른 와트의 전자레인지로 — 시간과 온도를 맞게 바꿔 보세요.'],
    heroSub: ['Convert oven settings to air fryer time and temperature (and back), rescale any microwave recipe from its wattage to your microwave, check air fryer and oven times with USDA safe internal temperatures for 20 foods, and run up to three kitchen timers with halfway shake alerts.', '오븐 설정을 에어프라이어 시간·온도로(그리고 그 반대로) 바꾸고, 전자레인지 레시피를 내 와트에 맞춰 다시 계산하며, 20가지 식재료의 에어프라이어·오븐 조리시간과 USDA 안전 내부온도를 확인하고, 최대 3개의 주방 타이머를 중간 흔들기 알림과 함께 쓸 수 있습니다.'],
    heroChip1: ['Oven ↔ air fryer · °C / °F', '오븐 ↔ 에어프라이어 · °C / °F'],
    heroChip2: ['Microwave watt correction', '전자레인지 와트 보정'],
    heroChip3: ['20-food cook cheat sheet', '20종 조리시간 치트시트'],
    heroChip4: ['3 kitchen timers · shake alert', '타이머 3개 · 흔들기 알림'],
    heroNotice: ['Conversion rules (oven → air fryer: −15°C / time × 0.80, and the food and basket adjustments) are widely used starting points, not an official standard — every air fryer runs a little differently. Safe internal temperatures follow USDA FSIS guidance. Start checking a few minutes early and adjust to your appliance.', '변환 공식(일반 오븐 → 에어프라이어: −15°C / 시간 × 0.80, 재료·바스켓 보정 포함)은 널리 쓰이는 출발점일 뿐 공식 표준은 아니며, 에어프라이어마다 조금씩 다릅니다. 안전 내부온도는 USDA FSIS 기준을 따릅니다. 몇 분 일찍 확인하며 내 기기에 맞게 조정하세요.'],

    tabAir: ['Oven ↔ Air fryer', '오븐 ↔ 에어프라이어'],
    tabAirSub: ['Time & temperature', '시간·온도 변환'],
    tabMw: ['Microwave watts', '전자레인지 와트'],
    tabMwSub: ['700 W ↔ 1000 W · presets', '700W ↔ 1000W · 프리셋'],
    tabGuides: ['Cook cheat sheet', '조리시간 치트시트'],
    tabGuidesSub: ['20 foods · safe temps', '20종 · 안전 온도'],
    tabTimer: ['Timer', '타이머'],
    tabTimerSub: ['Up to 3 · shake alert', '최대 3개 · 흔들기 알림'],

    resultBadge: ['RESULT', '결과'],

    /* ---- Air fryer tab ---- */
    afTitle: ['Oven ↔ air fryer time & temperature converter', '오븐 ↔ 에어프라이어 시간·온도 변환기'],
    afLead: ['Enter what the recipe says (temperature and time) and pick the appliance you are converting from and to. Temperatures are shown in °C and °F together, with a food-type correction, a basket/overlap adjustment and the halfway point to shake or flip.', '레시피에 적힌 온도와 시간을 입력하고, 어느 기기에서 어느 기기로 바꿀지 고르세요. 온도는 °C와 °F를 함께 보여 주고, 재료 유형 보정·바스켓 겹침 보정·중간에 흔들거나 뒤집을 시점까지 계산합니다.'],
    afInputTitle: ['Recipe and appliances', '레시피와 기기'],
    afDirLabel: ['Conversion direction', '변환 방향'],
    afDirOven2af: ['Oven → Air fryer', '일반 오븐 → 에어프라이어'],
    afDirOven2afSub: ['standard oven', '일반 오븐'],
    afDirConv2af: ['Convection → Air fryer', '컨벡션 오븐 → 에어프라이어'],
    afDirConv2afSub: ['fan oven', '열풍 오븐'],
    afDirAf2oven: ['Air fryer → Oven', '에어프라이어 → 일반 오븐'],
    afDirAf2ovenSub: ['standard oven', '일반 오븐'],
    afDirAf2conv: ['Air fryer → Convection', '에어프라이어 → 컨벡션 오븐'],
    afDirAf2convSub: ['fan oven', '열풍 오븐'],
    afUnitLabel: ['Temperature unit', '온도 단위'],
    afTempLabel: ['Recipe temperature', '레시피 온도'],
    afTimeLabel: ['Recipe time', '레시피 시간'],
    afMinUnit: ['minutes', '분'],
    afMinWord: ['min', '분'],
    afMinSuffix: [' min', '분'],
    afFoodLabel: ['Food type adjustment', '재료 유형 보정'],
    afFoodMeat: ['Meat & poultry (no change)', '육류·가금류 (변화 없음)'],
    afFoodFrozen: ['Frozen convenience food (+10% time)', '냉동 간편식 (시간 +10%)'],
    afFoodVeg: ['Vegetables (−10% time)', '채소 (시간 −10%)'],
    afFoodBaking: ['Baking (extra −10°C, +10% time)', '베이킹 (추가 −10°C, 시간 +10%)'],
    afFoodHint: ['Frozen food needs a little longer; vegetables cook faster; baking needs a gentler temperature and a little more time so the inside cooks through.', '냉동식품은 조금 더 오래, 채소는 조금 짧게, 베이킹은 온도를 더 낮추고 시간을 조금 늘려 속까지 익히는 것이 좋습니다.'],
    afBasketLabel: ['Basket size and overlap', '바스켓 크기·겹침'],
    afBasketSingle: ['Single layer, no overlap (× 1.00)', '한 층, 겹침 없음 (× 1.00)'],
    afBasketHalf: ['Half full / some overlap (+10% time)', '절반·약간 겹침 (시간 +10%)'],
    afBasketFull: ['Full / piled up (+25% time — better to cook in batches)', '가득·쌓임 (시간 +25% — 나눠 굽는 편이 좋음)'],
    afBasketHint: ['Air fryers work by circulating hot air. If your basket is small and the food is stacked above the rim, cook in two batches instead of piling it in — food in the middle will not crisp evenly.', '에어프라이어는 뜨거운 공기를 순환해 익힙니다. 바스켓이 작아 음식이 가장자리 위로 쌓이면 시간을 늘리기보다 두 번에 나눠 굽는 편이 낫습니다. 가운데 음식이 고르게 바삭해지지 않습니다.'],
    afOffHint: ['Food-type and basket adjustments apply when converting to an air fryer. When converting from an air fryer to an oven, the recipe time is converted as entered.', '재료 유형·바스켓 보정은 에어프라이어로 바꿀 때만 적용됩니다. 에어프라이어에서 오븐으로 바꿀 때는 입력한 시간을 그대로 변환합니다.'],
    afExampleBtn: ['Load example', '예시 불러오기'],
    afExampleToast: ['Example loaded.', '예시를 불러왔습니다.'],
    afResOven2af: ['Air fryer setting', '에어프라이어 설정'],
    afResConv2af: ['Air fryer setting', '에어프라이어 설정'],
    afResAf2oven: ['Oven setting', '일반 오븐 설정'],
    afResAf2conv: ['Convection oven setting', '컨벡션 오븐 설정'],
    afOutTempLabel: ['Converted temperature', '변환된 온도'],
    afOutTimeLabel: ['Converted time', '변환된 시간'],
    afOutTimeRangeLabel: ['Time range', '권장 시간 범위'],
    afOutTimeRangeSub: ['check within this window', '이 범위 안에서 확인'],
    afOutSavedLabel: ['Time saved', '단축 시간'],
    afOutAddedLabel: ['Time added', '늘어난 시간'],
    afOutShakeLabel: ['Shake / flip at', '흔들기·뒤집기 시점'],
    afOutRotateLabel: ['Rotate at', '돌리기 시점'],
    afOutTrayLabel: ['Rotate tray at', '오븐 트레이 돌리기'],
    afOutShakeSubHalf: ['halfway', '절반 시점'],
    afOutShakeSubTwoThirds: ['two-thirds through', '2/3 시점'],
    afBdSource: ['Recipe setting', '레시피 설정'],
    afBdTemp: ['Temperature change', '온도 변화'],
    afBdTime: ['Time conversion', '시간 변환'],
    afBdFood: ['Food adjustment', '재료 보정'],
    afBdBasket: ['Basket / overlap', '바스켓·겹침'],
    afBdFinal: ['Converted setting', '변환 결과'],
    afSendTimer: ['Send to Timer', '타이머로 보내기'],
    afCopy: ['Copy result', '결과 복사'],
    afResNote: ['Conversions: standard oven → air fryer −15°C (range −20 to −15°C) and time × 0.80 (range × 0.75–0.85); convection oven → air fryer −10°C (range −15 to −10°C) and time × 0.85 (range × 0.80–0.90). Reverse directions use the inverse (+15°C / × 1.25 and +10°C / × 1.176). These are common starting points, not an official standard — every air fryer and oven is different.', '변환식: 일반 오븐 → 에어프라이어는 −15°C(범위 −20~−15°C), 시간 × 0.80(범위 × 0.75~0.85); 컨벡션 오븐 → 에어프라이어는 −10°C(범위 −15~−10°C), 시간 × 0.85(범위 × 0.80~0.90)입니다. 반대 방향은 역수(+15°C / × 1.25, +10°C / × 1.176)를 씁니다. 널리 쓰이는 출발점일 뿐 공식 표준은 아니며 기기마다 다릅니다.'],
    afTempRangeTpl: ['Recommended range {cLo}–{cHi}°C / {fLo}–{fHi}°F', '권장 범위 {cLo}~{cHi}°C / {fLo}~{fHi}°F'],
    afFromTpl: ['from {time}', '원래 {time}'],
    afTempDeltaTpl: ['{delta}{unit} (range {lo} to {hi}{unit})', '{delta}{unit} (범위 {lo}~{hi}{unit})'],
    afTimeFactorTpl: ['× {f} (range × {lo}–{hi})', '× {f} (범위 × {lo}~{hi})'],
    afFoodLineTpl: ['{name} · × {f}', '{name} · × {f}'],
    afBasketLineTpl: ['{name} · × {f}', '{name} · × {f}'],
    afNoApply: ['— (not applied)', '— (적용 안 함)'],
    afSourceTpl: ['{app} · {temp}{unit} · {time} {min}', '{app} · {temp}{unit} · {time}{min}'],
    afFinalTpl: ['{app} · {c}°C / {f}°F · {time}', '{app} · {c}°C / {f}°F · {time}'],
    afInvalid: ['Enter a temperature and time.', '온도와 시간을 입력하세요.'],
    appOven: ['Oven', '오븐'],
    appConvection: ['Convection oven', '컨벡션 오븐'],
    appAirFryer: ['Air fryer', '에어프라이어'],
    appMicrowave: ['Microwave', '전자레인지'],
    foodMeat: ['Meat & poultry', '육류·가금류'],
    foodFrozen: ['Frozen convenience food', '냉동 간편식'],
    foodVeg: ['Vegetables', '채소'],
    foodBaking: ['Baking', '베이킹'],
    basketSingle: ['Single layer', '한 층 (겹침 없음)'],
    basketHalf: ['Half full / some overlap', '절반·약간 겹침'],
    basketFull: ['Full / piled up', '가득·쌓임'],
    afTipGeneral: ['Tip: start checking 2–3 minutes before the timer ends — air fryers run hot and small batches finish faster.', '팁: 타이머 종료 2~3분 전부터 확인하세요. 에어프라이어는 온도가 높고 양이 적으면 더 빨리 익습니다.'],
    afTipFull: ['Food is piled up: cook in 2 batches for crisp results, and shake halfway. Adding time alone leaves the middle soggy.', '음식이 쌓여 있으면 두 번에 나눠 굽고 중간에 흔드세요. 시간만 늘리면 가운데가 눅눅해집니다.'],
    afTipBaking: ['Baking: a lower temperature and a little more time are applied. Check with a skewer and cover with foil if the top browns too fast.', '베이킹: 온도를 더 낮추고 시간을 조금 늘렸습니다. 꼬치로 익은 정도를 확인하고, 윗면이 빨리 갈색이 되면 호일을 덮으세요.'],
    afTipToOven: ['Oven: preheat fully and use the middle rack; check 2–3 minutes before the end.', '오븐: 충분히 예열하고 가운데 칸에서 구우세요. 끝나기 2~3분 전에 확인하세요.'],
    afTipFrozen: ['Frozen food: no need to thaw; separate pieces and shake halfway.', '냉동식품: 해동하지 말고 낱개를 떼어 한 층으로 놓은 뒤 중간에 흔드세요.'],
    afCopyHeader: ['Air fryer / oven conversion', '에어프라이어·오븐 변환 결과'],

    /* ---- Microwave tab ---- */
    mwTitle: ['Microwave watt correction calculator', '전자레인지 와트 보정 계산기'],
    mwLead: ['A recipe written for 700 W can come out under- or over-cooked in a 1000 W microwave. Enter the wattage the recipe was written for, your microwave’s wattage and the recipe time — the time is rescaled by equal energy (t₂ = t₁ × W₁ ÷ W₂) with a safe −10% first check.', '700W로 적힌 레시피를 1000W 전자레인지에 그대로 돌리면 덜 익거나 과하게 익을 수 있습니다. 레시피 기준 와트, 내 전자레인지 와트, 레시피 시간을 넣으면 같은 에너지 공식(t₂ = t₁ × W₁ ÷ W₂)으로 시간을 다시 계산하고, 안전하게 10% 일찍 확인하는 시점을 알려 줍니다.'],
    mwInputTitle: ['Recipe and your microwave', '레시피와 내 전자레인지'],
    mwPresetsLabel: ['Common recipe presets — tap to fill', '자주 쓰는 레시피 프리셋 — 눌러서 채우기'],
    mwSrcLabel: ['Recipe wattage (original)', '레시피 기준 와트 (원본)'],
    mwCustomOption: ['Custom…', '직접 입력…'],
    mwSrcCustomLabel: ['Custom recipe watts', '직접 입력 와트'],
    mwMyLabel: ['Your microwave', '내 전자레인지'],
    mwMyHint: ['The wattage is usually printed on the back or inside the door of the microwave. Use the microwave power (e.g. 1000 W) — if only a power level is shown, check the manual or label.', '와트는 보통 전자레인지 뒷면이나 문 안쪽에 적혀 있습니다. 전자레인지 출력(예: 1000W)을 입력하세요. 출력 표시가 없다면 설명서나 라벨을 확인하세요.'],
    mwMinLabel: ['Recipe time — minutes', '레시피 시간 — 분'],
    mwSecLabel: ['seconds', '초'],
    mwBasisNote: ['Equal-energy formula: t₂ = t₁ × W₁ ÷ W₂. Energy in joules = W × seconds (700 W × 180 s = 126,000 J). Microwaves also differ in turntable and heating efficiency, so this is a starting point — always check at 90% of the calculated time.', '같은 에너지 공식: t₂ = t₁ × W₁ ÷ W₂. 에너지(J) = W × 초(700W × 180초 = 126,000J). 회전판과 가열 효율은 기기마다 달라서 계산값은 출발점일 뿐입니다. 항상 계산 시간의 90% 시점에 먼저 확인하세요.'],
    mwResultTitle: ['Your microwave time', '내 전자레인지 시간'],
    mwOutCheckLabel: ['Check first at 90%', '90% 시점에 먼저 확인'],
    mwOutCheckSub: ['stir, then add the rest', '저은 뒤 나머지 시간 추가'],
    mwOutStirLabel: ['Stir at halfway', '중간에 젓기'],
    mwOutStirSub: ['even heating', '고른 가열'],
    mwOutEnergyLabel: ['Recipe energy', '레시피 에너지'],
    mwOutRatioLabel: ['Power ratio', '출력 비율'],
    mwBdRecipe: ['Recipe', '레시피'],
    mwBdFormula: ['Formula', '계산식'],
    mwBdPlan: ['Safe check plan', '안전 확인 순서'],
    mwBdFinal: ['Your time', '내 시간'],
    mwSendTimer: ['Send to Timer', '타이머로 보내기'],
    mwCopy: ['Copy result', '결과 복사'],
    mwResNote: ['Microwave safe minimum internal temperatures (USDA): leftovers and reheated dishes 74°C / 165°F; egg dishes 71°C / 160°F. Output wattage varies by model and with food load — treat the result as a starting point and check early.', '전자레인지 안전 내부온도(USDA): 남은 음식·재가열 요리 74°C / 165°F, 달걀 요리 71°C / 160°F. 출력 와트는 모델과 음식 양에 따라 달라지므로 계산값을 출발점으로 삼고 일찍 확인하세요.'],
    mwTimeAtTpl: ['Time at {w} W', '{w} W 기준 시간'],
    mwFasterTpl: ['{pct}% shorter than {w} W · {time}', '{w} W보다 {pct}% 짧음 · {time}'],
    mwSlowerTpl: ['{pct}% longer than {w} W · {time}', '{w} W보다 {pct}% 김 · {time}'],
    mwSameTpl: ['Same wattage — keep {time}', '같은 와트 — {time} 그대로'],
    mwFormulaTpl: ['{t1} s × {w1} ÷ {w2} = {t2} s', '{t1}초 × {w1} ÷ {w2} = {t2}초'],
    mwRecipeTpl: ['{w} W · {time}', '{w} W · {time}'],
    mwPlanTpl: ['Check at {check} → stir → finish to {time}', '{check}에 확인 → 저어서 → {time}까지'],
    mwEnergySubTpl: ['{w} W × {t} s', '{w} W × {t}초'],
    mwRatioSubTpl: ['{w2} W ÷ {w1} W', '{w2} W ÷ {w1} W'],
    mwTipGeneral: ['Tip: stop at 90% of the time, stir, and test the temperature. If it is not hot enough, add 10–15 seconds at a time.', '팁: 계산 시간의 90%에서 멈춰 젓고 온도를 확인하세요. 뜨겁지 않으면 10~15초씩 나눠 더 돌립니다.'],
    mwTipFaster: ['Faster microwave: the time is shortened. Stop at the 90% mark, stir, and finish in short bursts.', '더 센 전자레인지라 시간을 줄였습니다. 90% 시점에 멈춰 젓고, 남은 시간은 짧게 나눠 돌리세요.'],
    mwTipSlower: ['Lower-wattage microwave: the time is longer. Stir halfway and let it stand 1 minute after heating.', '와트가 낮은 전자레인지라 시간이 길어집니다. 중간에 젓고, 다 데운 뒤 1분 정도 두었다가 드세요.'],
    mwInvalid: ['Enter a wattage above 0 and a time above 0.', '0보다 큰 와트와 시간을 입력하세요.'],
    mwCopyHeader: ['Microwave watt conversion', '전자레인지 와트 변환 결과'],

    /* ---- Cheat sheet ---- */
    gdTitle: ['Cooking time & safe temperature cheat sheet', '조리시간·안전 온도 치트시트'],
    gdLead: ['Starting times for 20 common foods in the air fryer, the oven and the microwave, with USDA safe minimum internal temperatures in °C and °F. Search by food name or filter by category, and send any air fryer time straight to the timer.', '에어프라이어·오븐·전자레인지에서 자주 쓰는 20가지 식재료의 조리시간과 USDA 안전 내부온도(°C/°F)를 정리했습니다. 이름으로 검색하거나 분류로 걸러 보고, 에어프라이어 시간은 타이머로 바로 보낼 수 있습니다.'],
    gdSearchLabel: ['Search foods', '음식 검색'],
    gdSearchPlaceholder: ['Search: fries, chicken, 감자, 닭…', '검색: 감자, 닭, fries…'],
    gdFilterLabel: ['Category', '분류'],
    gdCatAll: ['All', '전체'],
    gdCatFrozen: ['Frozen', '냉동식품'],
    gdCatMeat: ['Meat & fish', '육류·생선'],
    gdCatVeg: ['Vegetables', '채소'],
    gdCatEasy: ['Easy items', '간편식'],
    gdColAf: ['Air fryer', '에어프라이어'],
    gdColOven: ['Oven', '오븐'],
    gdColMw: ['Microwave', '전자레인지'],
    gdColSafe: ['Safe internal temp', '안전 내부온도'],
    gdSafeNone: ['— (no USDA minimum)', '— (USDA 기준 없음)'],
    gdTimerBtn: ['Timer', '타이머'],
    gdMwBtn: ['→ Microwave', '→ 전자레인지'],
    gdEmpty: ['No foods match your search.', '검색과 일치하는 음식이 없습니다.'],
    gdCountTpl: ['{shown} / {total} foods', '{shown} / {total}개'],
    gdDisclaimer: ['Times are starting points for a single layer in a standard-size air fryer and a preheated oven — thickness, starting temperature and your appliance change the result. Safe internal temperatures are USDA FSIS minimums: poultry 74°C / 165°F; fresh pork, fish and steak 63°C / 145°F with a 3-minute rest; ground meat 71°C / 160°F; egg dishes 71°C / 160°F; reheated leftovers 74°C / 165°F. Use a food thermometer and adjust to your appliance.', '조리시간은 표준 크기 에어프라이어에 한 층으로 넣고 예열한 오븐을 기준으로 한 출발점입니다. 두께, 시작 온도, 기기에 따라 달라집니다. 안전 내부온도는 USDA FSIS 최소 기준입니다: 가금류 74°C / 165°F, 신선한 돼지고기·생선·스테이크 63°C / 145°F(3분 휴지), 다진 고기 71°C / 160°F, 달걀 요리 71°C / 160°F, 재가열 음식 74°C / 165°F. 식품용 온도계로 확인하고 내 기기에 맞게 조정하세요.'],

    /* ---- Timer ---- */
    tmTitle: ['Kitchen timer with halfway shake reminder', '중간 흔들기 알림 주방 타이머'],
    tmLead: ['Add up to three timers at once. Each timer can remind you about halfway through (shake, flip, rotate or stir) and beeps when it finishes — a banner also shows on screen in case your phone is on silent. Send a converted time here in one tap from the converter or the cheat sheet.', '타이머를 최대 3개까지 동시에 추가할 수 있습니다. 중간 시점(흔들기·뒤집기·돌리기·젓기)을 알려 주고, 끝나면 비프음이 울리며 화면 상단 배너도 함께 표시됩니다. 변환 결과나 치트시트에서 버튼 한 번으로 시간을 보내올 수 있습니다.'],
    tmInputTitle: ['New timer', '새 타이머'],
    tmLabelLabel: ['Label (optional)', '이름 (선택)'],
    tmLabelPlaceholder: ['e.g. Fries 200°C', '예: 감자튀김 200°C'],
    tmMinLabel: ['Minutes', '분'],
    tmSecLabel: ['Seconds', '초'],
    tmShakeLabel: ['Remind me halfway to shake / flip', '절반 시점에 흔들기·뒤집기 알림'],
    tmAddBtn: ['Add timer', '타이머 추가'],
    tmQuick5: ['5 min', '5분'],
    tmQuick10: ['10 min', '10분'],
    tmQuick15: ['15 min', '15분'],
    tmQuick20: ['20 min', '20분'],
    tmNote: ['Timers run in this browser tab only — keep the tab open (the tab title shows the countdown). Beeps use the Web Audio API and need the phone/computer volume on; the on-screen banner shows even when muted.', '타이머는 이 브라우저 탭이 열려 있는 동안만 작동합니다(탭 제목에 남은 시간이 표시됩니다). 비프음은 Web Audio API로 울리므로 기기 볼륨이 켜져 있어야 하고, 무음이어도 화면 배너는 표시됩니다.'],
    tmEmpty: ['No timers yet. Add one on the left, or tap “Send to Timer” on the oven ↔ air fryer converter or the cheat sheet.', '아직 타이머가 없습니다. 왼쪽에서 추가하거나, 오븐 ↔ 에어프라이어 변환기·치트시트의 “타이머로 보내기”를 눌러 보세요.'],
    tmStatusReady: ['Ready', '준비됨'],
    tmStatusRunning: ['Running…', '작동 중…'],
    tmStatusPaused: ['Paused', '일시정지'],
    tmStatusHalf: ['Shake / flip now!', '지금 흔들거나 뒤집으세요!'],
    tmStatusHalfRotate: ['Rotate / check now!', '지금 돌리거나 확인하세요!'],
    tmStatusHalfStir: ['Stir now!', '지금 저어 주세요!'],
    tmStatusDone: ['Done — time is up!', '완료 — 시간이 다 됐습니다!'],
    tmBtnStart: ['Start', '시작'],
    tmBtnPause: ['Pause', '일시정지'],
    tmBtnReset: ['Reset', '초기화'],
    tmMetaTpl: ['{total} · {alert} at {at}', '{total} · {at}에 {alert}'],
    tmMetaNoAlert: ['{total} · no halfway alert', '{total} · 중간 알림 없음'],
    tmAlertShake: ['shake / flip', '흔들기·뒤집기'],
    tmAlertRotate: ['rotate', '돌리기'],
    tmAlertStir: ['stir', '젓기'],
    tmAlertHalfShake: ['Shake / flip! — {label}', '흔들거나 뒤집으세요! — {label}'],
    tmAlertHalfRotate: ['Rotate the tray! — {label}', '트레이를 돌리세요! — {label}'],
    tmAlertHalfStir: ['Stir now! — {label}', '지금 저어 주세요! — {label}'],
    tmAlertDone: ['Time is up — {label}', '시간이 다 됐습니다 — {label}'],
    tmAddedToast: ['Timer added: {label}', '타이머 추가: {label}'],
    tmMaxToast: ['You can run up to 3 timers at once.', '타이머는 최대 3개까지 동시에 쓸 수 있습니다.'],
    tmNeedTime: ['Enter minutes or seconds first.', '먼저 분이나 초를 입력하세요.'],
    tmDefaultLabel: ['Kitchen timer', '주방 타이머'],
    tmCapacityTpl: ['{n} / {max} timers', '타이머 {n} / {max}'],
    tmRemoveAria: ['Remove timer', '타이머 삭제'],
    tmDoneTitle: ['Done', '완료'],

    /* ---- FAQ ---- */
    faqNo: ['FAQ', '자주 묻는 질문'],
    faqTitle: ['Questions about the conversions', '변환에 대해 자주 묻는 질문'],
    faq1Q: ['How does the oven → air fryer conversion work?', '오븐 → 에어프라이어 변환은 어떻게 계산하나요?'],
    faq1A: ['A standard oven is converted to an air fryer by lowering the temperature 15°C (range 20 to 15°C lower; about 25°F, which is why US charts say “−25°F”) and cutting the time by 20% (× 0.80, range × 0.75–0.85). A convection (fan) oven is already moving air, so the step is smaller: 10°C lower (range 15 to 10°C) and 15% shorter (× 0.85, range × 0.80–0.90). Going the other way (air fryer → oven) adds the temperature back and lengthens the time by the inverse (× 1.25 from an air fryer to a standard oven, × 1.176 to a convection oven). These are widely used starting points, not an official standard — air fryer models differ a lot.', '일반 오븐을 에어프라이어로 바꿀 때는 온도를 15°C 낮추고(범위 20~15°C 낮춤, 약 25°F라서 미국 표는 “−25°F”라고 씁니다) 시간을 20% 줄입니다(× 0.80, 범위 × 0.75~0.85). 컨벡션(열풍) 오븐은 이미 공기가 순환하므로 폭이 작습니다: 10°C 낮추고(범위 15~10°C) 시간 15% 단축(× 0.85, 범위 × 0.80~0.90). 반대로 에어프라이어 → 오븐은 온도를 되돌려 더하고 시간을 역수로 늘립니다(일반 오븐 × 1.25, 컨벡션 오븐 × 1.176). 널리 쓰이는 출발점일 뿐 공식 표준은 아니며 에어프라이어 기종마다 차이가 큽니다.'],
    faq2Q: ['What do the food-type and basket adjustments change?', '재료 유형·바스켓 보정은 무엇을 바꾸나요?'],
    faq2A: ['When you convert to an air fryer: frozen convenience food gets 10% more time; vegetables get 10% less; baking gets an extra 10°C lower and 10% more time so the inside cooks through before the outside browns; meat and poultry are unchanged. Basket size and overlap: a single layer with no overlap × 1.00, half full or some overlap +10%, full or piled up +25% — but if the food is stacked above the rim, cook in batches instead of adding time. The adjustments are shown as separate lines so you can see the base conversion and the final setting.', '에어프라이어로 바꿀 때: 냉동 간편식은 시간 +10%, 채소는 시간 −10%, 베이킹은 온도를 10°C 더 낮추고 시간 +10%를 적용해 속까지 익게 합니다. 육류·가금류는 그대로입니다. 바스켓 크기·겹침은 한 층 겹침 없음 × 1.00, 절반·약간 겹침 +10%, 가득·쌓임 +25%인데, 가장자리 위로 쌓이면 시간을 늘리기보다 나눠 굽는 편이 좋습니다. 보정값은 계산 과정에 따로 표시되어 기본 변환과 최종 설정을 구분해 볼 수 있습니다.'],
    faq3Q: ['How is the microwave watt correction calculated?', '전자레인지 와트 보정은 어떻게 계산하나요?'],
    faq3A: ['The time is scaled by equal energy: t₂ = t₁ × W₁ ÷ W₂, where W₁ is the wattage the recipe was written for and W₂ is your microwave’s wattage. Example: a 700 W recipe for 3:00 becomes 180 s × 700 ÷ 1000 = 126 s = 2:06 in a 1000 W microwave. Because microwaves differ in efficiency, stir and test at 90% of the calculated time (1:53 here), then add the last 10% in 10–15 second steps if needed.', '같은 에너지가 되도록 시간을 비례 조정합니다: t₂ = t₁ × W₁ ÷ W₂ (W₁은 레시피 기준 와트, W₂는 내 전자레인지 와트). 예: 700W 레시피 3:00 → 180초 × 700 ÷ 1000 = 126초 = 1000W에서 2:06. 가열 효율이 기기마다 다르므로 계산 시간의 90%(예: 1:53)에서 멈춰 젓고 확인한 뒤, 부족하면 마지막 10%를 10~15초씩 나눠 더하세요.'],
    faq4Q: ['Are the safe internal temperatures official?', '안전 내부온도는 공식 기준인가요?'],
    faq4A: ['The safe minimums follow USDA FSIS guidance: poultry 74°C / 165°F; fresh pork, fish and beef steak 63°C / 145°F with a 3-minute rest; ground meat 71°C / 160°F; egg dishes 71°C / 160°F; reheated leftovers and frozen stuffed or breaded poultry items 74°C / 165°F. Items marked “—” (such as fries and vegetables) have no USDA minimum — cook until hot and crisp. Use a food thermometer in the thickest part, and note that rare or medium-rare steak is a personal preference below the USDA minimum (medium-rare is about 54–57°C / 130–135°F).', '안전 내부온도는 USDA FSIS 기준을 따릅니다: 가금류 74°C / 165°F, 신선한 돼지고기·생선·소고기 스테이크 63°C / 145°F(3분 휴지), 다진 고기 71°C / 160°F, 달걀 요리 71°C / 160°F, 재가열 음식과 속이 든 냉동 가금류 제품 74°C / 165°F. “—”로 표시한 감자튀김·채소 등은 USDA 최소 기준이 없으니 뜨겁고 바삭하게 익히면 됩니다. 가장 두꺼운 부위에 식품용 온도계를 꽂아 확인하고, 미디엄 레어 스테이크는 USDA 기준보다 낮은 개인 취향(약 54~57°C / 130~135°F)입니다.'],
    faq5Q: ['Do the timers keep running if I close the tab?', '탭을 닫아도 타이머가 계속 돌아가나요?'],
    faq5A: ['No. The timers run inside this browser tab while it is open; the browser tab title shows the nearest countdown so you can see it in the tab bar. Closing or reloading the page clears the timers. Turn the volume up to hear the beep, and keep the screen on if you rely on the banner.', '아니요. 타이머는 이 브라우저 탭이 열려 있는 동안만 작동합니다. 탭 제목에 가장 가까운 남은 시간이 표시되어 탭 바에서 확인할 수 있습니다. 탭을 닫거나 새로고침하면 타이머는 지워집니다. 비프음을 들으려면 볼륨을 켜고, 배너에 의존한다면 화면을 꺼 두지 마세요.'],
    faq6Q: ['Is my data saved anywhere?', '내 입력값은 어디에 저장되나요?'],
    faq6A: ['All calculations run inside your browser. Your converter and microwave inputs, temperature unit, language and theme are kept only in this device’s localStorage so the page remembers them — you can clear them by clearing site data. Only anonymous page views and button-click statistics are collected by Google Analytics (G-DNGVSZ3SN9); the temperatures, times and labels you enter are never sent.', '모든 계산은 브라우저 안에서 실행됩니다. 변환기·전자레인지 입력값, 온도 단위, 언어, 테마는 페이지만 기억하도록 이 기기의 localStorage에만 저장되며, 브라우저의 사이트 데이터 삭제로 언제든 지울 수 있습니다. 익명 페이지 조회와 버튼 클릭 통계만 Google Analytics(G-DNGVSZ3SN9)로 수집되며 입력한 온도·시간·이름은 전송되지 않습니다.'],

    /* ---- Gear ---- */
    gearNo: ['GEAR', '추천 용품'],
    gearTitle: ['Kitchen picks for air fryer & oven cooking', '에어프라이어·오븐 요리와 함께 쓰는 주방 용품'],
    gearSub: ['Optional picks from AliExpress that pair with this calculator — a digital instant-read food thermometer, a 2-piece silicone air fryer liner set, a stainless steel oven thermometer, a magnetic LCD kitchen timer and a 2-in-1 glass oil sprayer. Items were checked for shipping to Korea and the United States.', '이 계산기와 함께 쓰기 좋은 알리익스프레스 추천 용품입니다 — 디지털 즉석 식품 탐침 온도계, 2개 세트 실리콘 에어프라이어 라이너, 스테인리스 오븐 온도계, 자석형 LCD 주방 타이머, 2-in-1 유리 오일 스프레이. 한국·미국 배송 가능 여부를 확인한 상품만 실었습니다.'],
    gearCta: ['View on AliExpress ↗', '알리익스프레스에서 보기 ↗'],
    gear1Cat: ['Probe thermometer', '탐침 온도계'],
    gear1Name: ['Digital Instant-Read Food Thermometer with Backlight', '백라이트 디지털 즉석 식품 탐침 온도계'],
    gear1Desc: ['Check chicken, pork and steak reach the safe internal temperature in the cheat sheet — in seconds.', '치트시트의 안전 내부온도에 닭고기·돼지고기·스테이크가 도달했는지 몇 초 만에 확인합니다.'],
    gear2Cat: ['Air fryer liners', '에어프라이어 라이너'],
    gear2Name: ['2-Piece Reusable Silicone Air Fryer Liner & Muffin Pan Set', '2개 세트 재사용 에어프라이어 실리콘 라이너·머핀틀'],
    gear2Desc: ['Keep the basket clean and lift food out in one piece; choose the size that fits your basket.', '바스켓을 깨끗하게 유지하고 음식을 한 번에 꺼낼 수 있습니다. 내 바스켓에 맞는 크기를 고르세요.'],
    gear3Cat: ['Oven thermometer', '오븐 온도계'],
    gear3Name: ['Stainless Steel Oven Thermometer (50–300°C) with Stand & Hook', '스탠드·걸이 겸용 스테인리스 오븐 온도계 (50~300°C)'],
    gear3Desc: ['Many ovens run 10–20°C off the dial — check the real temperature before trusting a converted setting.', '오븐은 다이얼보다 10~20°C 높거나 낮게 돌아가는 경우가 많습니다. 변환값을 믿기 전에 실제 온도를 확인하세요.'],
    gear4Cat: ['Kitchen timer', '주방 타이머'],
    gear4Name: ['Large LCD Magnetic Digital Kitchen Timer with Loud Alarm', '큰 LCD 자석형 디지털 주방 타이머 (큰 알람음)'],
    gear4Desc: ['A stand-alone backup timer for the oven or air fryer when your phone is busy or on silent.', '휴대폰이 바쁘거나 무음일 때 오븐·에어프라이어용으로 쓰는 독립 타이머입니다.'],
    gear5Cat: ['Oil sprayer', '오일 스프레이'],
    gear5Name: ['2-in-1 Glass Olive Oil Sprayer & Dispenser Bottle (16 oz)', '2-in-1 유리 올리브오일 스프레이·디스펜서 병 (16oz)'],
    gear5Desc: ['A light, even coat of oil helps frozen foods and vegetables crisp without drenching them.', '기름을 얇고 고르게 뿌려 냉동식품과 채소를 흥건하지 않게 바삭하게 만듭니다.'],
    disclosure: ['Disclosure: As an AliExpress Affiliate, we earn from qualifying purchases at no extra cost to you. 고지: 이 사이트는 알리익스프레스 제휴 프로그램에 참여하고 있으며, 자격 있는 구매가 발생하면 추가 비용 없이 수수료를 받습니다.', '고지: 이 사이트는 알리익스프레스 제휴 프로그램에 참여하고 있으며, 자격 있는 구매가 발생하면 추가 비용 없이 수수료를 받습니다. Disclosure: As an AliExpress Affiliate, we earn from qualifying purchases at no extra cost to you.'],

    /* ---- Footer ---- */
    footerText1: ['Air Fryer, Oven & Microwave Converter Lab — a free kitchen calculator by Everyday Smart Living', '에어프라이어·오븐·전자레인지 변환 랩 — Everyday Smart Living이 만든 무료 주방 계산기'],
    legalPrivacy: ['Privacy Policy', '개인정보처리방침'],
    legalTerms: ['Terms of Use', '이용약관'],
    legalContact: ['Contact', '문의하기'],
    footerShop: ['Digital downloads & templates', '디지털 상품·템플릿'],
    footerShopNote: ['Printable planners, budget trackers, 4K wallpapers and video loops made by the same studio.', '같은 스튜디오가 만든 인쇄용 플래너, 가계부, 4K 배경화면, 영상 루프입니다.'],
    browseStore: ['Browse the whole store', '스토어 전체 보기'],
    footerAlso: ['Also from Everyday Smart Living', 'Everyday Smart Living의 다른 도구'],
    footerNote: ['All calculations run inside your browser and the values you enter are never sent anywhere. Store links go to Gumroad and product links may be AliExpress affiliate links; your inputs are not shared with them. Only anonymous page-view and interaction statistics are collected by Google Analytics (G-DNGVSZ3SN9). Cooking times and temperatures are general starting points, not food-safety or appliance advice — always check food is cooked through and consult your appliance manual.', '모든 계산은 브라우저 안에서 실행되며 입력값은 어디로도 전송되지 않습니다. 스토어 링크는 Gumroad로, 제품 링크는 알리익스프레스 제휴 링크일 수 있으나 입력값은 공유되지 않습니다. 익명 페이지 조회·상호작용 통계만 Google Analytics(G-DNGVSZ3SN9)로 수집됩니다. 조리시간과 온도는 일반적인 출발점이며 식품 안전·기기 사용 조언이 아닙니다. 음식이 충분히 익었는지 항상 확인하고 기기 설명서를 따르세요.'],
    footerTagline: ['Convert it, time it, and check the temperature.', '바꾸고, 재고, 온도를 확인하세요.'],

    copyResultToast: ['Copied to clipboard.', '클립보드에 복사했습니다.'],
    copyFailMsg: ['Copy failed — select and copy manually.', '복사에 실패했습니다. 직접 선택해 복사해 주세요.']
  };

  var I18N = { en: {}, ko: {} };
  (function () {
    for (var k in STR) {
      if (Object.prototype.hasOwnProperty.call(STR, k)) {
        I18N.en[k] = STR[k][0];
        I18N.ko[k] = STR[k][1];
      }
    }
  })();

  var META_TEXT = {
    en: {
      title: 'Air Fryer, Oven & Microwave Converter Lab — Oven ↔ Air Fryer Time & Temp, Microwave Watt, Cook Cheat Sheet & Timer',
      desc: 'Convert oven time and temperature to air fryer settings (and back), adjust microwave time for any wattage (t2 = t1 × W1 ÷ W2), look up air fryer, oven and microwave times with USDA safe internal temperatures for 20 foods, and run up to 3 kitchen timers with halfway shake alerts. Works in your browser.'
    },
    ko: {
      title: '에어프라이어·오븐·전자레인지 변환 계산기 — 오븐↔에어프라이어 시간·온도, 와트 보정, 조리시간 치트시트, 타이머',
      desc: '오븐 시간·온도를 에어프라이어 설정으로(그 반대로도) 바꾸고, 전자레인지 와트에 맞춰 시간을 다시 계산하며(t2 = t1 × W1 ÷ W2), 20가지 식재료의 에어프라이어·오븐·전자레인지 조리시간과 USDA 안전 내부온도, 최대 3개 주방 타이머와 중간 흔들기 알림을 제공하는 무료 도구입니다. 모든 계산은 브라우저 안에서 실행됩니다.'
    }
  };

  /* =====================================================================
   * 3. State & helpers
   * ===================================================================== */

  var state = {
    lang: 'en',
    theme: 'light',
    unit: 'C',
    tab: 'airfryer',
    initialized: false,
    gdCat: 'all',
    afResult: null,
    mwResult: null,
    timers: [],
    tickHandle: null,
    audioCtx: null,
    timersMeta: {}
  };

  function $(id) { return document.getElementById(id); }
  function qs(sel) { return document.querySelector(sel); }
  function qsa(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function radioVal(name, fallback) {
    var el = document.querySelector('input[name="' + name + '"]:checked');
    return el ? el.value : fallback;
  }
  function setRadio(name, value) {
    var el = document.querySelector('input[name="' + name + '"][value="' + value + '"]');
    if (el) { el.checked = true; }
  }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function t(key) {
    var v = I18N[state.lang] && I18N[state.lang][key];
    return v !== undefined ? v : (I18N.en[key] !== undefined ? I18N.en[key] : key);
  }
  function tpl(key, vars) {
    var s = t(key);
    return s.replace(/\{(\w+)\}/g, function (m, name) {
      return (vars && vars[name] !== undefined) ? String(vars[name]) : m;
    });
  }
  function num(id) { var el = $(id); var v = el ? parseFloat(el.value) : NaN; return isFinite(v) ? v : 0; }
  function round5(v) { return Math.round(v / 5) * 5; }
  function cToF(c) { return c * 9 / 5 + 32; }
  function fToC(f) { return (f - 32) * 5 / 9; }
  function fmtNum(n, dec) {
    if (!isFinite(n)) { return '—'; }
    var d = dec || 0;
    return Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  function fmt2(v) { return (Math.round(v * 100) / 100).toFixed(2); }
  function fmtSignedInt(v) {
    var r = Math.round(v);
    if (r === 0) { return '0'; }
    return (r > 0 ? '+' : '−') + Math.abs(r);
  }
  function fmtSignedDeltaC(v) {
    var r = Math.round(v);
    if (r === 0) { return '0°C'; }
    return (r > 0 ? '+' : '−') + Math.abs(r) + '°C';
  }
  function fmtClock(totalSec) {
    var s = Math.max(0, Math.round(totalSec));
    var h = Math.floor(s / 3600); s -= h * 3600;
    var m = Math.floor(s / 60); var sec = s - m * 60;
    function p(n) { return n < 10 ? '0' + n : String(n); }
    return h > 0 ? (h + ':' + p(m) + ':' + p(sec)) : (m + ':' + p(sec));
  }
  function track(name, params) {
    try {
      if (typeof window.gtag === 'function') { window.gtag('event', name, params || {}); }
    } catch (e) { /* ignore */ }
  }
  function debounce(key, fn, ms) {
    if (state.timersMeta[key]) { clearTimeout(state.timersMeta[key]); }
    state.timersMeta[key] = setTimeout(function () {
      state.timersMeta[key] = null;
      fn();
    }, ms);
  }
  var toastTimer = null;
  function showToast(msg) {
    var el = $('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    if (toastTimer) { clearTimeout(toastTimer); }
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2400);
  }
  function copyText(text, toastMsg) {
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.left = '-9999px';
        document.body.appendChild(ta); ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        showToast(ok ? toastMsg : t('copyFailMsg'));
      } catch (e) { showToast(t('copyFailMsg')); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        showToast(toastMsg);
      }).catch(fallback);
    } else { fallback(); }
  }
  function readStore(key) {
    try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; }
  }
  function writeStore(key, obj) {
    try { localStorage.setItem(key, JSON.stringify(obj)); } catch (e) { /* ignore */ }
  }

  /* =====================================================================
   * 4. Pure calculations (also exposed as window.AFM for verification)
   * ===================================================================== */

  function computeAirfryer(inp) {
    if (!inp) { return null; }
    var temp = Number(inp.temp), timeMin = Number(inp.timeMin);
    if (!isFinite(temp) || !isFinite(timeMin) || temp <= 0 || timeMin <= 0) { return null; }
    var dirKey = DIRECTIONS[inp.dir] ? inp.dir : 'oven2af';
    var d = DIRECTIONS[dirKey];
    var unit = inp.unit === 'F' ? 'F' : 'C';
    var srcC = unit === 'F' ? fToC(temp) : temp;
    var toAF = d.toAF;
    var foodKey = toAF && FOOD_MOD[inp.food] ? inp.food : 'meat';
    var food = FOOD_MOD[foodKey];
    var basketKey = toAF && BASKET_MOD[inp.basket] ? inp.basket : 'single';
    var basket = BASKET_MOD[basketKey];

    var baseSec = timeMin * 60;
    var tempCExact = srcC + d.tempDelta + food.temp;
    var tempC = round5(tempCExact);
    var tempF = round5(cToF(tempCExact));
    var loDelta = Math.min(d.tempLo, d.tempHi), hiDelta = Math.max(d.tempLo, d.tempHi);
    var rangeC = [round5(srcC + loDelta + food.temp), round5(srcC + hiDelta + food.temp)];
    var rangeF = [round5(cToF(srcC + loDelta + food.temp)), round5(cToF(srcC + hiDelta + food.temp))];
    var totalSec = Math.round(baseSec * d.timeFactor * food.time * basket);
    var secLo = Math.round(baseSec * d.timeLo * food.time * basket);
    var secHi = Math.round(baseSec * d.timeHi * food.time * basket);
    var halfFrac = (toAF && foodKey === 'baking') ? (2 / 3) : 0.5;
    var shakeSec = Math.round(totalSec * halfFrac);
    var foodLine = null;
    if (toAF) {
      foodLine = { key: foodKey, time: food.time, temp: food.temp };
    }
    return {
      valid: true,
      dir: dirKey, unit: unit, toAF: toAF,
      srcTemp: temp, srcC: srcC, srcTimeMin: timeMin, srcTimeSec: Math.round(baseSec),
      tempC: tempC, tempF: tempF, rangeC: rangeC, rangeF: rangeF,
      totalSec: totalSec, secLo: secLo, secHi: secHi,
      savedSec: Math.round(baseSec) - totalSec,
      savedPct: baseSec > 0 ? (Math.round(baseSec) - totalSec) / baseSec * 100 : 0,
      halfFrac: halfFrac, shakeSec: shakeSec,
      tempDelta: d.tempDelta, tempLo: loDelta, tempHi: hiDelta,
      timeFactor: d.timeFactor, timeLo: d.timeLo, timeHi: d.timeHi,
      foodKey: foodLine ? foodLine.key : null, foodTime: food.time, foodTemp: food.temp,
      basketKey: basketKey, basketFactor: basket
    };
  }

  function computeMicrowave(inp) {
    if (!inp) { return null; }
    var w1 = Number(inp.srcWatt), w2 = Number(inp.myWatt);
    var mins = Number(inp.min) || 0, secs = Number(inp.sec) || 0;
    var t1 = Math.round(mins * 60 + secs);
    if (!isFinite(w1) || !isFinite(w2) || w1 <= 0 || w2 <= 0 || t1 <= 0) { return null; }
    var t2raw = t1 * w1 / w2;
    var t2 = Math.max(1, Math.round(t2raw));
    var checkSec = Math.max(1, Math.round(t2 * 0.9));
    var stirSec = Math.max(1, Math.round(t2 * 0.5));
    var ratio = w2 / w1;
    var pctChange = (t2 - t1) / t1 * 100;
    return {
      valid: true, w1: w1, w2: w2, t1: t1, t2: t2, t2raw: t2raw,
      checkSec: checkSec, stirSec: stirSec, ratio: ratio, pctChange: pctChange,
      energy: w1 * t1, energyMy: w2 * t2,
      faster: w2 > w1, slower: w2 < w1, same: w2 === w1
    };
  }

  /* =====================================================================
   * 5. Air fryer tab — read / write / render
   * ===================================================================== */

  function defaultAf() {
    return { dir: 'oven2af', unit: state.unit, temp: state.unit === 'F' ? 400 : 200, time: 25, food: 'meat', basket: 'single' };
  }
  function normalizeAf(o) {
    var d = defaultAf();
    if (!o || typeof o !== 'object') { return d; }
    if (DIRECTIONS[o.dir]) { d.dir = o.dir; }
    if (o.unit === 'C' || o.unit === 'F') { d.unit = o.unit; }
    var tp = Number(o.temp); if (isFinite(tp) && tp > 0) { d.temp = tp; }
    var tm = Number(o.time); if (isFinite(tm) && tm > 0) { d.time = tm; }
    if (FOOD_MOD[o.food]) { d.food = o.food; }
    if (BASKET_MOD[o.basket]) { d.basket = o.basket; }
    return d;
  }
  function readAf() {
    var tm = num('af-time');
    return {
      dir: radioVal('af-dir', 'oven2af'),
      unit: radioVal('af-unit', state.unit),
      temp: num('af-temp'),
      time: tm,
      timeMin: tm,
      food: ($('af-food') || {}).value || 'meat',
      basket: ($('af-basket') || {}).value || 'single'
    };
  }
  function writeAf(o) {
    setRadio('af-dir', o.dir);
    setRadio('af-unit', o.unit);
    var tep = $('af-temp'); if (tep) { tep.value = String(o.temp); }
    var tim = $('af-time'); if (tim) { tim.value = String(o.time); }
    var fd = $('af-food'); if (fd) { fd.value = o.food; }
    var bk = $('af-basket'); if (bk) { bk.value = o.basket; }
  }

  function afFoodLabel(key) {
    return t({ meat: 'foodMeat', frozen: 'foodFrozen', veg: 'foodVeg', baking: 'foodBaking' }[key] || 'foodMeat');
  }
  function afBasketLabel(key) {
    return t({ single: 'basketSingle', half: 'basketHalf', full: 'basketFull' }[key] || 'basketSingle');
  }
  function appLabel(dir) {
    if (dir === 'oven2af') { return [t('appOven'), t('appAirFryer')]; }
    if (dir === 'conv2af') { return [t('appConvection'), t('appAirFryer')]; }
    if (dir === 'af2oven') { return [t('appAirFryer'), t('appOven')]; }
    return [t('appAirFryer'), t('appConvection')];
  }

  function recalcAf(trackIt) {
    var inp = readAf();
    if (inp.unit !== state.unit) { state.unit = inp.unit; }
    var r = computeAirfryer(inp);
    state.afResult = r;
    renderAf(inp, r);
    writeStore(STORE_AF, inp);
    if (trackIt) { track('af_calculate', { dir: inp.dir, unit: inp.unit, temp: inp.temp, time: inp.time, food: inp.food, basket: inp.basket }); }
  }

  function setText(id, text) { var el = $(id); if (el) { el.textContent = text; } }

  function renderAf(inp, r) {
    var toAF = r ? r.toAF : (inp.dir === 'oven2af' || inp.dir === 'conv2af');
    var u = inp.unit === 'F' ? 'F' : 'C';
    setText('af-temp-unit', '°' + u);
    /* show / hide food & basket (only when converting TO an air fryer) */
    var flds = ['af-food-field', 'af-basket-field'];
    for (var i = 0; i < flds.length; i++) {
      var el = $(flds[i]);
      if (el) { el.hidden = !toAF; }
    }
    var offHint = $('af-off-hint'); if (offHint) { offHint.hidden = toAF; }

    var titleKey = { oven2af: 'afResOven2af', conv2af: 'afResConv2af', af2oven: 'afResAf2oven', af2conv: 'afResAf2conv' }[inp.dir] || 'afResOven2af';
    var titleEl = $('af-result-title');
    if (titleEl) { titleEl.setAttribute('data-i18n', titleKey); titleEl.textContent = t(titleKey); }

    if (!r) {
      setText('af-out-temp', '—');
      setText('af-out-temp-range', t('afInvalid'));
      setText('af-out-time', '—'); setText('af-out-time-sub', '');
      setText('af-out-time-range', '—');
      setText('af-out-saved-label', t('afOutSavedLabel')); setText('af-out-saved', '—'); setText('af-out-saved-sub', '');
      setText('af-out-shake-label', t('afOutShakeLabel')); setText('af-out-shake', '—'); setText('af-out-shake-sub', '');
      setText('af-bd-source', '—'); setText('af-bd-temp', '—'); setText('af-bd-time', '—');
      setText('af-bd-food', '—'); setText('af-bd-basket', '—'); setText('af-bd-final', '—');
      setText('af-out-note', '');
      return;
    }

    var apps = appLabel(r.dir);
    var srcApp = apps[0], dstApp = apps[1];

    setText('af-out-temp', r.tempC + '°C / ' + r.tempF + '°F');
    setText('af-out-temp-range', tpl('afTempRangeTpl', { cLo: r.rangeC[0], cHi: r.rangeC[1], fLo: r.rangeF[0], fHi: r.rangeF[1] }));
    setText('af-out-time', fmtClock(r.totalSec));
    setText('af-out-time-sub', tpl('afFromTpl', { time: fmtClock(r.srcTimeSec) }));
    setText('af-out-time-range', fmtClock(r.secLo) + '–' + fmtClock(r.secHi));

    if (r.savedSec >= 0) {
      setText('af-out-saved-label', t('afOutSavedLabel'));
      setText('af-out-saved', fmtClock(r.savedSec));
      setText('af-out-saved-sub', '−' + Math.round(Math.abs(r.savedPct)) + '%');
    } else {
      setText('af-out-saved-label', t('afOutAddedLabel'));
      setText('af-out-saved', fmtClock(-r.savedSec));
      setText('af-out-saved-sub', '+' + Math.round(Math.abs(r.savedPct)) + '%');
    }

    /* halfway alert wording */
    var isBaking = r.toAF && r.foodKey === 'baking';
    if (!r.toAF) {
      setText('af-out-shake-label', t('afOutTrayLabel'));
      setText('af-out-shake-sub', t('afOutShakeSubHalf'));
    } else if (isBaking) {
      setText('af-out-shake-label', t('afOutRotateLabel'));
      setText('af-out-shake-sub', t('afOutShakeSubTwoThirds'));
    } else {
      setText('af-out-shake-label', t('afOutShakeLabel'));
      setText('af-out-shake-sub', t('afOutShakeSubHalf'));
    }
    setText('af-out-shake', fmtClock(r.shakeSec));

    /* breakdown */
    setText('af-bd-source', tpl('afSourceTpl', { app: srcApp, temp: fmtNum(r.srcTemp, r.srcTemp % 1 ? 1 : 0), unit: '°' + u, time: fmtNum(r.srcTimeMin, r.srcTimeMin % 1 ? 1 : 0), min: t('afMinSuffix') }));
    if (u === 'F') {
      var dF = r.tempDelta * 9 / 5;
      var loF = Math.min(r.tempLo, r.tempHi) * 9 / 5;
      var hiF = Math.max(r.tempLo, r.tempHi) * 9 / 5;
      setText('af-bd-temp', tpl('afTempDeltaTpl', { delta: fmtSignedInt(dF), unit: '°F', lo: fmtSignedInt(loF), hi: fmtSignedInt(hiF) }));
    } else {
      setText('af-bd-temp', tpl('afTempDeltaTpl', { delta: fmtSignedInt(r.tempDelta), unit: '°C', lo: fmtSignedInt(r.tempLo), hi: fmtSignedInt(r.tempHi) }));
    }
    setText('af-bd-time', tpl('afTimeFactorTpl', { f: fmt2(r.timeFactor), lo: fmt2(r.timeLo), hi: fmt2(r.timeHi) }));

    if (r.toAF) {
      var fLine = tpl('afFoodLineTpl', { name: afFoodLabel(r.foodKey), f: fmt2(r.foodTime) });
      if (r.foodTemp) { fLine += ' · ' + fmtSignedDeltaC(r.foodTemp); }
      setText('af-bd-food', fLine);
      setText('af-bd-basket', tpl('afBasketLineTpl', { name: afBasketLabel(r.basketKey), f: fmt2(r.basketFactor) }));
    } else {
      setText('af-bd-food', t('afNoApply'));
      setText('af-bd-basket', t('afNoApply'));
    }
    setText('af-bd-final', tpl('afFinalTpl', { app: dstApp, c: r.tempC, f: r.tempF, time: fmtClock(r.totalSec) }));

    /* tip */
    var tipKey = 'afTipGeneral';
    if (r.toAF && r.basketKey === 'full') { tipKey = 'afTipFull'; }
    else if (isBaking) { tipKey = 'afTipBaking'; }
    else if (!r.toAF) { tipKey = 'afTipToOven'; }
    else if (r.toAF && r.foodKey === 'frozen') { tipKey = 'afTipFrozen'; }
    setText('af-out-note', t(tipKey));
  }

  function buildAfSummary() {
    var r = state.afResult; if (!r) { return ''; }
    var apps = appLabel(r.dir);
    var lines = [];
    lines.push(t('afCopyHeader'));
    lines.push(apps[0] + ' → ' + apps[1]);
    lines.push(tpl('afSourceTpl', { app: apps[0], temp: fmtNum(r.srcTemp, r.srcTemp % 1 ? 1 : 0), unit: '°' + r.unit, time: fmtNum(r.srcTimeMin, r.srcTimeMin % 1 ? 1 : 0), min: t('afMinSuffix') }));
    lines.push(tpl('afFinalTpl', { app: apps[1], c: r.tempC, f: r.tempF, time: fmtClock(r.totalSec) }));
    lines.push(tpl('afTempRangeTpl', { cLo: r.rangeC[0], cHi: r.rangeC[1], fLo: r.rangeF[0], fHi: r.rangeF[1] }));
    lines.push(t('afOutTimeRangeLabel') + ': ' + fmtClock(r.secLo) + '–' + fmtClock(r.secHi));
    lines.push(t(r.toAF ? 'afOutShakeLabel' : 'afOutTrayLabel') + ': ' + fmtClock(r.shakeSec));
    lines.push(PAGE_URL + '#airfryer');
    return lines.join('\n');
  }

  function sendAfToTimer() {
    var r = state.afResult;
    if (!r) { return; }
    var apps = appLabel(r.dir);
    var label = apps[1] + ' ' + r.tempC + '°C · ' + fmtClock(r.totalSec);
    var kind = !r.toAF || (r.toAF && r.foodKey === 'baking') ? 'rotate' : 'shake';
    var tm = addTimer({ label: label, totalSec: r.totalSec, shakeFrac: r.halfFrac, alertKind: kind });
    if (tm) {
      activateTab('timer');
      setTimeout(function () {
        var card = $('tm-card-' + tm.id);
        if (card && card.scrollIntoView) { card.scrollIntoView({ block: 'center' }); }
      }, 60);
    }
    track('send_to_timer', { from: 'airfryer' });
  }

  /* =====================================================================
   * 6. Microwave tab — read / write / render
   * ===================================================================== */

  function defaultMw() { return { src: '700', custom: 700, myWatt: 1000, min: 3, sec: 0 }; }
  function normalizeMw(o) {
    var d = defaultMw();
    if (!o || typeof o !== 'object') { return d; }
    if (typeof o.src === 'string' && (o.src === 'custom' || ['500', '600', '700', '800', '900', '1000', '1100', '1200'].indexOf(o.src) !== -1)) { d.src = o.src; }
    var c = Number(o.custom); if (isFinite(c) && c > 0) { d.custom = c; }
    var m = Number(o.myWatt); if (isFinite(m) && m > 0) { d.myWatt = m; }
    var mi = Number(o.min); if (isFinite(mi) && mi >= 0) { d.min = mi; }
    var se = Number(o.sec); if (isFinite(se) && se >= 0) { d.sec = se; }
    return d;
  }
  function readMw() {
    var src = ($('mw-src') || {}).value || '700';
    var custom = num('mw-src-custom');
    var srcWatt = src === 'custom' ? custom : parseFloat(src);
    return {
      src: src,
      custom: custom || 700,
      myWatt: num('mw-my-watt'),
      min: num('mw-min'),
      sec: num('mw-sec')
    };
  }
  function writeMw(o) {
    var sel = $('mw-src'); if (sel) { sel.value = o.src; }
    var cf = $('mw-src-custom'); if (cf) { cf.value = String(o.custom); }
    var mw = $('mw-my-watt'); if (mw) { mw.value = String(o.myWatt); }
    var mi = $('mw-min'); if (mi) { mi.value = String(o.min); }
    var se = $('mw-sec'); if (se) { se.value = String(o.sec); }
    var cw = $('mw-custom-field'); if (cw) { cw.hidden = o.src !== 'custom'; }
  }

  function renderMwPresets() {
    var box = $('mw-presets'); if (!box) { return; }
    var li = state.lang === 'ko' ? 1 : 0;
    var html = '';
    for (var i = 0; i < MW_PRESETS.length; i++) {
      var p = MW_PRESETS[i];
      html += '<button class="preset-btn" type="button" data-mw-preset="' + p.id + '">' + esc(p.name[li]) + ' · ' + p.watt + 'W ' + fmtClock(p.sec) + '</button>';
    }
    box.innerHTML = html;
  }
  function markMwPreset() {
    var inp = readMw();
    var srcWatt = inp.src === 'custom' ? inp.custom : parseFloat(inp.src);
    var t1 = Math.round((inp.min || 0) * 60 + (inp.sec || 0));
    var btns = qsa('#mw-presets [data-mw-preset]');
    for (var i = 0; i < btns.length; i++) {
      var p = null;
      for (var j = 0; j < MW_PRESETS.length; j++) { if (MW_PRESETS[j].id === btns[i].getAttribute('data-mw-preset')) { p = MW_PRESETS[j]; } }
      var on = !!p && p.watt === Math.round(srcWatt) && p.sec === t1;
      btns[i].classList.toggle('is-active', on);
    }
  }

  function recalcMw(trackIt) {
    var inp = readMw();
    var srcWatt = inp.src === 'custom' ? inp.custom : parseFloat(inp.src);
    var r = computeMicrowave({ srcWatt: srcWatt, myWatt: inp.myWatt, min: inp.min, sec: inp.sec });
    state.mwResult = r;
    renderMw(inp, srcWatt, r);
    writeStore(STORE_MW, inp);
    markMwPreset();
    if (trackIt) { track('mw_calculate', { srcWatt: srcWatt, myWatt: inp.myWatt, min: inp.min, sec: inp.sec }); }
  }

  function renderMw(inp, srcWatt, r) {
    var customField = $('mw-custom-field'); if (customField) { customField.hidden = inp.src !== 'custom'; }
    if (!r) {
      setText('mw-out-time-label', '');
      setText('mw-out-time', '—');
      setText('mw-out-status', t('mwInvalid'));
      setText('mw-out-check', '—'); setText('mw-out-stir', '—');
      setText('mw-out-energy', '—'); setText('mw-out-energy-sub', '');
      setText('mw-out-ratio', '—'); setText('mw-out-ratio-sub', '');
      setText('mw-bd-recipe', '—'); setText('mw-bd-formula', '—'); setText('mw-bd-plan', '—'); setText('mw-bd-final', '—');
      setText('mw-out-note', '');
      return;
    }
    setText('mw-out-time-label', tpl('mwTimeAtTpl', { w: r.w2 }));
    setText('mw-out-time', fmtClock(r.t2));
    if (r.faster) {
      setText('mw-out-status', tpl('mwFasterTpl', { pct: Math.round(Math.abs(r.pctChange)), w: r.w1, time: fmtClock(r.t1) }));
    } else if (r.slower) {
      setText('mw-out-status', tpl('mwSlowerTpl', { pct: Math.round(Math.abs(r.pctChange)), w: r.w1, time: fmtClock(r.t1) }));
    } else {
      setText('mw-out-status', tpl('mwSameTpl', { time: fmtClock(r.t1) }));
    }
    setText('mw-out-check', fmtClock(r.checkSec));
    setText('mw-out-stir', fmtClock(r.stirSec));
    setText('mw-out-energy', fmtNum(r.energy) + ' J');
    setText('mw-out-energy-sub', tpl('mwEnergySubTpl', { w: r.w1, t: r.t1 }));
    setText('mw-out-ratio', fmt2(r.ratio) + '×');
    setText('mw-out-ratio-sub', tpl('mwRatioSubTpl', { w2: r.w2, w1: r.w1 }));
    setText('mw-bd-recipe', tpl('mwRecipeTpl', { w: r.w1, time: fmtClock(r.t1) }));
    setText('mw-bd-formula', tpl('mwFormulaTpl', { t1: r.t1, w1: r.w1, w2: r.w2, t2: r.t2 }));
    setText('mw-bd-plan', tpl('mwPlanTpl', { check: fmtClock(r.checkSec), time: fmtClock(r.t2) }));
    setText('mw-bd-final', tpl('mwRecipeTpl', { w: r.w2, time: fmtClock(r.t2) }));
    setText('mw-out-note', t(r.faster ? 'mwTipFaster' : (r.slower ? 'mwTipSlower' : 'mwTipGeneral')));
  }

  function buildMwSummary() {
    var r = state.mwResult; if (!r) { return ''; }
    var lines = [];
    lines.push(t('mwCopyHeader'));
    lines.push(t('mwBdRecipe') + ': ' + tpl('mwRecipeTpl', { w: r.w1, time: fmtClock(r.t1) }));
    lines.push(tpl('mwTimeAtTpl', { w: r.w2 }) + ': ' + fmtClock(r.t2));
    lines.push(tpl('mwFormulaTpl', { t1: r.t1, w1: r.w1, w2: r.w2, t2: r.t2 }));
    lines.push(tpl('mwPlanTpl', { check: fmtClock(r.checkSec), time: fmtClock(r.t2) }));
    lines.push(PAGE_URL + '#microwave');
    return lines.join('\n');
  }

  function sendMwToTimer() {
    var r = state.mwResult;
    if (!r) { return; }
    var label = t('appMicrowave') + ' ' + r.w2 + ' W · ' + fmtClock(r.t2);
    var tm = addTimer({ label: label, totalSec: r.t2, shakeFrac: 0.5, alertKind: 'stir' });
    if (tm) {
      activateTab('timer');
      setTimeout(function () {
        var card = $('tm-card-' + tm.id);
        if (card && card.scrollIntoView) { card.scrollIntoView({ block: 'center' }); }
      }, 60);
    }
    track('send_to_timer', { from: 'microwave' });
  }

  /* =====================================================================
   * 7. Cheat sheet
   * ===================================================================== */

  function tempLine(c) {
    return c + '°C / ' + round5(cToF(c)) + '°F';
  }
  function guideCard(g, li) {
    var catKey = { frozen: 'gdCatFrozen', meat: 'gdCatMeat', veg: 'gdCatVeg', easy: 'gdCatEasy' }[g.cat];
    var afDd, ovDd, mwDd, safeDd;
    if (g.afC !== null && g.afC !== undefined) {
      afDd = '<dd><span class="gd-temp">' + tempLine(g.afC) + '</span><span class="gd-time">' + g.afMin[0] + '–' + g.afMin[1] + esc(t('afMinSuffix')) + '</span></dd>';
    } else {
      afDd = '<dd class="is-none">—</dd>';
    }
    if (g.ovenC !== null && g.ovenC !== undefined) {
      ovDd = '<dd><span class="gd-temp">' + tempLine(g.ovenC) + '</span><span class="gd-time">' + g.ovenMin[0] + '–' + g.ovenMin[1] + esc(t('afMinSuffix')) + '</span></dd>';
    } else {
      ovDd = '<dd class="is-none">—</dd>';
    }
    if (g.micro) {
      var at1000 = Math.round(g.micro.sec * g.micro.watt / 1000);
      mwDd = '<dd><span class="gd-temp">' + g.micro.watt + ' W · ' + fmtClock(g.micro.sec) + '</span><span class="gd-time">1000 W · ' + fmtClock(at1000) + '</span></dd>';
    } else {
      mwDd = '<dd class="is-none">—</dd>';
    }
    if (g.safe) {
      safeDd = '<dd>' + g.safe[0] + '°C / ' + g.safe[1] + '°F</dd>';
    } else {
      safeDd = '<dd class="is-none">' + esc(t('gdSafeNone')) + '</dd>';
    }
    var actions = '';
    if (g.afC !== null && g.afC !== undefined) {
      actions += '<button class="btn btn-sm" type="button" data-gd-timer="' + g.id + '">⏱ ' + esc(t('gdTimerBtn')) + '</button>';
    }
    if (g.micro) {
      actions += '<button class="btn btn-sm" type="button" data-gd-mw="' + g.id + '">' + esc(t('gdMwBtn')) + '</button>';
    }
    return '<article class="gd-card" data-cat="' + g.cat + '" data-guide="' + g.id + '">' +
      '<div class="gd-head"><span class="gd-cat gd-cat-' + g.cat + '">' + esc(t(catKey)) + '</span><h3 class="gd-name">' + esc(g.name[li]) + '</h3></div>' +
      '<dl class="gd-rows">' +
      '<div><dt>' + esc(t('gdColAf')) + '</dt>' + afDd + '</div>' +
      '<div><dt>' + esc(t('gdColOven')) + '</dt>' + ovDd + '</div>' +
      '<div><dt>' + esc(t('gdColMw')) + '</dt>' + mwDd + '</div>' +
      '<div class="gd-safe"><dt>' + esc(t('gdColSafe')) + '</dt>' + safeDd + '</div>' +
      '</dl>' +
      '<p class="gd-note">' + esc(g.note[li]) + '</p>' +
      (actions ? '<div class="gd-actions">' + actions + '</div>' : '') +
      '</article>';
  }

  function renderGuides() {
    var list = $('gd-list'); if (!list) { return; }
    var q = (($('gd-search') || {}).value || '').trim().toLowerCase();
    var cat = state.gdCat || 'all';
    var li = state.lang === 'ko' ? 1 : 0;
    var html = '';
    var shown = 0;
    for (var i = 0; i < GUIDES.length; i++) {
      var g = GUIDES[i];
      if (cat !== 'all' && g.cat !== cat) { continue; }
      if (q) {
        var hay = (g.name[0] + ' ' + g.name[1] + ' ' + g.kw + ' ' + g.id).toLowerCase();
        if (hay.indexOf(q) === -1) { continue; }
      }
      shown++;
      html += guideCard(g, li);
    }
    if (!shown) { html = '<p class="gd-empty">' + esc(t('gdEmpty')) + '</p>'; }
    list.innerHTML = html;
    setText('gd-count', tpl('gdCountTpl', { shown: shown, total: GUIDES.length }));
  }

  function guideById(id) {
    for (var i = 0; i < GUIDES.length; i++) { if (GUIDES[i].id === id) { return GUIDES[i]; } }
    return null;
  }

  function guideToTimer(id) {
    var g = guideById(id); if (!g || g.afC === null || g.afC === undefined) { return; }
    var li = state.lang === 'ko' ? 1 : 0;
    var midMin = (g.afMin[0] + g.afMin[1]) / 2;
    var label = g.name[li] + ' · ' + g.afC + '°C';
    var tm = addTimer({ label: label, totalSec: Math.round(midMin * 60), shakeFrac: 0.5, alertKind: 'shake' });
    if (tm) {
      activateTab('timer');
      setTimeout(function () {
        var card = $('tm-card-' + tm.id);
        if (card && card.scrollIntoView) { card.scrollIntoView({ block: 'center' }); }
      }, 60);
    }
    track('guide_timer', { guide: id });
  }

  function guideToMicrowave(id) {
    var g = guideById(id); if (!g || !g.micro) { return; }
    var o = defaultMw();
    o.src = String(g.micro.watt);
    o.custom = g.micro.watt;
    o.myWatt = state.mwResult ? state.mwResult.w2 : (num('mw-my-watt') || 1000);
    o.min = Math.floor(g.micro.sec / 60);
    o.sec = g.micro.sec % 60;
    writeMw(o);
    activateTab('microwave');
    recalcMw(true);
    track('guide_mw', { guide: id });
  }

  /* =====================================================================
   * 8. Timer
   * ===================================================================== */

  var timerSeq = 0;

  function ensureAudio() {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) { return null; }
      if (!state.audioCtx) { state.audioCtx = new Ctx(); }
      if (state.audioCtx.state === 'suspended') { state.audioCtx.resume(); }
      return state.audioCtx;
    } catch (e) { return null; }
  }

  function beep(count) {
    try {
      var ctx = ensureAudio();
      if (!ctx) { return; }
      var now = ctx.currentTime;
      for (var i = 0; i < count; i++) {
        var o = ctx.createOscillator();
        var g = ctx.createGain();
        o.type = 'sine';
        o.frequency.value = 880;
        var t0 = now + i * 0.32;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.22, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
        o.connect(g); g.connect(ctx.destination);
        o.start(t0); o.stop(t0 + 0.24);
      }
    } catch (e) { /* ignore */ }
  }

  var alertHideTimer = null;
  function showTimerBanner(msg, kind) {
    var el = $('timer-alert'); if (!el) { return; }
    setText('timer-alert-text', msg);
    el.className = 'timer-alert show is-' + kind;
    if (alertHideTimer) { clearTimeout(alertHideTimer); }
    alertHideTimer = setTimeout(function () { el.classList.remove('show'); }, 15000);
  }
  function hideTimerBanner() {
    var el = $('timer-alert'); if (el) { el.classList.remove('show'); }
    if (alertHideTimer) { clearTimeout(alertHideTimer); alertHideTimer = null; }
  }

  function triggerAlert(kind, tm) {
    var msg;
    if (kind === 'half') {
      if (tm.alertKind === 'rotate') { msg = tpl('tmAlertHalfRotate', { label: tm.label }); }
      else if (tm.alertKind === 'stir') { msg = tpl('tmAlertHalfStir', { label: tm.label }); }
      else { msg = tpl('tmAlertHalfShake', { label: tm.label }); }
    } else {
      msg = tpl('tmAlertDone', { label: tm.label });
    }
    showTimerBanner(msg, kind);
    beep(kind === 'done' ? 3 : 2);
    track('timer_alert', { kind: kind, seconds: tm.totalSec });
  }

  function timerRemain(tm) {
    if (tm.running) { return Math.max(0, (tm.endAt - Date.now()) / 1000); }
    return Math.max(0, tm.remain);
  }

  function addTimer(opts) {
    if (state.timers.length >= MAX_TIMERS) {
      showToast(t('tmMaxToast'));
      return null;
    }
    var total = Math.max(1, Math.round(opts && opts.totalSec ? opts.totalSec : 0));
    var label = (opts && opts.label ? String(opts.label) : '').trim() || t('tmDefaultLabel');
    var tm = {
      id: ++timerSeq,
      label: label,
      totalSec: total,
      remain: total,
      endAt: 0,
      running: false,
      halfDone: false,
      done: false,
      shakeFrac: (opts && opts.shakeFrac > 0) ? opts.shakeFrac : 0,
      alertKind: (opts && opts.alertKind) || 'shake'
    };
    state.timers.push(tm);
    renderTimers();
    showToast(tpl('tmAddedToast', { label: tm.label }));
    track('timer_add', { seconds: total, from: (opts && opts.from) || 'timer_tab' });
    return tm;
  }

  function findTimer(id) {
    for (var i = 0; i < state.timers.length; i++) { if (state.timers[i].id === id) { return state.timers[i]; } }
    return null;
  }

  function timerStatusKey(tm) {
    if (tm.done) { return 'tmStatusDone'; }
    if (tm.halfDone && !tm.done) { return tm.alertKind === 'rotate' ? 'tmStatusHalfRotate' : (tm.alertKind === 'stir' ? 'tmStatusHalfStir' : 'tmStatusHalf'); }
    if (tm.running) { return 'tmStatusRunning'; }
    if (tm.remain < tm.totalSec) { return 'tmStatusPaused'; }
    return 'tmStatusReady';
  }

  function timerMetaText(tm) {
    if (tm.shakeFrac > 0) {
      var alertWord = tm.alertKind === 'rotate' ? t('tmAlertRotate') : (tm.alertKind === 'stir' ? t('tmAlertStir') : t('tmAlertShake'));
      return tpl('tmMetaTpl', { total: fmtClock(tm.totalSec), alert: alertWord, at: fmtClock(Math.round(tm.totalSec * tm.shakeFrac)) });
    }
    return tpl('tmMetaNoAlert', { total: fmtClock(tm.totalSec) });
  }

  function renderTimers() {
    var list = $('tm-list'); if (!list) { return; }
    var li = state.lang === 'ko' ? 1 : 0;
    var html = '';
    for (var i = 0; i < state.timers.length; i++) {
      var tm = state.timers[i];
      var rem = timerRemain(tm);
      var pct = Math.min(100, Math.max(0, (1 - rem / tm.totalSec) * 100));
      var cls = 'timer-card';
      if (tm.done) { cls += ' is-done'; }
      else if (tm.halfDone) { cls += ' is-half'; }
      else if (tm.running) { cls += ' is-running'; }
      var halfMark = '';
      if (tm.shakeFrac > 0 && tm.shakeFrac < 1) {
        halfMark = '<span class="timer-half-mark" style="left:' + Math.round(tm.shakeFrac * 100) + '%"></span>';
      }
      html += '<article class="' + cls + '" id="tm-card-' + tm.id + '" data-timer="' + tm.id + '">' +
        '<div class="timer-card-head">' +
        '<div><p class="timer-label">' + esc(tm.label) + '</p><p class="timer-meta">' + esc(timerMetaText(tm)) + '</p></div>' +
        '<button class="timer-remove" type="button" data-tm-remove="' + tm.id + '" aria-label="' + esc(t('tmRemoveAria')) + '">×</button>' +
        '</div>' +
        '<p class="timer-time" id="tm-time-' + tm.id + '">' + fmtClock(Math.ceil(rem)) + '</p>' +
        '<div class="timer-progress"><span class="timer-progress-fill" id="tm-fill-' + tm.id + '" style="width:' + pct.toFixed(1) + '%"></span>' + halfMark + '</div>' +
        '<p class="timer-status" id="tm-status-' + tm.id + '">' + esc(t(timerStatusKey(tm))) + '</p>' +
        '<div class="timer-actions">' +
        '<button class="btn' + (tm.running ? '' : ' btn-primary') + '" type="button" data-tm-toggle="' + tm.id + '">' + esc(t(tm.running ? 'tmBtnPause' : 'tmBtnStart')) + '</button>' +
        '<button class="btn" type="button" data-tm-reset="' + tm.id + '">' + esc(t('tmBtnReset')) + '</button>' +
        '</div>' +
        '</article>';
    }
    list.innerHTML = html;
    var empty = $('tm-empty'); if (empty) { empty.hidden = state.timers.length > 0; }
    setText('tm-capacity', tpl('tmCapacityTpl', { n: state.timers.length, max: MAX_TIMERS }));
    var anyRunning = false;
    for (var k = 0; k < state.timers.length; k++) { if (state.timers[k].running) { anyRunning = true; } }
    if (anyRunning) { startTicker(); } else { stopTicker(); }
    updateDocTitle();
  }

  function startTicker() {
    if (state.tickHandle) { return; }
    state.tickHandle = setInterval(tick, 250);
  }
  function stopTicker() {
    if (state.tickHandle) { clearInterval(state.tickHandle); state.tickHandle = null; }
  }

  function tick() {
    var now = Date.now();
    var changed = false;
    var anyRunning = false;
    for (var i = 0; i < state.timers.length; i++) {
      var tm = state.timers[i];
      if (!tm.running) { continue; }
      anyRunning = true;
      var rem = Math.max(0, (tm.endAt - now) / 1000);
      if (tm.shakeFrac > 0 && !tm.halfDone && rem <= tm.totalSec * (1 - tm.shakeFrac)) {
        tm.halfDone = true;
        tm.remain = rem;
        triggerAlert('half', tm);
        changed = true;
        continue;
      }
      if (rem <= 0) {
        tm.running = false;
        tm.done = true;
        tm.remain = 0;
        triggerAlert('done', tm);
        changed = true;
        continue;
      }
      tm.remain = rem;
      var timeEl = $('tm-time-' + tm.id);
      if (timeEl) { timeEl.textContent = fmtClock(Math.ceil(rem)); }
      var fill = $('tm-fill-' + tm.id);
      if (fill) { fill.style.width = Math.min(100, Math.max(0, (1 - rem / tm.totalSec) * 100)).toFixed(1) + '%'; }
    }
    if (changed) { renderTimers(); return; }
    updateDocTitle();
    if (!anyRunning) { stopTicker(); }
  }

  function startTimer(id) {
    var tm = findTimer(id); if (!tm) { return; }
    if (tm.done) { tm.done = false; tm.halfDone = false; tm.remain = tm.totalSec; }
    if (tm.remain <= 0) { tm.remain = tm.totalSec; }
    ensureAudio();
    tm.endAt = Date.now() + tm.remain * 1000;
    tm.running = true;
    renderTimers();
    track('timer_start', { seconds: tm.totalSec });
  }
  function pauseTimer(id) {
    var tm = findTimer(id); if (!tm) { return; }
    tm.remain = Math.max(0, (tm.endAt - Date.now()) / 1000);
    tm.running = false;
    renderTimers();
    track('timer_pause', { seconds: tm.totalSec });
  }
  function resetTimer(id) {
    var tm = findTimer(id); if (!tm) { return; }
    tm.running = false; tm.done = false; tm.halfDone = false; tm.remain = tm.totalSec; tm.endAt = 0;
    renderTimers();
    track('timer_reset', { seconds: tm.totalSec });
  }
  function removeTimer(id) {
    state.timers = state.timers.filter(function (x) { return x.id !== id; });
    renderTimers();
    track('timer_remove', {});
  }

  function updateDocTitle() {
    var minRem = null;
    for (var i = 0; i < state.timers.length; i++) {
      var tm = state.timers[i];
      if (tm.running) {
        var rem = Math.max(0, (tm.endAt - Date.now()) / 1000);
        if (minRem === null || rem < minRem) { minRem = rem; }
      }
    }
    if (minRem !== null) {
      document.title = '⏱ ' + fmtClock(Math.ceil(minRem)) + ' — ' + META_TEXT[state.lang].title;
    } else {
      document.title = META_TEXT[state.lang].title;
    }
  }

  function addTimerFromForm() {
    var mins = num('tm-min'), secs = num('tm-sec');
    var total = Math.round(mins * 60 + secs);
    if (!(total > 0)) { showToast(t('tmNeedTime')); return; }
    var labelInput = $('tm-label');
    var label = labelInput ? labelInput.value : '';
    var shake = $('tm-shake') ? $('tm-shake').checked : true;
    var tm = addTimer({ label: label, totalSec: total, shakeFrac: shake ? 0.5 : 0, alertKind: 'shake', from: 'timer_tab' });
    if (tm && labelInput) { labelInput.value = ''; }
  }

  /* =====================================================================
   * 9. Language / theme / tabs
   * ===================================================================== */

  function updateThemeLabel() {
    var lbl = $('theme-label');
    if (lbl) { lbl.textContent = state.theme === 'dark' ? t('themeLight') : t('themeDark'); }
    var btn = $('theme-toggle');
    if (btn) {
      btn.setAttribute('aria-label', state.theme === 'dark'
        ? (state.lang === 'ko' ? '라이트 테마로 전환' : 'Switch to light theme')
        : (state.lang === 'ko' ? '다크 테마로 전환' : 'Switch to dark theme'));
    }
  }

  function applyLang(lang) {
    state.lang = (lang === 'ko') ? 'ko' : 'en';
    document.documentElement.lang = state.lang;
    var els = qsa('[data-i18n]');
    for (var i = 0; i < els.length; i++) {
      var key = els[i].getAttribute('data-i18n');
      if (!key) { continue; }
      var val = (I18N[state.lang] && I18N[state.lang][key] !== undefined) ? I18N[state.lang][key] : I18N.en[key];
      if (val !== undefined) { els[i].textContent = val; }
    }
    var phEls = qsa('[data-i18n-ph]');
    for (var p = 0; p < phEls.length; p++) {
      var pk = phEls[p].getAttribute('data-i18n-ph');
      if (!pk) { continue; }
      var pv = (I18N[state.lang] && I18N[state.lang][pk] !== undefined) ? I18N[state.lang][pk] : I18N.en[pk];
      if (pv !== undefined) { phEls[p].setAttribute('placeholder', pv); }
    }
    var md = qs('meta[name="description"]');
    if (md) { md.setAttribute('content', META_TEXT[state.lang].desc); }
    var ogt = qs('meta[property="og:title"]');
    if (ogt) { ogt.setAttribute('content', META_TEXT[state.lang].title); }
    var ogd = qs('meta[property="og:description"]');
    if (ogd) { ogd.setAttribute('content', META_TEXT[state.lang].desc); }
    var langLabel = $('lang-label');
    if (langLabel) { langLabel.textContent = state.lang === 'ko' ? 'EN' : '한국어'; }
    var langBtn = $('lang-toggle');
    if (langBtn) {
      langBtn.setAttribute('aria-label', state.lang === 'ko' ? 'Switch to English' : '한국어로 전환');
      langBtn.setAttribute('title', state.lang === 'ko' ? 'English' : '한국어');
    }
    updateThemeLabel();
    updateDocTitle();
    /* re-render dynamic parts in the new language */
    renderMwPresets();
    recalcAf(false);
    recalcMw(false);
    renderGuides();
    renderTimers();
  }

  function applyTheme(theme) {
    state.theme = theme === 'dark' ? 'dark' : 'light';
    if (state.theme === 'dark') { document.documentElement.setAttribute('data-theme', 'dark'); }
    else { document.documentElement.removeAttribute('data-theme'); }
    updateThemeLabel();
  }

  function tabFromLocation() {
    var h = (location.hash || '').replace(/^#/, '').toLowerCase();
    if (TAB_IDS.indexOf(h) !== -1) { return h; }
    try {
      var p = new URLSearchParams(location.search).get('tab');
      if (p && TAB_IDS.indexOf(p.toLowerCase()) !== -1) { return p.toLowerCase(); }
    } catch (e) { /* ignore */ }
    return null;
  }

  function activateTab(tab, opts) {
    if (TAB_IDS.indexOf(tab) === -1) { tab = 'airfryer'; }
    state.tab = tab;
    var btns = qsa('.tab-btn');
    for (var i = 0; i < btns.length; i++) {
      var on = btns[i].getAttribute('data-tab') === tab;
      btns[i].classList.toggle('active', on);
      btns[i].setAttribute('aria-selected', on ? 'true' : 'false');
      btns[i].tabIndex = on ? 0 : -1;
      if (on) { btns[i].scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    }
    var panels = qsa('.tab-panel');
    for (var j = 0; j < panels.length; j++) {
      var isOn = panels[j].getAttribute('data-panel') === tab;
      panels[j].hidden = !isOn;
      panels[j].classList.toggle('active', isOn);
    }
    var o = opts || {};
    if (!o.silent) {
      try { history.replaceState(null, '', '#' + tab); } catch (e) { location.hash = tab; }
    }
    if (!o.noTrack && state.initialized) { track('tab_switch', { tab: tab }); }
  }

  /* =====================================================================
   * 10. Events
   * ===================================================================== */

  function bindEvents() {
    /* header */
    var langBtn = $('lang-toggle');
    if (langBtn) {
      langBtn.addEventListener('click', function () {
        var next = state.lang === 'ko' ? 'en' : 'ko';
        applyLang(next);
        try { localStorage.setItem(STORE_LANG, next); } catch (e) { /* ignore */ }
        track('lang_switch', { lang: next });
      });
    }
    var themeBtn = $('theme-toggle');
    if (themeBtn) {
      themeBtn.addEventListener('click', function () {
        var next = state.theme === 'dark' ? 'light' : 'dark';
        applyTheme(next);
        try { localStorage.setItem(STORE_THEME, next); } catch (e) { /* ignore */ }
        track('theme_switch', { theme: next });
      });
    }

    /* tabs */
    var btns = qsa('.tab-btn');
    for (var i = 0; i < btns.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () { activateTab(btn.getAttribute('data-tab')); });
        btn.addEventListener('keydown', function (e) {
          var idx = TAB_IDS.indexOf(btn.getAttribute('data-tab'));
          var next = null;
          if (e.key === 'ArrowRight') { next = TAB_IDS[(idx + 1) % TAB_IDS.length]; }
          else if (e.key === 'ArrowLeft') { next = TAB_IDS[(idx - 1 + TAB_IDS.length) % TAB_IDS.length]; }
          else if (e.key === 'Home') { next = TAB_IDS[0]; }
          else if (e.key === 'End') { next = TAB_IDS[TAB_IDS.length - 1]; }
          if (next) {
            e.preventDefault();
            activateTab(next);
            var nb = qs('.tab-btn[data-tab="' + next + '"]');
            if (nb) { nb.focus(); }
          }
        });
      })(btns[i]);
    }
    window.addEventListener('hashchange', function () {
      var t0 = tabFromLocation();
      if (t0 && t0 !== state.tab) { activateTab(t0, { silent: true }); }
    });

    /* air fryer inputs */
    var afIds = ['af-temp', 'af-time', 'af-food', 'af-basket'];
    for (var a = 0; a < afIds.length; a++) {
      var el = $(afIds[a]);
      if (el) {
        el.addEventListener('input', function () { debounce('af_calc', function () { recalcAf(true); }, 150); });
        el.addEventListener('change', function () { recalcAf(true); });
      }
    }
    var dirRadios = qsa('input[name="af-dir"]');
    for (var d = 0; d < dirRadios.length; d++) {
      dirRadios[d].addEventListener('change', function () { recalcAf(true); track('af_dir', { dir: radioVal('af-dir', 'oven2af') }); });
    }
    var unitRadios = qsa('input[name="af-unit"]');
    for (var u = 0; u < unitRadios.length; u++) {
      unitRadios[u].addEventListener('change', function () {
        var newUnit = radioVal('af-unit', 'C');
        var tempEl = $('af-temp');
        var cur = tempEl ? parseFloat(tempEl.value) : NaN;
        if (tempEl && isFinite(cur)) {
          if (state.unit === 'C' && newUnit === 'F') { tempEl.value = String(round5(cToF(cur))); }
          else if (state.unit === 'F' && newUnit === 'C') { tempEl.value = String(round5(fToC(cur))); }
        }
        state.unit = newUnit;
        try { localStorage.setItem(STORE_UNIT, newUnit); } catch (e) { /* ignore */ }
        recalcAf(false);
        track('af_unit_switch', { unit: newUnit });
      });
    }
    var afReset = $('af-reset');
    if (afReset) {
      afReset.addEventListener('click', function () {
        if (!state.initialized) { /* noop */ }
        var sample = defaultAf();
        writeAf(sample);
        recalcAf(false);
        showToast(t('afExampleToast'));
        track('af_example', {});
      });
    }
    var afSend = $('af-send-timer');
    if (afSend) { afSend.addEventListener('click', sendAfToTimer); }
    var afCopy = $('af-copy');
    if (afCopy) { afCopy.addEventListener('click', function () { copyText(buildAfSummary(), t('copyResultToast')); track('copy_result', { from: 'airfryer' }); }); }

    /* microwave inputs */
    var mwIds = ['mw-my-watt', 'mw-min', 'mw-sec', 'mw-src-custom'];
    for (var m = 0; m < mwIds.length; m++) {
      var mel = $(mwIds[m]);
      if (mel) {
        mel.addEventListener('input', function () { debounce('mw_calc', function () { recalcMw(true); }, 150); });
        mel.addEventListener('change', function () { recalcMw(true); });
      }
    }
    var mwSrc = $('mw-src');
    if (mwSrc) { mwSrc.addEventListener('change', function () { recalcMw(true); }); }
    var mwPresets = $('mw-presets');
    if (mwPresets) {
      mwPresets.addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('[data-mw-preset]') : null;
        if (!btn) { return; }
        var id = btn.getAttribute('data-mw-preset');
        var p = null;
        for (var k = 0; k < MW_PRESETS.length; k++) { if (MW_PRESETS[k].id === id) { p = MW_PRESETS[k]; } }
        if (!p) { return; }
        var sel = $('mw-src'); if (sel) { sel.value = String(p.watt); }
        var mi = $('mw-min'); if (mi) { mi.value = String(Math.floor(p.sec / 60)); }
        var se = $('mw-sec'); if (se) { se.value = String(p.sec % 60); }
        recalcMw(false);
        track('mw_preset', { preset: p.id });
      });
    }
    var chips = $('mw-watt-chips');
    if (chips) {
      chips.addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('[data-mw-watt]') : null;
        if (!btn) { return; }
        var w = btn.getAttribute('data-mw-watt');
        var inp = $('mw-my-watt'); if (inp) { inp.value = w; }
        recalcMw(true);
      });
    }
    var mwSend = $('mw-send-timer');
    if (mwSend) { mwSend.addEventListener('click', sendMwToTimer); }
    var mwCopy = $('mw-copy');
    if (mwCopy) { mwCopy.addEventListener('click', function () { copyText(buildMwSummary(), t('copyResultToast')); track('copy_result', { from: 'microwave' }); }); }

    /* guides */
    var gdSearch = $('gd-search');
    if (gdSearch) {
      gdSearch.addEventListener('input', function () { renderGuides(); });
      gdSearch.addEventListener('change', function () { track('guide_search', { q: gdSearch.value || '' }); });
    }
    var gdCats = $('gd-cats');
    if (gdCats) {
      gdCats.addEventListener('change', function () {
        state.gdCat = radioVal('gd-cat', 'all');
        renderGuides();
        track('guide_filter', { cat: state.gdCat });
      });
    }
    var gdList = $('gd-list');
    if (gdList) {
      gdList.addEventListener('click', function (e) {
        var tb = e.target.closest ? e.target.closest('[data-gd-timer]') : null;
        if (tb) { guideToTimer(tb.getAttribute('data-gd-timer')); return; }
        var mb = e.target.closest ? e.target.closest('[data-gd-mw]') : null;
        if (mb) { guideToMicrowave(mb.getAttribute('data-gd-mw')); }
      });
    }

    /* timer */
    var tmAdd = $('tm-add');
    if (tmAdd) { tmAdd.addEventListener('click', addTimerFromForm); }
    var tmQuick = $('tm-quick');
    if (tmQuick) {
      tmQuick.addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('[data-tm-quick]') : null;
        if (!btn) { return; }
        var mi = $('tm-min'); if (mi) { mi.value = btn.getAttribute('data-tm-quick'); }
        var se = $('tm-sec'); if (se) { se.value = '0'; }
      });
    }
    var tmList = $('tm-list');
    if (tmList) {
      tmList.addEventListener('click', function (e) {
        var tg = e.target.closest ? e.target.closest('[data-tm-toggle]') : null;
        if (tg) {
          var id = parseInt(tg.getAttribute('data-tm-toggle'), 10);
          var tm = findTimer(id);
          if (tm) { if (tm.running) { pauseTimer(id); } else { startTimer(id); } }
          return;
        }
        var rs = e.target.closest ? e.target.closest('[data-tm-reset]') : null;
        if (rs) { resetTimer(parseInt(rs.getAttribute('data-tm-reset'), 10)); return; }
        var rm = e.target.closest ? e.target.closest('[data-tm-remove]') : null;
        if (rm) { removeTimer(parseInt(rm.getAttribute('data-tm-remove'), 10)); }
      });
    }
    var alertClose = $('timer-alert-close');
    if (alertClose) { alertClose.addEventListener('click', hideTimerBanner); }

    /* affiliate / gumroad click tracking */
    document.addEventListener('click', function (e) {
      var a = e.target.closest ? e.target.closest('a[data-affiliate], a[data-gumroad]') : null;
      if (!a) { return; }
      if (a.hasAttribute('data-affiliate')) { track('affiliate_click', { item: a.getAttribute('data-affiliate'), tracking_id: AFFILIATE_TRACKING_ID }); }
      if (a.hasAttribute('data-gumroad')) { track('gumroad_click', { item: a.getAttribute('data-gumroad') }); }
    });
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      try {
        navigator.serviceWorker.register('./sw.js').catch(function () { /* ignore */ });
      } catch (e) { /* ignore */ }
    }
  }

  /* =====================================================================
   * 11. Init
   * ===================================================================== */

  function init() {
    var sp = null;
    try { sp = new URLSearchParams(location.search); } catch (e0) { sp = null; }

    /* language: ?lang= > localStorage > default en */
    var lang = sp ? sp.get('lang') : null;
    if (lang !== 'ko' && lang !== 'en') {
      try { lang = localStorage.getItem(STORE_LANG); } catch (e2) { lang = null; }
    }
    if (lang !== 'ko' && lang !== 'en') { lang = DEFAULT_LANG; }
    state.lang = lang;

    /* theme */
    var theme = null;
    try { theme = localStorage.getItem(STORE_THEME); } catch (e3) { theme = null; }
    applyTheme(theme === 'dark' ? 'dark' : 'light');

    /* temperature unit: ?unit= > localStorage > language default (ko: C, en: F) */
    var unit = sp ? (sp.get('unit') || '').toUpperCase() : null;
    if (unit !== 'C' && unit !== 'F') {
      try { unit = localStorage.getItem(STORE_UNIT); } catch (e4) { unit = null; }
    }
    if (unit !== 'C' && unit !== 'F') { unit = lang === 'ko' ? 'C' : 'F'; }
    state.unit = unit;

    /* stored inputs */
    var sAf = readStore(STORE_AF), sMw = readStore(STORE_MW);
    var afObj = sAf ? normalizeAf(sAf) : defaultAf();
    /* a first-time visitor gets the default for their language/unit */
    if (!sAf) { afObj.unit = state.unit; afObj.temp = state.unit === 'F' ? 400 : 200; }
    var mwObj = sMw ? normalizeMw(sMw) : defaultMw();
    writeAf(afObj);
    writeMw(mwObj);
    state.unit = afObj.unit;

    bindEvents();
    state.initialized = true;
    applyLang(state.lang);

    var y = $('year'); if (y) { y.textContent = String(new Date().getFullYear()); }

    var initialTab = tabFromLocation() || 'airfryer';
    activateTab(initialTab, { silent: true, noTrack: true });

    registerServiceWorker();
  }

  /* Debug / verification hook (pure calculation helpers) */
  window.AFM = {
    computeAirfryer: computeAirfryer,
    computeMicrowave: computeMicrowave,
    fmtClock: fmtClock,
    round5: round5,
    cToF: cToF,
    fToC: fToC,
    DIRECTIONS: DIRECTIONS,
    FOOD_MOD: FOOD_MOD,
    BASKET_MOD: BASKET_MOD,
    MW_PRESETS: MW_PRESETS,
    GUIDES: GUIDES,
    state: state,
    addTimer: addTimer,
    startTimer: startTimer,
    pauseTimer: pauseTimer,
    resetTimer: resetTimer,
    removeTimer: removeTimer,
    constants: { MAX_TIMERS: MAX_TIMERS, AFFILIATE_TRACKING_ID: AFFILIATE_TRACKING_ID, PAGE_URL: PAGE_URL }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
