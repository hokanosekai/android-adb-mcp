import type { UiComment, UiOverlayNode } from './types.ts';

function truncateText(value: string, maxLen = 32): string {
  const singleLine = value.replace(/\s+/g, ' ').trim();
  if (singleLine.length <= maxLen) return singleLine;
  return `${singleLine.slice(0, maxLen - 1)}…`;
}

function nodeSpecificityScore(node: UiOverlayNode): number {
  let score = 0;
  if (node.text || node.contentDesc) score += 2;
  if (node.clickable) score += 2;
  if (node.resourceId) score += 1;
  if (node.focused) score += 1;
  return score;
}

/**
 * Finds the most specific (smallest-area) UI node enclosing `(x, y)`.
 * Tie-breaks equal-area wrappers by semantic/interactive specificity, then later document order.
 */
export function findBestNodeAtPoint(
  nodes: readonly UiOverlayNode[],
  x: number,
  y: number,
): UiOverlayNode | null {
  if (!Number.isFinite(x) || !Number.isFinite(y) || nodes.length === 0) {
    return null;
  }

  let bestNode: UiOverlayNode | null = null;
  let bestArea = Number.POSITIVE_INFINITY;
  let bestScore = -1;
  let bestIndex = -1;

  for (let i = 0; i < nodes.length; i += 1) {
    const node = nodes[i];
    const width = node.right - node.left;
    const height = node.bottom - node.top;
    if (width <= 0 || height <= 0) continue;
    if (x < node.left || x > node.right || y < node.top || y > node.bottom) continue;

    const area = width * height;
    const score = nodeSpecificityScore(node);
    if (
      area < bestArea ||
      (area === bestArea && (score > bestScore || (score === bestScore && i > bestIndex)))
    ) {
      bestNode = node;
      bestArea = area;
      bestScore = score;
      bestIndex = i;
    }
  }

  return bestNode;
}

/**
 * Produces a concise human-readable label for a UI element or fallback screen point.
 */
export function describeOverlayNode(
  node: UiOverlayNode | null,
  fallbackPoint?: { x: number; y: number },
): string {
  if (!node) {
    return fallbackPoint ? `Screen point (${fallbackPoint.x}, ${fallbackPoint.y})` : 'Screen point';
  }
  const base = `${node.className || 'Node'}${node.resourceId ? `#${node.resourceId}` : ''}`;
  if (node.text) {
    return `${base} ${JSON.stringify(truncateText(node.text, 32))}`;
  }
  if (node.contentDesc) {
    return `${base} desc=${JSON.stringify(truncateText(node.contentDesc, 32))}`;
  }
  return base;
}

/**
 * Formats a concise single-line tooltip string including element bounds.
 */
export function formatOverlayNodeTooltip(node: UiOverlayNode): string {
  const parts = [
    node.className || 'Node',
    node.resourceId ? `#${node.resourceId}` : '',
    node.text ? `text=${JSON.stringify(truncateText(node.text, 40))}` : '',
    node.contentDesc ? `desc=${JSON.stringify(truncateText(node.contentDesc, 40))}` : '',
    `[${node.left},${node.top}][${node.right},${node.bottom}]`,
  ].filter(Boolean);
  return parts.join(' ');
}

export type FormatCommentsOptions = {
  serial: string;
  packageName: string | null;
  annotatedPath?: string;
  annotatedBytes?: number;
  rawPath?: string;
  rawBytes?: number;
  comments: readonly UiComment[];
};

/**
 * Formats pinned UI comments and local annotated PNG metadata into concise structured text
 * for `updateModelContext` or `sendMessage` (never embedding base64 image data).
 */
export function formatCommentsPayload(options: FormatCommentsOptions): string {
  const lines = [
    `Android UI Review Comments (${options.comments.length})`,
    `Device: ${options.serial}`,
    `Package: ${options.packageName ?? '(unknown)'}`,
  ];

  if (options.annotatedPath) {
    lines.push(
      `Annotated Screenshot PNG: ${options.annotatedPath} (${options.annotatedBytes ?? 0} bytes)`,
    );
  } else if (options.rawPath) {
    lines.push(`Screenshot PNG: ${options.rawPath} (${options.rawBytes ?? 0} bytes)`);
  } else {
    lines.push('Screenshot: unavailable');
  }

  for (const comment of options.comments) {
    lines.push('');
    lines.push(`#${comment.id}: ${comment.text.trim()}`);
    const node = comment.node;
    if (node) {
      const cx = Math.floor((node.left + node.right) / 2);
      const cy = Math.floor((node.top + node.bottom) / 2);
      lines.push(`- Target: ${describeOverlayNode(node)}`);
      lines.push(`- className: ${node.className || '(unknown)'}`);
      lines.push(`- resourceId: ${node.resourceId || '(none)'}`);
      lines.push(`- text: ${node.text ? JSON.stringify(node.text) : '(none)'}`);
      lines.push(`- contentDesc: ${node.contentDesc ? JSON.stringify(node.contentDesc) : '(none)'}`);
      lines.push(
        `- flags: clickable=${node.clickable}, enabled=${node.enabled}, focused=${node.focused}`,
      );
      lines.push(`- bounds: [${node.left},${node.top}][${node.right},${node.bottom}]`);
      lines.push(`- center: (${cx}, ${cy})`);
      lines.push(`- hierarchyPath: ${node.hierarchyPath || '(unavailable)'}`);
    } else {
      lines.push(`- Target: Screen point (${comment.x}, ${comment.y})`);
      lines.push(`- point: (${comment.x}, ${comment.y})`);
    }
  }

  return lines.join('\n');
}

export type RenderAnnotatedCanvasOptions = {
  source: CanvasImageSource;
  sourceWidth: number;
  sourceHeight: number;
  coordWidth: number;
  coordHeight: number;
  comments: readonly UiComment[];
};

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Renders the current screen frame onto an offscreen canvas with high-contrast highlight boxes
 * and clamped numbered `#N` pills, returning a PNG data URL.
 */
export function renderAnnotatedCanvas(options: RenderAnnotatedCanvasOptions): string {
  const { source, sourceWidth, sourceHeight, coordWidth, coordHeight, comments } = options;
  if (sourceWidth <= 0 || sourceHeight <= 0) {
    throw new Error('Cannot annotate an empty screen image.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = sourceWidth;
  canvas.height = sourceHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to acquire 2D context for annotated screenshot.');
  }

  ctx.drawImage(source, 0, 0, sourceWidth, sourceHeight);

  const scaleX = coordWidth > 0 ? sourceWidth / coordWidth : 1;
  const scaleY = coordHeight > 0 ? sourceHeight / coordHeight : 1;
  const unit = Math.max(0.75, Math.min(sourceWidth, sourceHeight) / 360);
  const strokeW = Math.max(2, Math.round(2.5 * unit));
  const haloW = strokeW + Math.max(2, Math.round(2 * unit));
  const fontSize = Math.max(12, Math.round(13 * unit));
  const pillH = Math.max(20, Math.round(22 * unit));
  const pillPadX = Math.max(7, Math.round(7 * unit));
  const margin = Math.max(4, Math.round(4 * unit));

  ctx.font = `700 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (const comment of comments) {
    let anchorX: number;
    let anchorY: number;

    const node = comment.node;
    if (node && node.right > node.left && node.bottom > node.top) {
      const rx = node.left * scaleX;
      const ry = node.top * scaleY;
      const rw = (node.right - node.left) * scaleX;
      const rh = (node.bottom - node.top) * scaleY;

      ctx.fillStyle = 'rgba(255, 90, 54, 0.16)';
      ctx.fillRect(rx, ry, rw, rh);

      ctx.lineWidth = haloW;
      ctx.strokeStyle = 'rgba(10, 12, 16, 0.85)';
      ctx.strokeRect(rx, ry, rw, rh);

      ctx.lineWidth = strokeW;
      ctx.strokeStyle = '#ff5a36';
      ctx.strokeRect(rx, ry, rw, rh);

      anchorX = rx;
      anchorY = ry - pillH * 0.55;
    } else {
      const px = comment.x * scaleX;
      const py = comment.y * scaleY;
      const ringR = Math.max(8, Math.round(10 * unit));

      ctx.beginPath();
      ctx.arc(px, py, ringR, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 90, 54, 0.22)';
      ctx.fill();
      ctx.lineWidth = haloW;
      ctx.strokeStyle = 'rgba(10, 12, 16, 0.85)';
      ctx.stroke();
      ctx.lineWidth = strokeW;
      ctx.strokeStyle = '#ff5a36';
      ctx.stroke();

      anchorX = px + ringR * 0.6;
      anchorY = py - ringR * 0.8;
    }

    const label = `#${comment.id}`;
    const textW = ctx.measureText(label).width;
    const pillW = Math.max(pillH, Math.ceil(textW + pillPadX * 2));
    const pillX = Math.max(margin, Math.min(sourceWidth - pillW - margin, anchorX));
    const pillY = Math.max(margin, Math.min(sourceHeight - pillH - margin, anchorY));

    drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, pillH / 2);
    ctx.fillStyle = '#ff5a36';
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, Math.round(1.5 * unit));
    ctx.strokeStyle = '#0a0c10';
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, pillX + pillW / 2, pillY + pillH / 2 + 0.5);
  }

  return canvas.toDataURL('image/png');
}
