import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import QRCode from 'qrcode';

interface QrInviteModalProps {
  open: boolean;
  roomCode: string;
  shareUrl: string;
  onClose: () => void;
}

export function QrInviteModal({
  open,
  roomCode,
  shareUrl,
  onClose,
}: QrInviteModalProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setError(null);
    QRCode.toDataURL(shareUrl, {
      width: 512,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#141413',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setError('Could not generate QR code.');
      });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      cancelled = true;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, shareUrl, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141413]/75 px-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`QR code for room ${roomCode}`}
    >
      <div
        className="ink-card w-full max-w-xs bg-[#FFFFFF] p-5 space-y-4 text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="text-left">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#5E5C54]">
              Room Invite
            </p>
            <h2 className="font-display text-xl font-bold leading-tight text-[#141413]">
              Scan to Join
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg border-2 border-[#141413] bg-[#F5F4EF] text-[#141413] cursor-pointer"
            aria-label="Close QR code"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mx-auto flex aspect-square w-full max-w-[240px] items-center justify-center overflow-hidden rounded-xl border-2 border-[#141413] bg-[#FFFFFF] p-2">
          {error ? (
            <p className="text-xs font-semibold text-[#DC2626]">{error}</p>
          ) : dataUrl ? (
            <img
              src={dataUrl}
              alt={`QR code to join room ${roomCode}`}
              className="h-full w-full object-contain"
            />
          ) : (
            <p className="text-xs font-semibold text-[#5E5C54]">Generating…</p>
          )}
        </div>

        <div className="space-y-1">
          <p className="font-mono-tabular text-3xl font-bold tracking-[0.2em] text-[#141413]">
            {roomCode}
          </p>
          <p className="break-all font-mono-tabular text-[11px] font-medium text-[#5E5C54]">
            {shareUrl}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="ink-btn w-full bg-[#141413] px-4 py-2.5 text-sm text-[#FFFFFF]"
        >
          Done
        </button>
      </div>
    </div>
  );
}
