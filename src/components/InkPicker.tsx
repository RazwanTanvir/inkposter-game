import { Check, Lock } from 'lucide-react';
import { INK_SWATCHES } from '../lib/palette';

interface InkPickerProps {
  selectedColorId: string;
  onSelect: (colorId: string) => void;
  takenColors?: Record<string, string>;
  myUid?: string | null;
}

export function InkPicker({
  selectedColorId,
  onSelect,
  takenColors = {},
  myUid,
}: InkPickerProps) {
  const takenCount = INK_SWATCHES.filter((s) => {
    const claimedBy = takenColors[s.id];
    return Boolean(claimedBy && claimedBy !== myUid);
  }).length;

  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-6 gap-2.5" role="radiogroup" aria-label="Ink color">
        {INK_SWATCHES.map((swatch) => {
          const claimedBy = takenColors[swatch.id];
          const isTakenByOther = Boolean(claimedBy && claimedBy !== myUid);
          const isSelected = !isTakenByOther && selectedColorId === swatch.id;

          return (
            <button
              key={swatch.id}
              type="button"
              disabled={isTakenByOther}
              onClick={() => {
                if (isTakenByOther) return;
                onSelect(swatch.id);
              }}
              title={isTakenByOther ? `${swatch.name} (Already picked)` : swatch.name}
              aria-label={isTakenByOther ? `${swatch.name}, already picked` : swatch.name}
              aria-disabled={isTakenByOther}
              aria-checked={isSelected}
              role="radio"
              style={{ backgroundColor: swatch.hex }}
              className={[
                'relative flex h-11 w-full items-center justify-center rounded-xl border-2 transition-transform',
                isSelected
                  ? 'border-[#141413] scale-105 shadow-[2px_2px_0_#141413]'
                  : isTakenByOther
                    ? 'border-[#5E5C54]'
                    : 'border-[#141413]/70',
                isTakenByOther
                  ? 'opacity-25 cursor-not-allowed'
                  : 'cursor-pointer active:scale-95',
              ].join(' ')}
            >
              {isSelected && <Check className="h-5 w-5 text-white stroke-[3]" />}
              {isTakenByOther && <Lock className="h-4 w-4 text-white stroke-[2.5]" />}
            </button>
          );
        })}
      </div>
      {takenCount > 0 && (
        <p className="text-[11px] font-medium text-[#5E5C54]">
          Locked colors ({takenCount}) are already picked by players in this room.
        </p>
      )}
    </div>
  );
}
