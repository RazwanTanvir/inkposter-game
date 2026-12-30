import type { ReactionKind } from '../engine/types';

export interface ReactionMeta {
  kind: ReactionKind;
  label: string;
  bgHex: string;
}

export const REACTIONS: readonly ReactionMeta[] = [
  { kind: 'NINJA', label: 'Ninposter', bgHex: '#141413' },
  { kind: 'SUS', label: 'Sus', bgHex: '#DC2626' },
  { kind: 'GENIUS', label: 'Smart', bgHex: '#15803D' },
  { kind: 'CONFUSED', label: 'Huh?', bgHex: '#D97706' },
  { kind: 'LMAO', label: 'Lmao', bgHex: '#1D4ED8' },
  { kind: 'CHAOS', label: 'Chaos', bgHex: '#7E22CE' },
] as const;

export const REACTION_BY_KIND: Record<ReactionKind, ReactionMeta> = Object.fromEntries(
  REACTIONS.map((r) => [r.kind, r]),
) as Record<ReactionKind, ReactionMeta>;

/**
 * Simple flat zero-gradient SVG emoji faces styled for Swiss Ink Studio.
 */
export function ReactionEmoji({
  kind,
  className = 'h-5 w-5',
}: {
  kind: ReactionKind;
  className?: string;
}) {
  switch (kind) {
    case 'NINJA':
      return (
        <img
          src="/logo.png"
          alt=""
          aria-hidden="true"
          className={`${className} rounded-full border border-[#141413] bg-[#F5F4EF] object-cover`}
        />
      );
    case 'SUS':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#FDE047" stroke="#141413" strokeWidth="2" />
          <line x1="7" y1="9" x2="10.5" y2="10.5" stroke="#141413" strokeWidth="2" strokeLinecap="round" />
          <line x1="13.5" y1="10.5" x2="17" y2="9" stroke="#141413" strokeWidth="2" strokeLinecap="round" />
          <circle cx="9.2" cy="12" r="1.2" fill="#141413" />
          <circle cx="15.8" cy="12" r="1.2" fill="#141413" />
          <line x1="8.5" y1="16.5" x2="15.5" y2="16.5" stroke="#141413" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'GENIUS':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#86EFAC" stroke="#141413" strokeWidth="2" />
          <rect x="6" y="8.5" width="5" height="3.5" rx="1" fill="#141413" />
          <rect x="13" y="8.5" width="5" height="3.5" rx="1" fill="#141413" />
          <line x1="11" y1="10" x2="13" y2="10" stroke="#141413" strokeWidth="2" />
          <path d="M8.5 15.5C9.7 17 14.3 17 15.5 15.5" stroke="#141413" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'CONFUSED':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#FDBA74" stroke="#141413" strokeWidth="2" />
          <circle cx="8.5" cy="10.5" r="1.3" fill="#141413" />
          <circle cx="15.5" cy="9.5" r="1.8" fill="#141413" />
          <path d="M8 16.5C9.5 15 11.2 17 12.5 15.5C13.8 14 15 16.2 16.2 15.2" stroke="#141413" strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      );
    case 'LMAO':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#93C5FD" stroke="#141413" strokeWidth="2" />
          <path d="M7 9.5L9.5 11L7 12.2" stroke="#141413" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M17 9.5L14.5 11L17 12.2" stroke="#141413" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M8 14.5H16C15.6 17.5 8.4 17.5 8 14.5Z" fill="#FFFFFF" stroke="#141413" strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
      );
    case 'CHAOS':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#D8B4FE" stroke="#141413" strokeWidth="2" />
          <path d="M8 9L10.5 11.5M10.5 9L8 11.5" stroke="#141413" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M13.5 9L16 11.5M16 9L13.5 11.5" stroke="#141413" strokeWidth="1.8" strokeLinecap="round" />
          <ellipse cx="12" cy="16" rx="2.8" ry="2.2" fill="#FFFFFF" stroke="#141413" strokeWidth="1.8" />
        </svg>
      );
  }
}
