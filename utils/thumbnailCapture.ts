// --- Constants ---
const PROJECT_THUMBNAIL_WIDTH = 960;
const PROJECT_THUMBNAIL_HEIGHT = 600;
const PROJECT_THUMBNAIL_PADDING = 28;

// --- Helpers ---
const isSafeSource = (sourceUrl?: string): boolean => {
    if (!sourceUrl) return false;
    if (sourceUrl.startsWith('blob:') || sourceUrl.startsWith('data:')) return true;
    try {
        return new URL(sourceUrl, window.location.href).origin === window.location.origin;
    } catch {
        return false;
    }
};

const drawRoundedRectPath = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number
) => {
    const r = Math.max(0, Math.min(radius, Math.min(width, height) / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + width - r, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + r);
    ctx.lineTo(x + width, y + height - r);
    ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    ctx.lineTo(x + r, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
};

// --- Main Capture Function ---
export const captureCanvasThumbnail = async (
    canvasHost: HTMLDivElement | null
): Promise<string | undefined> => {
    if (!canvasHost) return undefined;

    const frameElements = Array.from(
        canvasHost.querySelectorAll<HTMLElement>('[data-node-frame="true"]')
    );
    if (frameElements.length === 0) return undefined;

    const canvasBounds = canvasHost.getBoundingClientRect();
    const frameEntries = frameElements
        .map(frame => {
            const media = frame.querySelector<HTMLImageElement | HTMLVideoElement>('[data-node-media="true"]');
            if (!media) return null;

            const frameBounds = frame.getBoundingClientRect();
            const x = frameBounds.left - canvasBounds.left;
            const y = frameBounds.top - canvasBounds.top;
            const width = frameBounds.width;
            const height = frameBounds.height;
            if (width <= 0 || height <= 0) return null;

            return { media, x, y, width, height };
        })
        .filter((entry): entry is { media: HTMLImageElement | HTMLVideoElement; x: number; y: number; width: number; height: number } => Boolean(entry))
        .filter(entry =>
            entry.x + entry.width > 0 &&
            entry.y + entry.height > 0 &&
            entry.x < canvasBounds.width &&
            entry.y < canvasBounds.height
        );

    if (frameEntries.length === 0) return undefined;

    const minX = Math.min(...frameEntries.map(entry => entry.x));
    const minY = Math.min(...frameEntries.map(entry => entry.y));
    const maxX = Math.max(...frameEntries.map(entry => entry.x + entry.width));
    const maxY = Math.max(...frameEntries.map(entry => entry.y + entry.height));
    const sourceWidth = Math.max(1, maxX - minX);
    const sourceHeight = Math.max(1, maxY - minY);

    const outCanvas = document.createElement('canvas');
    outCanvas.width = PROJECT_THUMBNAIL_WIDTH;
    outCanvas.height = PROJECT_THUMBNAIL_HEIGHT;
    const context = outCanvas.getContext('2d');
    if (!context) return undefined;

    context.fillStyle = '#070707';
    context.fillRect(0, 0, outCanvas.width, outCanvas.height);

    const availableWidth = outCanvas.width - PROJECT_THUMBNAIL_PADDING * 2;
    const availableHeight = outCanvas.height - PROJECT_THUMBNAIL_PADDING * 2;
    const scale = Math.min(1.35, availableWidth / sourceWidth, availableHeight / sourceHeight);
    const offsetX = (outCanvas.width - sourceWidth * scale) / 2 - minX * scale;
    const offsetY = (outCanvas.height - sourceHeight * scale) / 2 - minY * scale;

    for (const entry of frameEntries) {
        const drawX = entry.x * scale + offsetX;
        const drawY = entry.y * scale + offsetY;
        const drawWidth = entry.width * scale;
        const drawHeight = entry.height * scale;
        const cornerRadius = Math.max(8, Math.min(24, Math.min(drawWidth, drawHeight) * 0.08));

        drawRoundedRectPath(context, drawX, drawY, drawWidth, drawHeight, cornerRadius);
        context.fillStyle = '#151515';
        context.fill();

        let drewMedia = false;
        const sourceUrl = entry.media instanceof HTMLVideoElement
            ? (entry.media.currentSrc || entry.media.src)
            : entry.media.currentSrc;

        if (isSafeSource(sourceUrl)) {
            if (entry.media instanceof HTMLImageElement) {
                if (!entry.media.complete) {
                    try {
                        await entry.media.decode();
                    } catch {
                        // Ignore decode failures and keep placeholder for this node.
                    }
                }

                if (entry.media.naturalWidth > 0 && entry.media.naturalHeight > 0) {
                    context.save();
                    drawRoundedRectPath(context, drawX, drawY, drawWidth, drawHeight, cornerRadius);
                    context.clip();
                    context.drawImage(entry.media, drawX, drawY, drawWidth, drawHeight);
                    context.restore();
                    drewMedia = true;
                }
            } else if (entry.media.readyState >= 2 && entry.media.videoWidth > 0 && entry.media.videoHeight > 0) {
                context.save();
                drawRoundedRectPath(context, drawX, drawY, drawWidth, drawHeight, cornerRadius);
                context.clip();
                context.drawImage(entry.media, drawX, drawY, drawWidth, drawHeight);
                context.restore();
                drewMedia = true;
            } else if (entry.media.poster && isSafeSource(entry.media.poster)) {
                const posterImage = new Image();
                posterImage.src = entry.media.poster;
                try {
                    await posterImage.decode();
                } catch {
                    // Ignore poster decode failures and keep placeholder for this node.
                }
                if (posterImage.naturalWidth > 0 && posterImage.naturalHeight > 0) {
                    context.save();
                    drawRoundedRectPath(context, drawX, drawY, drawWidth, drawHeight, cornerRadius);
                    context.clip();
                    context.drawImage(posterImage, drawX, drawY, drawWidth, drawHeight);
                    context.restore();
                    drewMedia = true;
                }
            }
        }

        if (!drewMedia) {
            context.save();
            drawRoundedRectPath(context, drawX, drawY, drawWidth, drawHeight, cornerRadius);
            context.clip();
            const gradient = context.createLinearGradient(drawX, drawY, drawX + drawWidth, drawY + drawHeight);
            gradient.addColorStop(0, '#171717');
            gradient.addColorStop(1, '#0f0f0f');
            context.fillStyle = gradient;
            context.fillRect(drawX, drawY, drawWidth, drawHeight);
            context.restore();
        }

        context.save();
        drawRoundedRectPath(context, drawX, drawY, drawWidth, drawHeight, cornerRadius);
        context.strokeStyle = 'rgba(255,255,255,0.09)';
        context.lineWidth = Math.max(1, 1.5 * scale);
        context.stroke();
        context.restore();
    }

    try {
        return outCanvas.toDataURL('image/webp', 0.82);
    } catch {
        try {
            return outCanvas.toDataURL('image/png');
        } catch {
            return undefined;
        }
    }
};
