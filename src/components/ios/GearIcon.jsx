import React from 'react';

/**
 * Category mapping for automatic inference when `category` prop is omitted.
 */
const GEAR_CATEGORY_MAP = {
  // Tops
  sports_bra: 'tops',
  singlet: 'tops',
  tank_top: 'tops',
  short_sleeve: 'tops',
  long_sleeve: 'tops',
  thermal_base: 'tops',
  // Bottoms
  split_shorts: 'bottoms',
  shorts: 'bottoms',
  half_tights: 'bottoms',
  tights: 'bottoms',
  thermal_tights: 'bottoms',
  // Outerwear
  vest: 'outerwear',
  windbreaker: 'outerwear',
  light_jacket: 'outerwear',
  insulated_jacket: 'outerwear',
  rain_shell: 'outerwear',
  // Head & Hands
  cap: 'head_hands',
  brim_cap: 'head_hands',
  headband: 'head_hands',
  beanie: 'head_hands',
  balaclava: 'head_hands',
  neck_gaiter: 'head_hands',
  arm_sleeves: 'head_hands',
  light_gloves: 'head_hands',
  medium_gloves: 'head_hands',
  mittens: 'head_hands',
  mittens_liner: 'head_hands',
  sunglasses: 'head_hands',
  // Footwear & Visibility
  light_socks: 'footwear_visibility',
  heavy_socks: 'footwear_visibility',
  double_socks: 'footwear_visibility',
  headlamp: 'footwear_visibility',
  reflective_vest: 'footwear_visibility',
  trail_shoes: 'footwear_visibility',
  traction_spikes: 'footwear_visibility',
  // Hydration & Care
  hydration: 'hydration_care',
  electrolytes: 'hydration_care',
  cooling_bandana: 'hydration_care',
  energy_nutrition: 'hydration_care',
  sunscreen: 'hydration_care',
  anti_chafe: 'hydration_care',
};

const CATEGORY_FALLBACK_KEY = {
  tops: 'short_sleeve',
  bottoms: 'shorts',
  outerwear: 'light_jacket',
  head_hands: 'cap',
  footwear_visibility: 'trail_shoes',
  hydration_care: 'hydration',
};

/**
 * Calm, light- and dark-aware Apple-native category squircle tinting.
 */
const CATEGORY_BADGE_STYLES = {
  tops:
    'bg-sky-500/[0.11] dark:bg-sky-400/[0.15] text-sky-700 dark:text-sky-300 ring-1 ring-inset ring-sky-500/[0.15] dark:ring-sky-300/[0.16]',
  bottoms:
    'bg-slate-500/[0.11] dark:bg-slate-300/[0.12] text-slate-700 dark:text-slate-200 ring-1 ring-inset ring-slate-500/[0.14] dark:ring-slate-300/[0.14]',
  outerwear:
    'bg-blue-500/[0.11] dark:bg-blue-400/[0.15] text-blue-700 dark:text-blue-300 ring-1 ring-inset ring-blue-500/[0.15] dark:ring-blue-300/[0.16]',
  head_hands:
    'bg-amber-500/[0.12] dark:bg-amber-400/[0.15] text-amber-700 dark:text-amber-300 ring-1 ring-inset ring-amber-500/[0.16] dark:ring-amber-300/[0.15]',
  footwear_visibility:
    'bg-emerald-500/[0.11] dark:bg-emerald-400/[0.15] text-emerald-700 dark:text-emerald-300 ring-1 ring-inset ring-emerald-500/[0.15] dark:ring-emerald-300/[0.15]',
  hydration_care:
    'bg-cyan-500/[0.11] dark:bg-cyan-400/[0.15] text-cyan-700 dark:text-cyan-300 ring-1 ring-inset ring-cyan-500/[0.15] dark:ring-cyan-300/[0.16]',
};

const BADGE_SIZES = {
  sm: { box: 'w-8 h-8 rounded-[10px]', icon: 16 },
  md: { box: 'w-10 h-10 rounded-[13px]', icon: 20 },
  lg: { box: 'w-12 h-12 rounded-[15px]', icon: 24 },
};

/**
 * Hand-crafted 24x24 SF-Symbols-inspired vector artwork for every RunFit gear key.
 */
function renderGearPaths(key) {
  switch (key) {
    /* ============================ TOPS ============================ */
    case 'sports_bra':
      return (
        <>
          {/* Athletic crop silhouette with straps and contoured scoop neck */}
          <path d="M7.5 4.5v3.2c0 1.4-1.5 2.4-2.5 3.3V17.5a1.5 1.5 0 0 0 1.5 1.5h11a1.5 1.5 0 0 0 1.5-1.5V11c-1-.9-2.5-1.9-2.5-3.3V4.5" />
          <path d="M7.5 4.5h2c.2 2.4 1.3 3.8 2.5 3.8s2.3-1.4 2.5-3.8h2" />
          {/* Elastic support underband */}
          <path d="M5 15.8h14" />
        </>
      );

    case 'singlet':
      return (
        <>
          {/* Thin-strap racing singlet with deep scoop neck & deep arm cutouts */}
          <path d="M8.5 3.5h1.6c.2 2.5 1 4.2 1.9 4.2s1.7-1.7 1.9-4.2h1.6v2.8c0 2.6 1 4.4 2.5 5.2V19.5a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-8c1.5-.8 2.5-2.6 2.5-5.2V3.5Z" />
          {/* Subtle technical chest stripe */}
          <path d="M8.5 13.5h7" />
        </>
      );

    case 'tank_top':
      return (
        <>
          {/* Wider-strap athletic tank with moderate crewneck */}
          <path d="M7 3.5h2.7a2.4 2.4 0 0 0 4.6 0H17l1 5.2c.3 1.4.8 2.2 1 2.8v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8c.2-.6.7-1.4 1-2.8L7 3.5Z" />
        </>
      );

    case 'short_sleeve':
      return (
        <>
          {/* Classic technical short-sleeve running tee */}
          <path d="M9.2 4a2.8 2.8 0 0 0 5.6 0L18 5.1l3.5 3.4-2.4 3-1.8-1.3V19.5a1 1 0 0 1-1 1H7.7a1 1 0 0 1-1-1v-9.3L4.9 11.5l-2.4-3L6 5.1 9.2 4Z" />
        </>
      );

    case 'long_sleeve':
      return (
        <>
          {/* Tapered long-sleeve running top */}
          <path d="M9.2 4a2.8 2.8 0 0 0 5.6 0l3.2 1.2 3.5 11.5-2.8 1-2.2-7.2V19.5a1 1 0 0 1-1 1H8.5a1 1 0 0 1-1-1v-9l-2.2 7.2-2.8-1L6 5.2 9.2 4Z" />
        </>
      );

    case 'thermal_base':
      return (
        <>
          {/* Mock-neck quarter-zip thermal base layer */}
          <path d="M9.5 3.5h5v2.2L18 6.8l3.5 10.7-2.6.9-2.4-6.9V19.5a1 1 0 0 1-1 1H8.5a1 1 0 0 1-1-1v-8l-2.4 6.9-2.6-.9L6 6.8l3.5-1.1V3.5Z" />
          {/* Quarter-zip and subtle thermal rib texture */}
          <path d="M12 5.7v4.8" />
          <path d="M9.8 13.8h4.4" />
          <path d="M9.8 16.8h4.4" />
        </>
      );

    /* =========================== BOTTOMS ========================== */
    case 'split_shorts':
      return (
        <>
          {/* High-cut racing split shorts with distinct curved side-split notches */}
          <path d="M5.5 5.5h13v3.5l1.3 5.5c-1.5.5-2.3.1-2.7-1-.6 1.7-1.2 2.9-2.8 3l-2.3-3.8-2.3 3.8c-1.6-.1-2.2-1.3-2.8-3-.4 1.1-1.2 1.5-2.7 1L5.5 9V5.5Z" />
          <path d="M5.5 8.5h13" />
        </>
      );

    case 'shorts':
      return (
        <>
          {/* Standard mid-length running shorts with waistband & drawstring */}
          <path d="M5.5 4.5h13l1.5 13.8a1 1 0 0 1-1 1.1h-4.7a1 1 0 0 1-1-.8L12 13.4l-1.3 5.2a1 1 0 0 1-1 .8H5a1 1 0 0 1-1-1.1L5.5 4.5Z" />
          <path d="M5.2 7.8h13.6" />
          <path d="M12 7.8v2.4" />
        </>
      );

    case 'half_tights':
      return (
        <>
          {/* Fitted knee-length compression half-tights */}
          <path d="M6.5 4h11l.9 15.3a.8.8 0 0 1-.8.9H14a.8.8 0 0 1-.8-.7L12 12.2l-1.2 7.3a.8.8 0 0 1-.8.7H6.4a.8.8 0 0 1-.8-.9L6.5 4Z" />
          <path d="M6.3 7.2h11.4" />
          {/* Side thigh stash pocket detail */}
          <path d="M16.2 10.5l.3 3.2" />
        </>
      );

    case 'tights':
      return (
        <>
          {/* Sleek full-length running tights */}
          <path d="M7 3.5h10l.8 17.2a.8.8 0 0 1-.8.8h-2.5a.8.8 0 0 1-.8-.7L12 10.5l-1.7 10.3a.8.8 0 0 1-.8.7H7a.8.8 0 0 1-.8-.8L7 3.5Z" />
          <path d="M6.9 6.5h10.2" />
        </>
      );

    case 'thermal_tights':
      return (
        <>
          {/* Full-length fleece/thermal tights with articulated knee panels */}
          <path d="M6.8 3.5h10.4l.8 17.2a.8.8 0 0 1-.8.8h-2.6a.8.8 0 0 1-.8-.7L12 10.6l-1.8 10.2a.8.8 0 0 1-.8.7H6.8a.8.8 0 0 1-.8-.8l.8-17.2Z" />
          <path d="M6.6 6.8h10.8" />
          {/* Articulated thermal knee bands */}
          <path d="M6.5 13.5h3.5" />
          <path d="M14 13.5h3.5" />
          <path d="M6.4 16h3.2" />
          <path d="M14.4 16h3.2" />
        </>
      );

    /* ========================== OUTERWEAR ========================= */
    case 'vest':
      return (
        <>
          {/* Sleeveless technical running gilet/vest */}
          <path d="M9.5 3.5h5v1.6l3 1.2c-.8 1.4-1 3.3-.4 4.7l.4.8V19.5a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-7.7l.4-.8c.6-1.4.4-3.3-.4-4.7l3-1.2V3.5Z" />
          <path d="M12 5.1v15.4" />
          <path d="M8.5 14.5l1.3 2" />
          <path d="M15.5 14.5l-1.3 2" />
        </>
      );

    case 'windbreaker':
      return (
        <>
          {/* Ultralight zip wind shell with crisp wind-stream motion motif */}
          <path d="M9.5 3.5h5l3.5 1.8 3.2 10.5-2.6.9-2.1-6.5V19.5a1 1 0 0 1-1 1H8.5a1 1 0 0 1-1-1v-9.3l-2.1 6.5-2.6-.9L6 5.3l3.5-1.8Z" />
          <path d="M12 3.5v17" />
          {/* Wind deflection curve across chest */}
          <path d="M9 11.2c1.2-.8 2.4-.8 3.6 0s2.4.8 3.4 0" />
        </>
      );

    case 'light_jacket':
      return (
        <>
          {/* Structured midweight running jacket with stand collar & chest pocket */}
          <path d="M9 3.5h6v2l3.2 1.3 3.3 10.4-2.7.9-2.3-6.6V19.5a1 1 0 0 1-1 1H8.5a1 1 0 0 1-1-1v-8l-2.3 6.6-2.7-.9L5.8 6.8 9 5.5v-2Z" />
          <path d="M12 5.5v15" />
          <path d="M14 10.5h1.5" />
          <path d="M9 15.2l1.2 1.8" />
          <path d="M15 15.2l-1.2 1.8" />
        </>
      );

    case 'insulated_jacket':
      return (
        <>
          {/* Quilted puffer jacket with horizontal baffle ribs */}
          <path d="M9 3.5h6v1.8l3.2 1.2 3.3 10.5-2.8 1-2.2-6.5V19.5a1 1 0 0 1-1 1H8.5a1 1 0 0 1-1-1v-8l-2.2 6.5-2.8-1L5.8 6.5 9 5.3V3.5Z" />
          <path d="M12 5.3v15.2" />
          {/* Puffer baffle ribs */}
          <path d="M7.5 10h9" />
          <path d="M7.5 13.5h9" />
          <path d="M7.5 17h9" />
        </>
      );

    case 'rain_shell':
      return (
        <>
          {/* Hooded waterproof rain shell with droplet detail */}
          <path d="M9 6.5c0-2.1 1.3-3.5 3-3.5s3 1.4 3 3.5" />
          <path d="M8.5 6.5h7l2.8 1.5 3 9.2-2.5.8-2.3-6V19.5a1 1 0 0 1-1 1H8.5a1 1 0 0 1-1-1V12l-2.3 6-2.5-.8 3-9.2 2.8-1.5Z" />
          <path d="M12 6.5v14" />
          {/* Raindrop accent */}
          <path d="M15.2 12.2c0 0 1.2 1.5 1.2 2.2a1.2 1.2 0 0 1-2.4 0c0-.7 1.2-2.2 1.2-2.2Z" />
        </>
      );

    /* ======================== HEAD & HANDS ======================== */
    case 'cap':
      return (
        <>
          {/* Side-profile athletic running cap with curved visor */}
          <path d="M3.5 15.5c0-4.8 3.6-8.5 8-8.5s7.8 3.2 8 8.5" />
          <path d="M3.5 15.5h18c.6 0 1 .4 1 1 0 1-1.3 1.5-3.5 1.5H4.5a1 1 0 0 1-1-1v-1.5Z" />
          <path d="M11.5 7v-1.3" />
          <path d="M12.2 7.2c1.6 2 2.3 5 2.3 8.3" />
        </>
      );

    case 'brim_cap':
      return (
        <>
          {/* Wide-brim trail/sun hat */}
          <path d="M6.5 14c0-3.8 2.4-6.5 5.5-6.5s5.5 2.7 5.5 6.5" />
          {/* Full wraparound wide brim */}
          <path d="M2.5 15.2c2.5 1.5 5.8 2.3 9.5 2.3s7-.8 9.5-2.3c-.9-1-2.3-1.4-4-1.2H6.5c-1.7-.2-3.1.2-4 1.2Z" />
          <path d="M6.7 12.2h10.6" />
        </>
      );

    case 'headband':
      return (
        <>
          {/* Contoured ear-warming athletic headband */}
          <path d="M3 10.5c2.2-1.8 5.4-2.5 9-2.5s6.8.7 9 2.5v3.5c-2.2 1.6-5.4 2.2-9 2.2s-6.8-.6-9-2.2v-3.5Z" />
          <path d="M12 8v8.2" />
          <path d="M6.5 9.3c.4 1.8.4 3.8 0 5.5" />
          <path d="M17.5 9.3c-.4 1.8-.4 3.8 0 5.5" />
        </>
      );

    case 'beanie':
      return (
        <>
          {/* Knit beanie with top crown and folded ribbed cuff */}
          <path d="M5 14.5v-1.8a7 7 0 0 1 14 0v1.8" />
          <rect x="4" y="14.5" width="16" height="4.8" rx="1.6" />
          <circle cx="12" cy="4.4" r="1.1" />
          {/* Rib knit lines */}
          <path d="M8.5 14.5v4.8" />
          <path d="M12 14.5v4.8" />
          <path d="M15.5 14.5v4.8" />
        </>
      );

    case 'balaclava':
      return (
        <>
          {/* Full-coverage cold-weather balaclava with eye opening */}
          <path d="M6 10.5a6 6 0 0 1 12 0c0 2.7-.8 4.4-1 6.3l1.2 3.2c-2 1-4.1 1.5-6.2 1.5s-4.2-.5-6.2-1.5L7 16.8c-.2-1.9-1-3.6-1-6.3Z" />
          {/* Oval face/eye cutout */}
          <rect x="8.3" y="8" width="7.4" height="3.8" rx="1.9" />
          {/* Breathable mouth panel seam */}
          <path d="M9.5 14.8h5" />
        </>
      );

    case 'neck_gaiter':
      return (
        <>
          {/* Tubular neck warmer / buff */}
          <ellipse cx="12" cy="6.2" rx="6" ry="2.2" />
          <path d="M6 6.2c-.3 3.8-.8 7.8-1 11.3 1.7 1.6 4.2 2.5 7 2.5s5.3-.9 7-2.5c-.2-3.5-.7-7.5-1-11.3" />
          {/* Soft fabric fold line */}
          <path d="M5.7 12.6c1.9 1.1 4.1 1.6 6.3 1.6s4.4-.5 6.3-1.6" />
        </>
      );

    case 'arm_sleeves':
      return (
        <>
          {/* Pair of tapered compression arm sleeves */}
          <path d="M4.5 5.2L9 4l2 15-3 .8L4.5 5.2Z" />
          <path d="M5.2 7.8l4.1-1" />
          <path d="M15 4l4.5 1.2L16 19.8l-3-.8L15 4Z" />
          <path d="M14.7 6.8l4.1 1" />
        </>
      );

    case 'light_gloves':
      return (
        <>
          {/* Slim five-finger running liner glove */}
          <path d="M8.5 11.5V5.6a1.1 1.1 0 0 1 2.2 0v4.2" />
          <path d="M10.7 9.8V4.4a1.1 1.1 0 0 1 2.2 0v5.4" />
          <path d="M12.9 9.8V5.2a1.1 1.1 0 0 1 2.2 0v5.1" />
          <path d="M15.1 10.3V7a1.1 1.1 0 0 1 2.2 0v7.5a5 5 0 0 1-5 5h-1.8a4.5 4.5 0 0 1-4.1-2.7l-1.9-4.1a1.2 1.2 0 0 1 2.1-1.1l1.9 2.3" />
          <path d="M8.2 19.5h8.2" />
        </>
      );

    case 'medium_gloves':
      return (
        <>
          {/* Thermal insulated glove with wider gauntlet cuff & wrist cinch */}
          <path d="M8.5 11V5.6a1.2 1.2 0 0 1 2.4 0v4" />
          <path d="M10.9 9.6V4.5a1.2 1.2 0 0 1 2.4 0v5.1" />
          <path d="M13.3 9.6V5.5a1.2 1.2 0 0 1 2.4 0v4.8" />
          <path d="M15.7 10.3V7.2a1.15 1.15 0 0 1 2.3 0v7.2c0 1.9-.9 3.6-2 4.6v1.8H8.2V19a4.6 4.6 0 0 1-2.5-2.5l-1.7-3.4a1.25 1.25 0 0 1 2.2-1.1l2.3 2.5" />
          {/* Thermal back seam & wrist strap */}
          <path d="M8.2 17.6h7.8" />
          <path d="M10.5 14h4.2" />
        </>
      );

    case 'mittens':
      return (
        <>
          {/* Classic rounded running mitten with side thumb & ribbed cuff */}
          <path d="M8 17.5V9.5a5 5 0 0 1 10 0v5.2c0 1.4-.5 2.4-1.2 3.1V20.5H8.5v-3H8Z" />
          <path d="M8 15.2l-2.3-2.5a1.6 1.6 0 0 1 2.3-2.2" />
          <path d="M8.5 17.8h8.3" />
        </>
      );

    case 'mittens_liner':
      return (
        <>
          {/* Layered mitten over thermal liner */}
          <path d="M8.2 16.5V9a4.8 4.8 0 0 1 9.6 0v5.2c0 1.2-.4 2-1 2.6H8.2Z" />
          <path d="M8.2 14.5l-2.2-2.2a1.5 1.5 0 0 1 2.2-2.1" />
          {/* Inner liner cuff peeking below mitten cuff */}
          <path d="M9.5 16.8v3.7h6v-3.7" />
          {/* Subtle inner layer contour */}
          <path d="M11 8.8a2 2 0 0 1 4 0v3.5" />
        </>
      );

    case 'sunglasses':
      return (
        <>
          {/* Aerodynamic wraparound sport sunglasses */}
          <path d="M2.5 9.2h19" />
          <path d="M3 9.2l.8 4.4a2.8 2.8 0 0 0 2.8 2.3h2.1a2.6 2.6 0 0 0 2.4-1.7l.9-2.2.9 2.2a2.6 2.6 0 0 0 2.4 1.7h2.1a2.8 2.8 0 0 0 2.8-2.3l.8-4.4" />
          {/* Crisp lens sheen lines */}
          <path d="M6.2 13.5l1.8-2" />
          <path d="M15.4 13.5l1.8-2" />
        </>
      );

    /* ==================== FOOTWEAR & VISIBILITY =================== */
    case 'light_socks':
      return (
        <>
          {/* Low-cut ankle running sock with heel tab */}
          <path d="M9 7.5h7v6.2a4 4 0 0 1-1.5 3.1l-3.6 2.7a2.8 2.8 0 0 1-4.3-1.4 2.8 2.8 0 0 1 1-3.1l1.4-1.1V7.5Z" />
          <path d="M9 10h7" />
        </>
      );

    case 'heavy_socks':
      return (
        <>
          {/* Cushioned crew running sock with ribbed cuff & reinforced heel/toe */}
          <path d="M9.5 3.5h6.5v10a4.2 4.2 0 0 1-1.6 3.3l-3.7 2.8a3 3 0 0 1-4.5-1.4 3 3 0 0 1 1.1-3.3l2.2-1.7V3.5Z" />
          <path d="M9.5 6.8h6.5" />
          <path d="M13 13.2a2.6 2.6 0 0 0 3 2.3" />
          <path d="M7.8 15.2a2.8 2.8 0 0 1 2.2 4.3" />
        </>
      );

    case 'double_socks':
      return (
        <>
          {/* Layered double-sock silhouette */}
          <path d="M10.5 3.5h6v9.5a4 4 0 0 1-1.5 3.1l-3.4 2.6a2.8 2.8 0 0 1-4.2-1.3 2.8 2.8 0 0 1 1-3.1l2.1-1.6V3.5Z" />
          <path d="M10.5 6.5h6" />
          {/* Secondary outer sock outline */}
          <path d="M16.5 5.5h2v8.8a4.2 4.2 0 0 1-1.6 3.3l-3.3 2.5c-.9.7-2 .9-3 .6" />
        </>
      );

    case 'headlamp':
      return (
        <>
          {/* Elastic head strap + front lamp module + radiating light beam */}
          <path d="M3.2 13.5c0-3.2 2.4-5.5 6.3-5.5" />
          <path d="M3.2 13.5c0 2.1 2.2 3.3 6.3 3.3" />
          <rect x="9.5" y="7.5" width="4.8" height="9.5" rx="1.6" />
          {/* Beam rays */}
          <path d="M17 9.5l3.5-1.5" />
          <path d="M17.2 12.3h4.1" />
          <path d="M17 15l3.5 1.5" />
        </>
      );

    case 'reflective_vest':
      return (
        <>
          {/* High-vis running vest with bold reflective cross & waist strips */}
          <path d="M8.5 3.5h1.8a2 2 0 0 0 3.4 0h1.8l1.2 4.8 1.3 1.7V19.5a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V10l1.3-1.7 1.2-4.8Z" />
          {/* Reflective stripes */}
          <path d="M6.2 16.5h11.6" />
          <path d="M8.5 9.2l7 5" />
          <path d="M15.5 9.2l-7 5" />
        </>
      );

    case 'trail_shoes':
      return (
        <>
          {/* Side-profile trail running shoe with aggressive lugged outsole */}
          <path d="M4 15.2V9.5c0-.6.6-1 1.2-.8 1.3.5 2.4.3 3.4-.9l.9-1.1c.4-.5 1.1-.4 1.4.2.9 2.2 3 3.8 5.8 4.4 2.1.4 3.8 1.5 3.8 3.2v1.2H4v-.5Z" />
          {/* Laces */}
          <path d="M12.2 9.2l1.4-1.2" />
          <path d="M14.3 10.6l1.3-1.2" />
          {/* Lugged trail tread */}
          <path d="M4 17.5l1.4 1.5 1.6-1.5 1.6 1.5 1.6-1.5 1.7 1.5 1.6-1.5 1.7 1.5 1.6-1.5 1.7 1.5 1.5-1.5" />
        </>
      );

    case 'traction_spikes':
      return (
        <>
          {/* Ice traction microspike harness with sharp triangular metal cleats */}
          <path d="M3.5 12.2c2.2-2.6 5.2-4 8.5-4 3.5 0 6.5 1.4 8.5 4" />
          <path d="M3 13.5h18" />
          {/* Cross chain straps */}
          <path d="M7.5 9.2l2 4.3" />
          <path d="M16.5 9.2l-2 4.3" />
          {/* Sharp ice spikes */}
          <path d="M5.5 13.5l1.5 4.2 1.5-4.2" />
          <path d="M10.5 13.5l1.5 4.6 1.5-4.6" />
          <path d="M15.5 13.5l1.5 4.2 1.5-4.2" />
        </>
      );

    /* ====================== HYDRATION & CARE ====================== */
    case 'hydration':
      return (
        <>
          {/* Ergonomic running soft flask with bite valve */}
          <path d="M10.2 3h3.6v2.2h-3.6V3Z" />
          <path d="M9 5.2h6v2H9v-2Z" />
          <path d="M9.4 7.2L7.2 10v8.3A2.7 2.7 0 0 0 9.9 21h4.2a2.7 2.7 0 0 0 2.7-2.7V10l-2.2-2.8" />
          {/* Fluid level wave */}
          <path d="M7.4 14.2c1.5-.8 3-.8 4.6 0s3.1.8 4.6 0" />
        </>
      );

    case 'electrolytes':
      return (
        <>
          {/* Hydration droplet charged with crisp electrolyte bolt */}
          <path d="M12 3.2S5.8 10 5.8 14.5a6.2 6.2 0 0 0 12.4 0C18.2 10 12 3.2 12 3.2Z" />
          <path d="M12.6 10.6l-2.3 3.7h2.1l-.9 3.3 2.7-4.1h-2.1l.5-2.9Z" />
        </>
      );

    case 'cooling_bandana':
      return (
        <>
          {/* Folded triangular cooling neck bandana with side tie & cool breeze */}
          <path d="M3.5 7.5c2.6 1.2 5.4 1.8 8.5 1.8s5.9-.6 8.5-1.8L12 19.5 3.5 7.5Z" />
          <path d="M6.8 11.8c1.6.7 3.4 1 5.2 1s3.6-.3 5.2-1" />
          {/* Tie knot tails */}
          <path d="M18.8 7.8l2.2-1.8" />
          <path d="M19.5 9.2l2 .6" />
        </>
      );

    case 'energy_nutrition':
      return (
        <>
          {/* Running energy gel pouch with tear-off top spout & bolt mark */}
          <path d="M9.5 3.5h5l.8 2.8 2.2 1.8v10.4a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2V8.1l2.2-1.8.8-2.8Z" />
          <path d="M9 6.3h6" />
          <path d="M12.5 10.2l-2 3.2h2l-.8 3.1 2.4-3.6h-2l.4-2.7Z" />
        </>
      );

    case 'sunscreen':
      return (
        <>
          {/* Squeeze sunscreen tube with crimped top & mini sun emblem */}
          <path d="M7 4h10l-1.2 12.2a1.2 1.2 0 0 1-1.2 1.1H9.4a1.2 1.2 0 0 1-1.2-1.1L7 4Z" />
          <path d="M7.3 6.5h9.4" />
          <rect x="9.6" y="17.3" width="4.8" height="2.9" rx="0.8" />
          {/* Minimal sun emblem */}
          <circle cx="12" cy="11.8" r="1.8" />
          <path d="M12 8.7v.6" />
          <path d="M12 14.3v.6" />
          <path d="M8.9 11.8h.6" />
          <path d="M14.5 11.8h.6" />
        </>
      );

    case 'anti_chafe':
      return (
        <>
          {/* Twist-up anti-chafe balm glide stick */}
          <path d="M8.5 8.5a3.5 3.5 0 0 1 7 0v1.2h-7V8.5Z" />
          <rect x="7" y="9.7" width="10" height="8.5" rx="1.5" />
          <path d="M8.5 18.2h7v1.8a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-1.8Z" />
          <path d="M10 13.8h4" />
        </>
      );

    default:
      return (
        <>
          <circle cx="12" cy="12" r="8" />
          <path d="M9.5 12.2l1.8 1.8 3.6-3.8" />
        </>
      );
  }
}

export function GearIcon({ gearKey, category, size = 20, className = '' }) {
  const resolvedKey =
    gearKey && GEAR_CATEGORY_MAP[gearKey]
      ? gearKey
      : CATEGORY_FALLBACK_KEY[category] || gearKey;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {renderGearPaths(resolvedKey)}
    </svg>
  );
}

export function GearIconBadge({ gearKey, category, size = 'md', className = '' }) {
  const resolvedCategory = category || GEAR_CATEGORY_MAP[gearKey] || 'tops';
  const toneClass = CATEGORY_BADGE_STYLES[resolvedCategory] || CATEGORY_BADGE_STYLES.tops;
  const dims = BADGE_SIZES[size] || BADGE_SIZES.md;

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 ${dims.box} ${toneClass} ${className}`}
    >
      <GearIcon gearKey={gearKey} category={resolvedCategory} size={dims.icon} />
    </span>
  );
}
