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
  return (
    <div className="grid grid-cols-6 gap-2.5" role="radiogroup" aria-label="Ink color">
      {INK_SWATCHES.map((swatch) => {
        const claimedBy = takenColors[swatch.id];
        const isTakenByOther = Boolean(claimedBy && claimedBy !== myUid);
        const isSelected = selectedColorId === swatch.id;

        return (
          <button
            key={swatch.id}
            type="button"
            disabled={isTakenByOther}
            onClick={() => onSelect(swatch.id)}
            title={isTakenByOther ? `${swatch.name} (Taken)` : swatch.name}
            aria-label={swatch.name}
            aria-checked={isSelected}
            role="radio"
            style={{ backgroundColor: swatch.hex }}
            className={[
              'relative flex h-11 w-full items-center justify-center rounded-xl border-2 transition-transform',
              isSelected
                ? 'border-[#141413] scale-105 shadow-[2px_2px_0_#141413]'
                : 'border-[#141413]/70',
              isTakenByOther ? 'opacity-30 cursor-not-allowed' : 'cursor-pointer active:scale-95',
            ].join(' ')}
          >
            {isSelected && <Check className="h-5 w-5 text-white stroke-[3]" />}
            {isTakenByOther && !isSelected && <Lock className="h-4 w-4 text-white stroke-[2.5]" />}
          </button>
        );
      })}
    </div>
  );
}
