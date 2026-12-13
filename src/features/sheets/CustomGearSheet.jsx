import React, { useEffect, useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { IOSSheet, IOSToggle } from '../../components/ios';
import { useApp } from '../../state/AppContext';
import { GEAR_CATALOG, GEAR_CATEGORIES } from '../../engine/gearCatalog';

export function CustomGearSheet({ open, onClose, initialItem }) {
  const { addCustomGearItem, updateCustomGearItem, deleteCustomGearItem, showToast } =
    useApp();

  const isEditing = Boolean(initialItem?.id);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('outerwear');
  const [tempHint, setTempHint] = useState('');
  const [notes, setNotes] = useState('');
  const [replacesKey, setReplacesKey] = useState('');
  const [owned, setOwned] = useState(true);
  const [nameError, setNameError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (initialItem) {
      setName(initialItem.name || '');
      setCategory(initialItem.category || 'tops');
      setTempHint(initialItem.tempHint || '');
      setNotes(initialItem.notes || '');
      setReplacesKey(initialItem.replacesKey || '');
      setOwned(initialItem.owned !== false);
    } else {
      setName('');
      setCategory('outerwear');
      setTempHint('');
      setNotes('');
      setReplacesKey('');
      setOwned(true);
    }
    setNameError('');
  }, [open, initialItem]);

  const replaceableOptions = useMemo(
    () => Object.values(GEAR_CATALOG).filter((entry) => entry.category === category),
    [category]
  );

  // Clear replacesKey if category changes and previous key belongs to another category
  const handleCategoryChange = (nextCategory) => {
    setCategory(nextCategory);
    if (replacesKey && GEAR_CATALOG[replacesKey]?.category !== nextCategory) {
      setReplacesKey('');
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError('Enter a name for this gear item.');
      return;
    }

    const payload = {
      name: trimmed,
      category,
      tempHint: tempHint.trim() || undefined,
      notes: notes.trim() || undefined,
      replacesKey: replacesKey || undefined,
      owned,
    };

    if (isEditing && initialItem?.id) {
      updateCustomGearItem(initialItem.id, payload);
      showToast(`Updated "${trimmed}"`);
    } else {
      addCustomGearItem(payload);
    }
    onClose?.();
  };

  const handleDelete = () => {
    if (initialItem?.id) {
      deleteCustomGearItem(initialItem.id);
      onClose?.();
    }
  };

  return (
    <IOSSheet
      open={Boolean(open)}
      onClose={onClose}
      title={isEditing ? 'Edit Custom Gear' : 'Add Custom Gear'}
      subtitle="Included in AI advice and optional kit substitutions"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Name */}
        <div className="space-y-1.5">
          <label
            htmlFor="custom-gear-name"
            className="sf-label-caps block"
          >
            Item Name
          </label>
          <input
            id="custom-gear-name"
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (nameError) setNameError('');
            }}
            placeholder="e.g., Patagonia Houdini Jacket"
            className="w-full rounded-[14px] border border-[var(--rf-glass-border-subtle)] bg-[var(--rf-control-bg)] px-3.5 py-2.5 text-[15px] text-[var(--rf-text-primary)] placeholder:text-[var(--rf-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[var(--rf-accent-blue)]"
          />
          {nameError ? (
            <p className="text-[12px] font-medium text-red-600 dark:text-red-400">
              {nameError}
            </p>
          ) : null}
        </div>

        {/* Category */}
        <div className="space-y-1.5">
          <label
            htmlFor="custom-gear-category"
            className="sf-label-caps block"
          >
            Category
          </label>
          <select
            id="custom-gear-category"
            value={category}
            onChange={(e) => handleCategoryChange(e.target.value)}
            className="w-full rounded-[14px] border border-[var(--rf-glass-border-subtle)] bg-[var(--rf-control-bg)] px-3.5 py-2.5 text-[15px] text-[var(--rf-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--rf-accent-blue)]"
          >
            {GEAR_CATEGORIES.map((cat) => (
              <option key={cat.key} value={cat.key}>
                {cat.label}
              </option>
            ))}
          </select>
        </div>

        {/* Optional Slot Replacement */}
        <div className="space-y-1.5">
          <label
            htmlFor="custom-gear-replaces"
            className="sf-label-caps block"
          >
            Replaces Standard Item (Optional)
          </label>
          <select
            id="custom-gear-replaces"
            value={replacesKey}
            onChange={(e) => setReplacesKey(e.target.value)}
            className="w-full rounded-[14px] border border-[var(--rf-glass-border-subtle)] bg-[var(--rf-control-bg)] px-3.5 py-2.5 text-[14.5px] text-[var(--rf-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--rf-accent-blue)]"
          >
            <option value="">None (AI prompt only)</option>
            {replaceableOptions.map((entry) => (
              <option key={entry.key} value={entry.key}>
                {entry.name}
              </option>
            ))}
          </select>
          <p className="text-[12px] leading-snug text-[var(--rf-text-secondary)]">
            If linked, the kit engine swaps this piece into your Recommended Kit whenever that slot is needed.
          </p>
        </div>

        {/* Temperature Hint */}
        <div className="space-y-1.5">
          <label
            htmlFor="custom-gear-temp"
            className="sf-label-caps block"
          >
            Temperature / Conditions Hint (Optional)
          </label>
          <input
            id="custom-gear-temp"
            type="text"
            value={tempHint}
            onChange={(e) => setTempHint(e.target.value)}
            placeholder="e.g., 35–50°F, windy or misty mornings"
            className="w-full rounded-[14px] border border-[var(--rf-glass-border-subtle)] bg-[var(--rf-control-bg)] px-3.5 py-2.5 text-[14.5px] text-[var(--rf-text-primary)] placeholder:text-[var(--rf-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[var(--rf-accent-blue)]"
          />
        </div>

        {/* Notes */}
        <div className="space-y-1.5">
          <label
            htmlFor="custom-gear-notes"
            className="sf-label-caps block"
          >
            Notes (Optional)
          </label>
          <textarea
            id="custom-gear-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g., Ultralight packable shell, breathable back vents"
            className="w-full resize-none rounded-[14px] border border-[var(--rf-glass-border-subtle)] bg-[var(--rf-control-bg)] px-3.5 py-2.5 text-[14.5px] text-[var(--rf-text-primary)] placeholder:text-[var(--rf-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[var(--rf-accent-blue)]"
          />
        </div>

        {/* Owned Switch */}
        <div className="flex items-center justify-between rounded-[16px] bg-[var(--rf-control-bg)] px-4 py-3">
          <div>
            <div className="text-[14.5px] font-medium text-[var(--rf-text-primary)]">
              In My Closet
            </div>
            <div className="text-[12px] text-[var(--rf-text-secondary)]">
              Available for today&apos;s kit &amp; AI recommendations
            </div>
          </div>
          <IOSToggle
            checked={owned}
            onChange={setOwned}
            ariaLabel="In My Closet"
          />
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="submit"
            className="flex-1 rounded-full bg-[var(--rf-accent-blue)] px-4 py-2.5 text-[14px] font-semibold text-white shadow-sm transition-transform active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
          >
            {isEditing ? 'Save Changes' : 'Add to Closet'}
          </button>

          {isEditing ? (
            <button
              type="button"
              onClick={handleDelete}
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-red-500/[0.12] px-4 py-2.5 text-[13.5px] font-semibold text-red-600 transition-transform active:scale-[0.98] dark:bg-red-500/[0.18] dark:text-red-300"
            >
              <Trash2 className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              <span>Delete</span>
            </button>
          ) : null}
        </div>
      </form>
    </IOSSheet>
  );
}

export default CustomGearSheet;
