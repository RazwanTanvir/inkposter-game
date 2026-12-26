import type { PointNorm, Stroke } from './types';

export interface RenderOptions {
  highlightPlayerUid?: string | null;
  maxStrokeCount?: number;
  previewPoints?: PointNorm[];
  previewSegments?: PointNorm[][];
  previewColorHex?: string;
  skipTurnIndex?: number;
}

function drawSingleStroke(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  points: PointNorm[],
  colorHex: string,
  alpha: number,
): void {
  if (points.length === 0) return;

  const lineWidth = Math.max(3, Math.round(width * 0.014));
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = colorHex;
  ctx.fillStyle = colorHex;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Single-point tap renders a crisp dot
  if (points.length === 1) {
    ctx.beginPath();
    ctx.arc(points[0].x * width, points[0].y * height, lineWidth * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // Quadratic midpoint Bézier interpolation for smooth mobile curves
  ctx.beginPath();
  const p0 = points[0];
  ctx.moveTo(p0.x * width, p0.y * height);

  if (points.length === 2) {
    ctx.lineTo(points[1].x * width, points[1].y * height);
  } else {
    for (let i = 1; i < points.length - 1; i += 1) {
      const curr = points[i];
      const next = points[i + 1];
      const midX = ((curr.x + next.x) * 0.5) * width;
      const midY = ((curr.y + next.y) * 0.5) * height;
      ctx.quadraticCurveTo(curr.x * width, curr.y * height, midX, midY);
    }
    const last = points[points.length - 1];
    ctx.lineTo(last.x * width, last.y * height);
  }

  ctx.stroke();
  ctx.restore();
}

export function renderStrokes(
  ctx: CanvasRenderingContext2D,
  cssWidth: number,
  cssHeight: number,
  strokes: Stroke[],
  options: RenderOptions = {},
): void {
  ctx.clearRect(0, 0, cssWidth, cssHeight);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, cssWidth, cssHeight);

  const {
    highlightPlayerUid,
    maxStrokeCount,
    previewPoints,
    previewSegments,
    previewColorHex,
    skipTurnIndex,
  } = options;
  const limit =
    typeof maxStrokeCount === 'number'
      ? Math.max(0, Math.min(strokes.length, maxStrokeCount))
      : strokes.length;

  for (let i = 0; i < limit; i += 1) {
    const stroke = strokes[i];
    if (skipTurnIndex !== undefined && stroke.turnIndex === skipTurnIndex) continue;
    if (stroke.skipped) continue;

    const segs =
      stroke.segments && stroke.segments.length > 0 ? stroke.segments : [stroke.points];
    const alpha =
      highlightPlayerUid && stroke.playerUid !== highlightPlayerUid ? 0.14 : 1;

    for (const seg of segs) {
      if (seg.length === 0) continue;
      drawSingleStroke(ctx, cssWidth, cssHeight, seg, stroke.colorHex, alpha);
    }
  }

  if (previewSegments && previewSegments.length > 0 && previewColorHex) {
    for (const seg of previewSegments) {
      if (seg.length === 0) continue;
      drawSingleStroke(ctx, cssWidth, cssHeight, seg, previewColorHex, 1);
    }
  }

  if (previewPoints && previewPoints.length > 0 && previewColorHex) {
    drawSingleStroke(ctx, cssWidth, cssHeight, previewPoints, previewColorHex, 1);
  }
}
