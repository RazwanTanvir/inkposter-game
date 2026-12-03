import type { Player, Stroke } from '../engine/types';
import { renderStrokes } from '../engine/canvasRenderer';

export interface ExportArtworkOptions {
  roomCode: string;
  category: string;
  word: string;
  strokes: Stroke[];
  players: Record<string, Player>;
  imposterUids: Record<string, boolean>;
}

/**
 * Render a flat Swiss-Ink poster PNG (1080x1280) with the 1:1 drawing,
 * revealed word, player ink legend, and inkposter.razwantanvir.com footer.
 */
export function exportArtworkPng(options: ExportArtworkOptions): void {
  const { roomCode, category, word, strokes, players, imposterUids } = options;
  const width = 1080;
  const height = 1280;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Flat archival background
  ctx.fillStyle = '#F5F4EF';
  ctx.fillRect(0, 0, width, height);

  // Header
  ctx.fillStyle = '#141413';
  ctx.font = '700 42px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText(word.toUpperCase(), 60, 82);

  ctx.fillStyle = '#5E5C54';
  ctx.font = '600 24px "JetBrains Mono", monospace';
  ctx.fillText(`${category.toUpperCase()}  ·  ROOM ${roomCode}`, 60, 122);

  // Drawing card (960x960 square)
  const boxX = 60;
  const boxY = 154;
  const boxSize = 960;

  // Hard offset shadow
  ctx.fillStyle = '#141413';
  ctx.fillRect(boxX + 8, boxY + 8, boxSize, boxSize);

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(boxX, boxY, boxSize, boxSize);
  ctx.strokeStyle = '#141413';
  ctx.lineWidth = 4;
  ctx.strokeRect(boxX, boxY, boxSize, boxSize);

  // Render strokes onto an offscreen 960x960 canvas and composite
  const artCanvas = document.createElement('canvas');
  artCanvas.width = boxSize;
  artCanvas.height = boxSize;
  const artCtx = artCanvas.getContext('2d');
  if (artCtx) {
    renderStrokes(artCtx, boxSize, boxSize, strokes);
    ctx.drawImage(artCanvas, boxX, boxY);
  }

  // Player legend strip
  const legendY = boxY + boxSize + 52;
  let cursorX = 60;
  let cursorY = legendY;
  const entries = Object.entries(players).filter(([, p]) => p.roleType !== 'SPECTATOR');
  ctx.font = '600 22px "Inter", system-ui, sans-serif';

  for (const [uid, player] of entries) {
    const label = imposterUids[uid] ? `${player.name} (Imposter)` : player.name;
    const textWidth = ctx.measureText(label).width;
    const chipWidth = textWidth + 52;

    if (cursorX + chipWidth > width - 60) {
      cursorX = 60;
      cursorY += 42;
    }

    ctx.fillStyle = player.colorHex;
    ctx.beginPath();
    ctx.arc(cursorX + 12, cursorY - 7, 10, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#141413';
    ctx.fillText(label, cursorX + 32, cursorY);
    cursorX += chipWidth + 12;
  }

  // Watermark footer
  ctx.fillStyle = '#5E5C54';
  ctx.font = '500 20px "JetBrains Mono", monospace';
  ctx.fillText('inkposter · inkposter.razwantanvir.com', 60, height - 34);

  const link = document.createElement('a');
  link.download = `inkposter-${roomCode}-${word.toLowerCase().replace(/\s+/g, '-')}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
