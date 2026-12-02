import type { GearCatalogEntry, GearCategory } from './types';

export const GEAR_CATEGORIES: Array<{ key: GearCategory; label: string }> = [
  { key: 'tops', label: 'Base & Tops' },
  { key: 'bottoms', label: 'Bottoms' },
  { key: 'outerwear', label: 'Outerwear' },
  { key: 'head_hands', label: 'Head & Hands' },
  { key: 'footwear_visibility', label: 'Footwear & Visibility' },
  { key: 'hydration_care', label: 'Hydration & Fuel' },
];

export const GEAR_CATEGORY_LABELS: Record<GearCategory, string> = {
  tops: 'Base & Tops',
  bottoms: 'Bottoms',
  outerwear: 'Outerwear',
  head_hands: 'Head & Hands',
  footwear_visibility: 'Footwear & Visibility',
  hydration_care: 'Hydration & Fuel',
};

export const GEAR_CATALOG: Record<string, GearCatalogEntry> = {
  // =========================================================================
  // BASE & TOPS
  // =========================================================================
  sports_bra: {
    key: 'sports_bra',
    name: 'Sports Bra',
    category: 'tops',
    categoryLabel: 'Base & Tops',
    description:
      'High-support, moisture-wicking running bra engineered to minimize bounce and move sweat off the skin.',
    whenToWear:
      'Every run as your foundational support layer; can be worn solo in extreme heat or under any top.',
    tempRangeImperial: 'All temperatures',
    tempRangeMetric: 'All temperatures',
    proTip:
      'In humid summer runs or races over 60 minutes, apply anti-chafe along the lower band and strap edges.',
  },
  singlet: {
    key: 'singlet',
    name: 'Racing Singlet',
    category: 'tops',
    categoryLabel: 'Base & Tops',
    description:
      'Featherweight, open-cut race tank with large armholes and ultra-breathable mesh for maximum evaporative cooling.',
    whenToWear:
      'Hot runs, humid mornings, speed workouts, and race efforts where shedding metabolic heat is critical.',
    tempRangeImperial: '60°F+ (or 55°F+ racing)',
    tempRangeMetric: '16°C+ (or 13°C+ racing)',
    proTip:
      'Choose split-hem singlets with bonded seams to prevent wet fabric from clinging or chafing during hard efforts.',
  },
  tank_top: {
    key: 'tank_top',
    name: 'Running Tank',
    category: 'tops',
    categoryLabel: 'Base & Tops',
    description:
      'Lightweight sleeveless technical top offering slightly more shoulder coverage than a racing singlet with strong ventilation.',
    whenToWear:
      'Warm easy runs, summer long runs, and humid days when you want airflow without full sleeves.',
    tempRangeImperial: '65°F+',
    tempRangeMetric: '18°C+',
    proTip:
      'Lighter colors reflect direct solar radiation and measurably reduce skin heating on exposed routes.',
  },
  short_sleeve: {
    key: 'short_sleeve',
    name: 'Short-Sleeve Tech Tee',
    category: 'tops',
    categoryLabel: 'Base & Tops',
    description:
      'Breathable synthetic or merino-blend running shirt that wicks moisture quickly and shields shoulders from light sun or breeze.',
    whenToWear:
      'Mild to warm conditions across easy runs, long runs, and transitional spring/fall weather.',
    tempRangeImperial: '48°F – 75°F',
    tempRangeMetric: '9°C – 24°C',
    proTip:
      'Avoid 100% cotton tees—they saturate with sweat, become heavy, and cause rapid chilling as soon as wind picks up.',
  },
  long_sleeve: {
    key: 'long_sleeve',
    name: 'Long-Sleeve Tech Shirt',
    category: 'tops',
    categoryLabel: 'Base & Tops',
    description:
      'Lightweight moisture-wicking long-sleeve shirt that insulates arms while dumping excess core heat.',
    whenToWear:
      'Crisp morning runs, cool breezy days, or as a breathable base layer beneath a running vest or shell.',
    tempRangeImperial: '32°F – 54°F',
    tempRangeMetric: '0°C – 12°C',
    proTip:
      'Half-zip long sleeves let you vent heat mid-run during hills or tempo segments without stripping a layer.',
  },
  thermal_base: {
    key: 'thermal_base',
    name: 'Thermal Base Layer',
    category: 'tops',
    categoryLabel: 'Base & Tops',
    description:
      'Midweight brushed synthetic or merino wool base layer that traps warm air against your torso while pulling moisture away.',
    whenToWear:
      'Freezing conditions and deep winter mileage, worn solo for hard efforts or paired under a vest or jacket.',
    tempRangeImperial: 'Below 35°F',
    tempRangeMetric: 'Below 2°C',
    proTip:
      'Merino wool stays warm even when damp with sweat and resists wind chill better than smooth polyester on long winter runs.',
  },

  // =========================================================================
  // BOTTOMS
  // =========================================================================
  split_shorts: {
    key: 'split_shorts',
    name: 'Split Shorts',
    category: 'bottoms',
    categoryLabel: 'Bottoms',
    description:
      'Minimalist 1"–3" inseam running shorts with side splits for zero stride restriction and maximum leg cooling.',
    whenToWear:
      'Races, track intervals, tempo workouts, and hot humid runs where lightness and airflow matter most.',
    tempRangeImperial: '55°F+ (or 50°F+ racing)',
    tempRangeMetric: '13°C+ (or 10°C+ racing)',
    proTip:
      'Check the built-in liner fit on a training run before race day to avoid unexpected chafing at pace.',
  },
  shorts: {
    key: 'shorts',
    name: 'Running Shorts',
    category: 'bottoms',
    categoryLabel: 'Bottoms',
    description:
      'Versatile 4"–7" breathable running shorts with quick-dry liner or brief support and convenient gel pockets.',
    whenToWear:
      'Mild through hot daily training, easy runs, and long runs when full leg mobility and cooling are ideal.',
    tempRangeImperial: '48°F+',
    tempRangeMetric: '9°C+',
    proTip:
      'Your legs generate huge amounts of heat while running—most runners stay comfortable in shorts much cooler than expected.',
  },
  half_tights: {
    key: 'half_tights',
    name: 'Half Tights',
    category: 'bottoms',
    categoryLabel: 'Bottoms',
    description:
      'Fitted thigh-length compression shorts that keep hamstrings and quads warm while eliminating inner-thigh chafing.',
    whenToWear:
      'Cool transitional mornings, windy workouts, wet runs, and marathon efforts where pocket stability shines.',
    tempRangeImperial: '38°F – 58°F',
    tempRangeMetric: '3°C – 14°C',
    proTip:
      'Side drop-in pockets hold gels and a phone bounce-free far better than loose short pockets.',
  },
  tights: {
    key: 'tights',
    name: 'Running Tights',
    category: 'bottoms',
    categoryLabel: 'Bottoms',
    description:
      'Full-length, stretchy moisture-wicking tights that shield muscles and knees from cold air without restricting cadence.',
    whenToWear:
      'Cold mornings, windy winter training, and brisk easy or recovery runs below 45°F (7°C).',
    tempRangeImperial: '25°F – 46°F',
    tempRangeMetric: '-4°C – 8°C',
    proTip:
      'Look for ankle zips and reflective calf strips for easier changing over socks and better visibility in low light.',
  },
  thermal_tights: {
    key: 'thermal_tights',
    name: 'Thermal Tights',
    category: 'bottoms',
    categoryLabel: 'Bottoms',
    description:
      'Fleece-lined or wind-blocking winter tights designed to protect legs against sub-freezing air and biting gusts.',
    whenToWear:
      'Sub-freezing temperatures, snowstorms, and severe wind chill where standard tights leave thighs numb.',
    tempRangeImperial: 'Below 30°F',
    tempRangeMetric: 'Below -1°C',
    proTip:
      'Models with windproof front panels and breathable brushed backs prevent overheating while blocking headwind chill.',
  },

  // =========================================================================
  // OUTERWEAR
  // =========================================================================
  vest: {
    key: 'vest',
    name: 'Running Vest',
    category: 'outerwear',
    categoryLabel: 'Outerwear',
    description:
      'Lightweight wind-resistant or lightly insulated core vest that warms your chest and organs while keeping arms completely ventilated.',
    whenToWear:
      'Crisp, chilly, or breezy runs where a full jacket would trap too much sweat under the arms.',
    tempRangeImperial: '30°F – 50°F',
    tempRangeMetric: '-1°C – 10°C',
    proTip:
      'A running vest is a pro-runner secret weapon: keeping your core warm increases blood flow to your fingers without overheating.',
  },
  windbreaker: {
    key: 'windbreaker',
    name: 'Windbreaker Shell',
    category: 'outerwear',
    categoryLabel: 'Outerwear',
    description:
      'Ultra-packable, windproof running shell with back vents that cuts convective heat loss from strong gusts.',
    whenToWear:
      'Windy cool runs (15+ mph / 24+ km/h), exposed waterfront or ridge routes, and runs with sharp temperature drops.',
    tempRangeImperial: '35°F – 58°F (windy)',
    tempRangeMetric: '2°C – 14°C (windy)',
    proTip:
      'Pick a shell that packs into its own chest pocket or waist strap so you can shed it easily once you turn downwind.',
  },
  light_jacket: {
    key: 'light_jacket',
    name: 'Light Running Jacket',
    category: 'outerwear',
    categoryLabel: 'Outerwear',
    description:
      'Breathable softshell or lightly lined running jacket balancing moderate warmth, wind defense, and sweat evaporation.',
    whenToWear:
      'Cold winter days layered over a long-sleeve or thermal base when wind protection plus gentle insulation is needed.',
    tempRangeImperial: '20°F – 40°F',
    tempRangeMetric: '-7°C – 4°C',
    proTip:
      'You should feel slightly cool for the first 5–10 minutes; if you feel cozy standing at the front door, you will overheat by mile 2.',
  },
  insulated_jacket: {
    key: 'insulated_jacket',
    name: 'Insulated Winter Jacket',
    category: 'outerwear',
    categoryLabel: 'Outerwear',
    description:
      'Cold-weather running jacket with strategic synthetic insulation across the chest and shoulders plus breathable stretch panels.',
    whenToWear:
      'Frigid sub-freezing temperatures, bitter wind chills, and long winter runs where heat retention is essential.',
    tempRangeImperial: 'Below 22°F',
    tempRangeMetric: 'Below -6°C',
    proTip:
      'Avoid bulky casual puffers—dedicated running winter jackets vent excess moisture through the underarms and spine.',
  },
  rain_shell: {
    key: 'rain_shell',
    name: 'Waterproof Rain Shell',
    category: 'outerwear',
    categoryLabel: 'Outerwear',
    description:
      'Seam-sealed, water-repellent running jacket with storm vents that keeps cold rain from saturating your base layers.',
    whenToWear:
      'Steady rain, cold drizzle, sleet, or when showers are forecast to arrive mid-run in cool to cold temperatures.',
    tempRangeImperial: 'Below 68°F in rain',
    tempRangeMetric: 'Below 20°C in rain',
    proTip:
      'In warm rain above 68°F (20°C), skip the rain shell—trapped sweat makes you wetter and hotter than the rain itself.',
  },

  // =========================================================================
  // HEAD & HANDS
  // =========================================================================
  cap: {
    key: 'cap',
    name: 'Running Cap',
    category: 'head_hands',
    categoryLabel: 'Head & Hands',
    description:
      'Lightweight mesh running cap with a sweatband that shades your face and eyes while letting heat escape out the crown.',
    whenToWear:
      'Sunny runs, high UV index, and warm humid weather to keep sweat and direct sunlight out of your eyes.',
    tempRangeImperial: '42°F+ (sunny)',
    tempRangeMetric: '6°C+ (sunny)',
    proTip:
      'In hot races or long runs, dunk your cap in cold water or tuck ice cubes inside at aid stations for instant cooling.',
  },
  brim_cap: {
    key: 'brim_cap',
    name: 'Water-Resistant Brim Cap',
    category: 'head_hands',
    categoryLabel: 'Head & Hands',
    description:
      'Structured running hat with a protective brim and water-shedding crown that diverts raindrops away from your eyes.',
    whenToWear:
      'Any rainy, drizzly, or sleeting run—even in mild or warm temperatures when you skip a rain jacket.',
    tempRangeImperial: 'All temps in rain',
    tempRangeMetric: 'All temps in rain',
    proTip:
      'A brimmed cap is the single highest-value piece of rain gear because clear vision prevents slips and eye fatigue.',
  },
  headband: {
    key: 'headband',
    name: 'Thermal Ear Headband',
    category: 'head_hands',
    categoryLabel: 'Head & Hands',
    description:
      'Fleece or merino ear warmer that shields sensitive ears from chilly wind while leaving the top of your head open to vent heat.',
    whenToWear:
      'Chilly, breezy runs where a full beanie makes your head sweat but bare ears ache.',
    tempRangeImperial: '32°F – 46°F',
    tempRangeMetric: '0°C – 8°C',
    proTip:
      'Pairs effortlessly with ponytails and slips cleanly around your wrist if the sun comes out mid-run.',
  },
  beanie: {
    key: 'beanie',
    name: 'Running Beanie',
    category: 'head_hands',
    categoryLabel: 'Head & Hands',
    description:
      'Thin, moisture-wicking thermal knit cap that retains cranial heat and shields ears without causing heavy sweat buildup.',
    whenToWear:
      'Cold and freezing winter runs when you need full head and ear insulation.',
    tempRangeImperial: 'Below 34°F',
    tempRangeMetric: 'Below 1°C',
    proTip:
      'Choose a sleek athletic beanie rather than a thick chunky knit so it fits comfortably under a headlamp strap.',
  },
  balaclava: {
    key: 'balaclava',
    name: 'Thermal Balaclava',
    category: 'head_hands',
    categoryLabel: 'Head & Hands',
    description:
      'Full head, ear, neck, and lower-face hood with a breathable mouth panel to pre-warm frigid inhaled air.',
    whenToWear:
      'Extreme winter cold, sub-zero wind chills, and exposed freezing gusts where skin frostbite is a real risk.',
    tempRangeImperial: 'Below 16°F',
    tempRangeMetric: 'Below -9°C',
    proTip:
      'Hinged designs let you pull the face panel down below your chin during climbs and pull it back up into headwinds.',
  },
  neck_gaiter: {
    key: 'neck_gaiter',
    name: 'Neck Gaiter / Buff',
    category: 'head_hands',
    categoryLabel: 'Head & Hands',
    description:
      'Tubular stretch neck warmer that seals collar drafts and pulls up over your nose and cheeks in cold gusts.',
    whenToWear:
      'Freezing mornings, biting crosswinds, and dry winter air that irritates airways.',
    tempRangeImperial: 'Below 32°F',
    tempRangeMetric: 'Below 0°C',
    proTip:
      'Merino wool gaiters freeze far slower from breath condensation than thin synthetic tubes.',
  },
  arm_sleeves: {
    key: 'arm_sleeves',
    name: 'Arm Sleeves',
    category: 'head_hands',
    categoryLabel: 'Head & Hands',
    description:
      'Pull-on compression sleeves that convert a singlet or short-sleeve shirt into instant adjustable coverage you can roll down mid-stride.',
    whenToWear:
      'Cool transitional starts (46°F–60°F / 8°C–15°C), runs with big warm-up temperature swings, or high-UV dry sun.',
    tempRangeImperial: '46°F – 60°F (or high UV)',
    tempRangeMetric: '8°C – 15°C (or high UV)',
    proTip:
      'Roll them down to your wrists once you warm up at mile 2–3, or tuck them into your waistband—never wear over long sleeves.',
  },
  light_gloves: {
    key: 'light_gloves',
    name: 'Light Running Gloves',
    category: 'head_hands',
    categoryLabel: 'Head & Hands',
    description:
      'Thin, breathable stretch liner gloves that take the bite off cool morning air without making palms clammy.',
    whenToWear:
      'Crisp cool runs below 50°F (10°C), or below 57°F (14°C) if you experience cold hands or Raynaud’s sensitivity.',
    tempRangeImperial: '39°F – 50°F (up to 57°F cold hands)',
    tempRangeMetric: '4°C – 10°C (up to 14°C cold hands)',
    proTip:
      'Tuck them into your shorts waistband once your circulation opens up after 15–20 minutes.',
  },
  medium_gloves: {
    key: 'medium_gloves',
    name: 'Insulated Gloves',
    category: 'head_hands',
    categoryLabel: 'Head & Hands',
    description:
      'Brushed thermal or wind-resistant running gloves offering reliable warmth and dexterity for watch buttons and gels.',
    whenToWear:
      'Cold runs below 39°F (4°C), or below 46°F (8°C) for cold-hands runners.',
    tempRangeImperial: '27°F – 39°F (up to 46°F cold hands)',
    tempRangeMetric: '-3°C – 4°C (up to 8°C cold hands)',
    proTip:
      'Convertible gloves with a stowable windproof mitten hood adapt seamlessly when turning into a stiff headwind.',
  },
  mittens: {
    key: 'mittens',
    name: 'Thermal Running Mittens',
    category: 'head_hands',
    categoryLabel: 'Head & Hands',
    description:
      'Insulated, wind-blocking running mittens that keep fingers grouped together to share radiant warmth.',
    whenToWear:
      'Sub-freezing runs below 27°F (-3°C), or at/below 32°F (0°C) for cold-hands runners.',
    tempRangeImperial: '14°F – 27°F (up to 32°F cold hands)',
    tempRangeMetric: '-10°C – -3°C (up to 0°C cold hands)',
    proTip:
      'Mittens are dramatically warmer than five-finger gloves of the same thickness because fingers warm each other.',
  },
  mittens_liner: {
    key: 'mittens_liner',
    name: 'Mittens + Liner Gloves',
    category: 'head_hands',
    categoryLabel: 'Head & Hands',
    description:
      'Two-layer cold-weather hand system pairing thin moisture-wicking liner gloves inside windproof thermal mittens.',
    whenToWear:
      'Severe winter cold below 14°F (-10°C), or below 19°F (-7°C) for runners prone to cold hands.',
    tempRangeImperial: 'Below 14°F (below 19°F cold hands)',
    tempRangeMetric: 'Below -10°C (below -7°C cold hands)',
    proTip:
      'Slip a chemical hand warmer packet between the liner and mitten shell for long sub-zero runs.',
  },
  sunglasses: {
    key: 'sunglasses',
    name: 'Running Sunglasses',
    category: 'head_hands',
    categoryLabel: 'Head & Hands',
    description:
      'No-bounce UV400 sports eyewear that prevents eye strain, squinting headaches, and wind-dried eyes.',
    whenToWear:
      'Daylight runs with moderate to high UV, bright low-angle sun, or glare off fresh snow.',
    tempRangeImperial: 'Daylight (UV 3+ or snow glare)',
    tempRangeMetric: 'Daylight (UV 3+ or snow glare)',
    proTip:
      'Relaxing your facial muscles instead of squinting saves surprising mental energy over a long run.',
  },

  // =========================================================================
  // FOOTWEAR & VISIBILITY
  // =========================================================================
  light_socks: {
    key: 'light_socks',
    name: 'Lightweight Running Socks',
    category: 'footwear_visibility',
    categoryLabel: 'Footwear & Visibility',
    description:
      'Thin, moisture-wicking technical running socks engineered to vent heat and prevent friction blisters.',
    whenToWear:
      'Mild, warm, and hot conditions across every run type.',
    tempRangeImperial: '40°F+',
    tempRangeMetric: '4°C+',
    proTip:
      'Never run in cotton socks—synthetic or thin merino blends dry fast and dramatically cut blister risk.',
  },
  heavy_socks: {
    key: 'heavy_socks',
    name: 'Thermal Merino Socks',
    category: 'footwear_visibility',
    categoryLabel: 'Footwear & Visibility',
    description:
      'Cushioned wool-blend crew socks that insulate toes and ankles against cold pavement, slush, and freezing wind.',
    whenToWear:
      'Cold, snowy, or wet freezing conditions below 40°F (4°C).',
    tempRangeImperial: '18°F – 40°F',
    tempRangeMetric: '-8°C – 4°C',
    proTip:
      'Crew-height socks eliminate the cold bare-skin gap between your running tights and shoe collar.',
  },
  double_socks: {
    key: 'double_socks',
    name: 'Double-Layer / Extreme Cold Socks',
    category: 'footwear_visibility',
    categoryLabel: 'Footwear & Visibility',
    description:
      'Heavy-duty winter merino socks or a thin synthetic liner under wool socks to stop toe numbness in arctic air.',
    whenToWear:
      'Frigid sub-18°F (-8°C) runs or deep snow where standard mesh trainers bleed heat rapidly.',
    tempRangeImperial: 'Below 18°F',
    tempRangeMetric: 'Below -8°C',
    proTip:
      'Loosen your forefoot laces slightly so thicker socks do not constrict circulation—tight shoes make toes colder.',
  },
  headlamp: {
    key: 'headlamp',
    name: 'Headlamp / Chest Light',
    category: 'footwear_visibility',
    categoryLabel: 'Footwear & Visibility',
    description:
      'Rechargeable 200–500 lumen running light that illuminates uneven pavement, ice patches, and alerts drivers from afar.',
    whenToWear:
      'Before sunrise, after sunset, during civil twilight, or in dense fog.',
    tempRangeImperial: 'Low light / darkness',
    tempRangeMetric: 'Low light / darkness',
    proTip:
      'Tilt the beam 10–15 feet ahead rather than straight down, and carry a red rear blinker if sharing unlit roads.',
  },
  reflective_vest: {
    key: 'reflective_vest',
    name: 'Reflective Vest / LED Harness',
    category: 'footwear_visibility',
    categoryLabel: 'Footwear & Visibility',
    description:
      '360-degree high-visibility reflective harness or illuminated tracer vest making you visible to traffic from 500+ feet.',
    whenToWear:
      'All dawn, dusk, nighttime, or low-visibility rain and fog runs near roads.',
    tempRangeImperial: 'Low light / poor visibility',
    tempRangeMetric: 'Low light / poor visibility',
    proTip:
      'Reflective accents on moving joints (ankles and wrists) register fastest as human motion to approaching drivers.',
  },
  trail_shoes: {
    key: 'trail_shoes',
    name: 'Trail / Lugged Shoes',
    category: 'footwear_visibility',
    categoryLabel: 'Footwear & Visibility',
    description:
      'Grippy, deeper-lugged running shoes (ideally with weather-resistant uppers) built to bite into fresh snow, slush, and slick mud.',
    whenToWear:
      'Fresh snow accumulation, slushy paths, wet leaves, or unpaved winter routes.',
    tempRangeImperial: 'Snow / slush surfaces',
    tempRangeMetric: 'Snow / slush surfaces',
    proTip:
      'Shorten your stride and raise cadence slightly on snow to keep your foot landing squarely under your center of mass.',
  },
  traction_spikes: {
    key: 'traction_spikes',
    name: 'Traction Spikes / Micro-Cleats',
    category: 'footwear_visibility',
    categoryLabel: 'Footwear & Visibility',
    description:
      'Slip-on stainless steel coils or carbide studs that anchor your outsole on black ice, freezing rain, and packed snow.',
    whenToWear:
      'Freezing rain, refrozen meltwater, black ice risk, or hard-packed icy trails.',
    tempRangeImperial: 'Ice / freezing precip (≤34°F)',
    tempRangeMetric: 'Ice / freezing precip (≤1°C)',
    proTip:
      'Check intersections, bridges, and shaded north-facing stretches where black ice lingers long after sunny roads clear.',
  },

  // =========================================================================
  // HYDRATION & FUEL
  // =========================================================================
  hydration: {
    key: 'hydration',
    name: 'Handheld / Hydration Vest',
    category: 'hydration_care',
    categoryLabel: 'Hydration & Fuel',
    description:
      'Soft flask, handheld bottle, or hydration vest to maintain blood plasma volume and steady pacing across longer or warmer efforts.',
    whenToWear:
      'Runs 45+ minutes, warm or humid conditions (WBGT ≥ 62°F / 17°C), long runs, and races.',
    tempRangeImperial: '45m+ runs or warm weather',
    tempRangeMetric: '45m+ runs or warm weather',
    proTip:
      'Sip early and often (every 10–15 minutes) rather than waiting for thirst—by the time thirst hits, cardiac drift has begun.',
  },
  electrolytes: {
    key: 'electrolytes',
    name: 'Electrolyte Mix / Tabs',
    category: 'hydration_care',
    categoryLabel: 'Hydration & Fuel',
    description:
      'Sodium-rich electrolyte drink mix or salt capsules that replace sweat mineral losses and speed intestinal fluid absorption.',
    whenToWear:
      'Warm/humid heat stress (WBGT ≥ 66°F / 19°C) or runs 60+ minutes in warm conditions.',
    tempRangeImperial: 'WBGT ≥ 66°F or 60m+ warm',
    tempRangeMetric: 'WBGT ≥ 19°C or 60m+ warm',
    proTip:
      'Target 500–1,000 mg sodium per liter on humid days—plain water alone dilutes sodium and can trigger cramping or nausea.',
  },
  cooling_bandana: {
    key: 'cooling_bandana',
    name: 'Ice / Cooling Bandana',
    category: 'hydration_care',
    categoryLabel: 'Hydration & Fuel',
    description:
      'Evaporative neck scarf or ice-stuffed bandana placed over the carotid arteries to lower perceived heat strain.',
    whenToWear:
      'High heat stress (WBGT ≥ 74°F / 23°C), humid summer workouts, and hot-weather long runs or races.',
    tempRangeImperial: 'WBGT ≥ 74°F',
    tempRangeMetric: 'WBGT ≥ 23°C',
    proTip:
      'Pre-soak and chill it in the freezer for 15 minutes before heading out, then re-wet at water fountains mid-run.',
  },
  energy_nutrition: {
    key: 'energy_nutrition',
    name: 'Energy Gels / Chews',
    category: 'hydration_care',
    categoryLabel: 'Hydration & Fuel',
    description:
      'Fast-absorbing carbohydrate fuel (gels, chews, or carb drink) to sustain glycogen stores and late-run pace.',
    whenToWear:
      'Long runs, any run 75+ minutes, or races 60+ minutes—in every season, including freezing winter days.',
    tempRangeImperial: '75m+ runs / long / 60m+ race',
    tempRangeMetric: '75m+ runs / long / 60m+ race',
    proTip:
      'In sub-freezing weather, stash gels in an inner pocket close to your torso so they stay squeezable instead of turning to taffy.',
  },
  sunscreen: {
    key: 'sunscreen',
    name: 'Sport Sunscreen (SPF 30+)',
    category: 'hydration_care',
    categoryLabel: 'Hydration & Fuel',
    description:
      'Sweat-resistant, broad-spectrum SPF 30–50 sunscreen formulated not to sting eyes during heavy perspiration.',
    whenToWear:
      'Daylight runs when UV index reaches 3 or higher—even on partly cloudy or snowy days.',
    tempRangeImperial: 'Daylight UV 3+',
    tempRangeMetric: 'Daylight UV 3+',
    proTip:
      'Apply 15 minutes before stepping outside, and don’t forget the back of your neck, ears, and nose bridge.',
  },
  anti_chafe: {
    key: 'anti_chafe',
    name: 'Anti-Chafe Balm',
    category: 'hydration_care',
    categoryLabel: 'Hydration & Fuel',
    description:
      'Silicone or wax-based friction barrier applied to high-rub zones to prevent painful skin rawness.',
    whenToWear:
      'Runs 60+ minutes, races, rain runs, and high-humidity sessions where salt and wet fabric accelerate chafing.',
    tempRangeImperial: '60m+ runs, rain, or high humidity',
    tempRangeMetric: '60m+ runs, rain, or high humidity',
    proTip:
      'Hit inner thighs, underarms, bra band, collarbones, and toes before wet or long efforts—prevention beats any cure.',
  },
};

export function getGearEntry(key: string): GearCatalogEntry | undefined {
  return GEAR_CATALOG[key];
}
