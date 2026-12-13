import { beforeEach, describe, expect, it } from 'vitest';
import { GEAR_CATALOG } from '../gearCatalog';
import {
  APP_VERSION,
  createDefaultInventory,
  DEFAULT_UNOWNED_CATALOG_KEYS,
  INVENTORY_STORAGE_KEY,
  loadInventory,
  loadPlace,
  loadProfile,
  resetInventory,
  saveInventory,
} from '../../services/cache';

describe('Gear Inventory Persistence & Non-Destructive Migration', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('defaults to version 1, setupCompleted=false, Running Vest unchecked, and all other catalog items owned', () => {
    const inv = loadInventory();
    expect(inv.version).toBe(1);
    expect(inv.setupCompleted).toBe(false);
    expect(DEFAULT_UNOWNED_CATALOG_KEYS).toContain('vest');
    expect(inv.ownedCatalog.vest).toBe(false);

    for (const key of Object.keys(GEAR_CATALOG)) {
      if (key === 'vest') {
        expect(inv.ownedCatalog[key]).toBe(false);
      } else {
        expect(inv.ownedCatalog[key], `Expected ${key} to default owned`).toBe(true);
      }
    }
    expect(inv.customItems).toEqual([]);
    expect(APP_VERSION).toBe('2.2.0');
  });

  it('persists owned toggles and custom items under versioned runfit_inventory_v1 key', () => {
    const inv = createDefaultInventory(true);
    inv.ownedCatalog.rain_shell = false;
    inv.ownedCatalog.vest = true;
    inv.customItems = [
      {
        id: 'custom_1',
        name: 'Tracksmith Downeaster Quarter-Zip',
        category: 'tops',
        replacesKey: 'thermal_base',
        tempHint: '25–42°F',
        notes: 'Merino blend',
        owned: true,
      },
      {
        id: 'custom_2',
        name: 'Old Trail Vest',
        category: 'outerwear',
        owned: false,
      },
    ];

    saveInventory(inv);
    const raw = localStorage.getItem(INVENTORY_STORAGE_KEY);
    expect(raw).not.toBeNull();

    const reloaded = loadInventory();
    expect(reloaded.setupCompleted).toBe(true);
    expect(reloaded.ownedCatalog.rain_shell).toBe(false);
    expect(reloaded.ownedCatalog.vest).toBe(true);
    expect(reloaded.customItems).toHaveLength(2);
    expect(reloaded.customItems[0]).toMatchObject({
      id: 'custom_1',
      name: 'Tracksmith Downeaster Quarter-Zip',
      category: 'tops',
      replacesKey: 'thermal_base',
      tempHint: '25–42°F',
      notes: 'Merino blend',
      owned: true,
    });
    expect(reloaded.customItems[1].owned).toBe(false);
  });

  it('forward-compatibly merges partial stored payloads and sanitizes invalid custom items', () => {
    localStorage.setItem(
      INVENTORY_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        setupCompleted: true,
        ownedCatalog: {
          vest: false,
          headlamp: false,
          nonexistent_legacy_key: true,
        },
        customItems: [
          {
            id: 'custom_valid',
            name: '  Custom Shell  ',
            category: 'outerwear',
            replacesKey: 'nonexistent_slot',
            owned: true,
          },
          {
            id: 'custom_valid', // duplicate id should be ignored
            name: 'Duplicate',
            category: 'tops',
            owned: true,
          },
          {
            id: 'custom_bad_cat',
            name: 'Invalid Cat Item',
            category: 'spacesuit',
            owned: true,
          },
          {
            id: 'custom_empty_name',
            name: '   ',
            category: 'tops',
            owned: true,
          },
        ],
      })
    );

    const loaded = loadInventory();
    expect(loaded.setupCompleted).toBe(true);
    expect(loaded.ownedCatalog.vest).toBe(false);
    expect(loaded.ownedCatalog.headlamp).toBe(false);
    // Missing keys in stored JSON receive default values
    expect(loaded.ownedCatalog.short_sleeve).toBe(true);
    expect('nonexistent_legacy_key' in loaded.ownedCatalog).toBe(false);

    expect(loaded.customItems).toHaveLength(1);
    expect(loaded.customItems[0]).toEqual({
      id: 'custom_valid',
      name: 'Custom Shell',
      category: 'outerwear',
      owned: true,
    });
  });

  it('never wipes or alters existing runfit_settings_v2, runfit_place_v2, or legacy runGearSettings', () => {
    const existingSettings = {
      unitSystem: 'metric',
      gender: 'Male',
      referencePaceSecPerKm: 245,
      heatAcclimation: 'acclimated',
      tempSensitivity: 1,
      runnerBoldness: 2,
      coldHands: true,
      runHoursStart: 6,
      runHoursEnd: 19,
      tomorrowRunHour: 7,
      tomorrowSessionType: 'tempo',
      theme: 'dark',
      twilightTerms: 'sunrise-sunset',
      kitPreference: 'comfort',
      showNightVisibilityCard: true,
    };
    const existingPlace = {
      name: 'Flagstaff, Arizona',
      lat: 35.1983,
      lon: -111.6513,
      source: 'search',
    };
    const legacySettings = { unit: 'C', gender: 'Male', coldHands: true };

    localStorage.setItem('runfit_settings_v2', JSON.stringify(existingSettings));
    localStorage.setItem('runfit_place_v2', JSON.stringify(existingPlace));
    localStorage.setItem('runGearSettings', JSON.stringify(legacySettings));

    // Trigger inventory load, save, and reset
    const inv = loadInventory();
    inv.ownedCatalog.windbreaker = false;
    inv.setupCompleted = true;
    saveInventory(inv);
    resetInventory(true);

    // Existing settings, place, and legacy key remain completely intact (with new geminiModel defaulting to auto)
    expect(loadProfile()).toEqual({ ...existingSettings, geminiModel: 'auto' });
    expect(loadPlace()).toEqual(existingPlace);
    expect(JSON.parse(localStorage.getItem('runGearSettings') || '{}')).toEqual(legacySettings);
  });

  it('resets inventory to defaults (vest unowned, custom items cleared) while preserving setupCompleted', () => {
    const customInv = createDefaultInventory(true);
    customInv.ownedCatalog.vest = true;
    customInv.ownedCatalog.shorts = false;
    customInv.customItems = [
      { id: 'c1', name: 'My Hat', category: 'head_hands', owned: true },
    ];
    saveInventory(customInv);

    const reset = resetInventory(true);
    expect(reset.setupCompleted).toBe(true);
    expect(reset.ownedCatalog.vest).toBe(false);
    expect(reset.ownedCatalog.shorts).toBe(true);
    expect(reset.customItems).toEqual([]);
    expect(loadInventory()).toEqual(reset);
  });
});
