
import { GoogleGenAI, Type } from "@google/genai";
import { WorkflowGenerationResponse, NodeType } from '../types';

import { getEffectiveApiKey } from './apiKeyService';

// Helper to get API key (simulated environment access)
const getAiClient = () => {
  const apiKey = getEffectiveApiKey();
  if (!apiKey) {
    throw new Error('API Key is missing. Please configure it in Settings.');
  }
  return new GoogleGenAI({ apiKey });
};

const dataUrlPattern = /^data:([^;]+);base64,(.+)$/;
const videoPreviewCache = new Map<string, Promise<string | undefined>>();

const blobToDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Failed to convert blob to data URL.'));
        return;
      }
      resolve(reader.result);
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to read blob data.'));
    reader.readAsDataURL(blob);
  });

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const normalizeMimeType = (value?: string | null) =>
  (value || '').split(';')[0].trim().toLowerCase();

const isImageMimeType = (mimeType?: string | null) => normalizeMimeType(mimeType).startsWith('image/');
const isVideoMimeType = (mimeType?: string | null) => normalizeMimeType(mimeType).startsWith('video/');

const toBase64FromDataUrl = (dataUrl: string): { data: string; mimeType: string } => {
  const match = dataUrl.match(dataUrlPattern);
  if (!match) {
    throw new Error('Failed to parse base64 data URL.');
  }
  return {
    mimeType: normalizeMimeType(match[1]),
    data: match[2],
  };
};

const dataUrlToBlob = async (dataUrl: string): Promise<Blob> => {
  const res = await fetch(dataUrl);
  return res.blob();
};

const extractVideoFrameFromBlob = async (blob: Blob, framePosition: number): Promise<string> => {
  if (typeof document === 'undefined') {
    throw new Error('Video frame extraction is unavailable in this environment.');
  }

  const objectUrl = URL.createObjectURL(blob);
  try {
    return await new Promise<string>((resolve, reject) => {
      const video = document.createElement('video');
      video.preload = 'auto';
      video.muted = true;
      video.playsInline = true;
      video.src = objectUrl;

      let settled = false;
      let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

      const cleanup = () => {
        if (fallbackTimer) clearTimeout(fallbackTimer);
        video.pause();
        video.removeAttribute('src');
        video.load();
      };

      const fail = (error: Error) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(error);
      };

      const succeed = (dataUrl: string) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(dataUrl);
      };

      const captureFrame = () => {
        if (video.videoWidth <= 0 || video.videoHeight <= 0) {
          fail(new Error('Video has no decodable frame.'));
          return;
        }

        const maxWidth = 640;
        const scale = Math.min(1, maxWidth / video.videoWidth);
        const width = Math.max(1, Math.round(video.videoWidth * scale));
        const height = Math.max(1, Math.round(video.videoHeight * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          fail(new Error('Failed to capture video frame.'));
          return;
        }

        try {
          ctx.drawImage(video, 0, 0, width, height);
          const dataUrl = canvas.toDataURL('image/png');
          succeed(dataUrl);
        } catch {
          fail(new Error('Unable to draw video frame for reference.'));
        }
      };

      const seekAndCapture = () => {
        const duration = Number.isFinite(video.duration) ? video.duration : NaN;
        if (Number.isFinite(duration) && duration > 0.08) {
          const targetTime = clamp(duration * framePosition, 0, Math.max(0, duration - 0.05));
          if (Math.abs(video.currentTime - targetTime) > 0.02) {
            video.addEventListener('seeked', captureFrame, { once: true });
            try {
              video.currentTime = targetTime;
              return;
            } catch {
              // Fall back to current decoded frame.
            }
          }
        }
        captureFrame();
      };

      video.addEventListener('loadeddata', seekAndCapture, { once: true });
      video.addEventListener(
        'error',
        () => fail(new Error('Unable to decode source video for reference frame extraction.')),
        { once: true }
      );

      fallbackTimer = setTimeout(() => {
        if (video.readyState >= 2) {
          captureFrame();
          return;
        }
        fail(new Error('Timed out while extracting a frame from source video.'));
      }, 6000);

      video.load();
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
};

export const extractVideoPreviewFrame = async (
  inputUrl: string,
  framePosition: number = 0.12
): Promise<string | undefined> => {
  const trimmed = inputUrl.trim();
  if (!trimmed) return undefined;

  const cacheKey = `${trimmed}::${framePosition.toFixed(3)}`;
  const cached = videoPreviewCache.get(cacheKey);
  if (cached) return cached;

  const task = (async () => {
    try {
      const dataMatch = trimmed.match(dataUrlPattern);
      if (dataMatch && isImageMimeType(dataMatch[1])) {
        return trimmed;
      }

      const response = await fetch(trimmed);
      if (!response.ok) return undefined;

      const blob = await response.blob();
      const responseMime = normalizeMimeType(response.headers.get('content-type'));
      const effectiveMime = normalizeMimeType(blob.type || responseMime);

      if (isImageMimeType(effectiveMime)) {
        return blobToDataUrl(blob);
      }
      if (!isVideoMimeType(effectiveMime)) {
        return undefined;
      }

      return extractVideoFrameFromBlob(blob, framePosition);
    } catch {
      return undefined;
    }
  })();

  videoPreviewCache.set(cacheKey, task);
  const result = await task;
  if (!result) {
    videoPreviewCache.delete(cacheKey);
  }
  return result;
};

const toBase64ImageMedia = async (
  inputUrl: string,
  fallbackMimeType: string,
  videoFramePosition: number = 0.12
): Promise<{ data: string; mimeType: string; derivedFromVideo?: boolean }> => {
  const trimmed = inputUrl.trim();
  const dataMatch = trimmed.match(dataUrlPattern);
  if (dataMatch) {
    if (isImageMimeType(dataMatch[1])) {
      return { mimeType: normalizeMimeType(dataMatch[1]), data: dataMatch[2] };
    }
    if (isVideoMimeType(dataMatch[1])) {
      const frameDataUrl = await extractVideoPreviewFrame(trimmed, videoFramePosition);
      if (!frameDataUrl) {
        throw new Error('Unable to extract a frame from source video.');
      }
      const parsedFrame = toBase64FromDataUrl(frameDataUrl);
      return { ...parsedFrame, derivedFromVideo: true };
    }
  }

  const response = await fetch(trimmed);
  if (!response.ok) {
    throw new Error(`Failed to fetch media input (${response.status} ${response.statusText}).`);
  }

  const blob = await response.blob();
  const responseMime = normalizeMimeType(response.headers.get('content-type'));
  const effectiveMime = normalizeMimeType(blob.type || responseMime || fallbackMimeType);

  if (isVideoMimeType(effectiveMime)) {
    const frameDataUrl = await extractVideoFrameFromBlob(blob, videoFramePosition);
    const parsedFrame = toBase64FromDataUrl(frameDataUrl);
    return { ...parsedFrame, derivedFromVideo: true };
  }

  const dataUrl = await blobToDataUrl(blob);
  const parsed = toBase64FromDataUrl(dataUrl);
  const mimeType = normalizeMimeType(parsed.mimeType || effectiveMime || fallbackMimeType);
  if (!isImageMimeType(mimeType)) {
    throw new Error('Reference media could not be converted into an image input.');
  }

  return {
    mimeType,
    data: parsed.data,
  };
};

const toBase64VideoMedia = async (
  inputUrl: string,
  fallbackMimeType: string = 'video/mp4'
): Promise<{ data: string; mimeType: string }> => {
  const trimmed = inputUrl.trim();
  const dataMatch = trimmed.match(dataUrlPattern);
  if (dataMatch) {
    const mimeType = normalizeMimeType(dataMatch[1]);
    if (!isVideoMimeType(mimeType)) {
      throw new Error('Media input is not a video.');
    }
    return { mimeType, data: dataMatch[2] };
  }

  const response = await fetch(trimmed);
  if (!response.ok) {
    throw new Error(`Failed to fetch media input (${response.status} ${response.statusText}).`);
  }

  const blob = await response.blob();
  const responseMime = normalizeMimeType(response.headers.get('content-type'));
  const effectiveMime = normalizeMimeType(blob.type || responseMime || fallbackMimeType);

  if (!isVideoMimeType(effectiveMime)) {
    throw new Error('Media input is not a video.');
  }

  const dataUrl = await blobToDataUrl(blob);
  const parsed = toBase64FromDataUrl(dataUrl);
  return {
    mimeType: normalizeMimeType(parsed.mimeType || effectiveMime || fallbackMimeType),
    data: parsed.data,
  };
};

/**
 * Classifies the prompt to determine if the user wants an image or a video.
 */
export const classifyPrompt = async (prompt: string): Promise<NodeType> => {
  const ai = getAiClient();
  const model = 'gemini-3-pro-preview';

  try {
    const response = await ai.models.generateContent({
      model,
      contents: `Classify the following prompt into either 'IMAGE' or 'VIDEO'. 
      If the user asks for animation, movie, film, video, motion, movement, reversal, speed change, or extension, return 'VIDEO'.
      If the prompt implies modifying a video (e.g., "reverse this", "slow down"), return 'VIDEO'.
      Otherwise return 'IMAGE'.
      Prompt: "${prompt}"`,
      config: {
        responseMimeType: 'text/plain'
      }
    });

    const text = response.text?.trim().toUpperCase();
    if (text?.includes('VIDEO')) return NodeType.VIDEO;
    return NodeType.IMAGE;
  } catch (e) {
    console.warn("Classification failed, defaulting to IMAGE", e);
    return NodeType.IMAGE;
  }
}

/**
 * Generates an image using Gemini 3 Pro Image Preview.
 * Supports multiple reference images with labels for context.
 */
export const generateImage = async (
  prompt: string,
  referenceImages?: { url: string; label: string }[],
  aspectRatio: '1:1' | '16:9' | '9:16' = '1:1',
  signal?: AbortSignal
): Promise<string> => {
  if (signal?.aborted) {
    throw new Error('Operation aborted');
  }

  const ai = getAiClient();
  const model = 'gemini-3-pro-image-preview';

  // Build parts array with reference images and prompt
  const parts: any[] = [];

  // Add reference images with labels
  if (referenceImages && referenceImages.length > 0) {
    for (const ref of referenceImages) {
      try {
        const media = await toBase64ImageMedia(ref.url, 'image/png', 0.12);
        if (signal?.aborted) throw new Error('Operation aborted');

        parts.push({
          inlineData: {
            data: media.data,
            mimeType: media.mimeType
          }
        });
        parts.push({ text: `[${ref.label}]` });
      } catch {
        // Skip images that fail to load
      }
    }
  }

  // Build the text prompt with context about reference images
  let contextPrompt = prompt;

  if (referenceImages && referenceImages.length > 0) {
    const labels = referenceImages.map(r => r.label).join(', ');
    contextPrompt = `Reference images provided: ${labels}\n\nUser request: ${prompt}`;
  }

  // Add aspect ratio instruction
  let ratioInstruction = "";
  if (aspectRatio === '16:9') ratioInstruction = " --aspect-ratio 16:9";
  else if (aspectRatio === '9:16') ratioInstruction = " --aspect-ratio 9:16";
  else ratioInstruction = " --aspect-ratio 1:1";

  parts.push({ text: contextPrompt + ratioInstruction });

  const config: any = {
    imageConfig: {
      aspectRatio: aspectRatio,
    }
  };

  try {
    const generatePromise = ai.models.generateContent({
      model,
      contents: { parts },
      config: config
    });

    let response: any;
    if (signal) {
      const abortPromise = new Promise<never>((_, reject) => {
        signal.addEventListener('abort', () => reject(new Error('Operation aborted')));
      });
      const result: any = await Promise.race([generatePromise, abortPromise]);
      response = result;
    } else {
      response = await generatePromise;
    }

    if (signal?.aborted) throw new Error('Operation aborted');

    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return `data:image/png;base64,${part.inlineData.data}`;
      }
    }

    const textOutput = response.candidates?.[0]?.content?.parts?.find(p => p.text)?.text;
    if (textOutput) {
      throw new Error(`Model returned text instead of image: "${textOutput.slice(0, 100)}..."`);
    }

    throw new Error("No image data returned from model.");
  } catch (error) {
    if ((error as Error).message === 'Operation aborted') {
      throw error;
    }
    console.error("Image generation failed:", error);
    throw error;
  }
};

/**
 * Helper to parse user intent for video generation when multiple sources are present.
 * Now accepts optional image data for each node so the model can visually identify frames.
 */
export const parseVideoIntent = async (
  prompt: string,
  availableNodes: { id: string; label: string; imageData?: string; userDesignatedRole?: 'start' | 'end' }[]
): Promise<{ startNodeId?: string; endNodeId?: string }> => {
  const ai = getAiClient();
  const model = 'gemini-3-pro-preview';

  // Build content parts: include images if available
  const parts: any[] = [];

  // Add frame images with labels so the model can see what's in each
  // Include user-provided role hints if available
  for (const node of availableNodes) {
    if (node.imageData) {
      try {
        const media = toBase64FromDataUrl(node.imageData);
        parts.push({
          inlineData: {
            data: media.data,
            mimeType: media.mimeType
          }
        });
        // Include role designation if user tagged this frame
        const roleHint = node.userDesignatedRole
          ? ` [USER DESIGNATED AS: ${node.userDesignatedRole.toUpperCase()} FRAME]`
          : '';
        parts.push({ text: `[Above image is ${node.label} (ID: ${node.id})${roleHint}]` });
      } catch {
        // Skip nodes with invalid image data
      }
    }
  }

  // Build the text prompt
  const nodeList = availableNodes.map(n => {
    const roleHint = n.userDesignatedRole
      ? ` [USER DESIGNATED: ${n.userDesignatedRole.toUpperCase()} FRAME]`
      : '';
    return `- ${n.label} (ID: ${n.id})${roleHint}`;
  }).join('\n');

  const textPrompt = `
You are analyzing a user's request to create a video from image/video frames.

User Prompt: "${prompt}"

Available Frames:
${nodeList}

${parts.length > 0 ? 'I have shown you the actual images above with their labels.' : 'No image previews available.'}

**CRITICAL INSTRUCTIONS:**

1. **PRIORITIZE EXPLICIT USER DESIGNATIONS**: If the user explicitly says which frame should be the "start", "beginning", "first frame" or "end", "last", "final frame", YOU MUST respect those designations. Look for phrases like:
   - "use this as the start" / "this is the start" / "start with this" / "begin with"
   - "use this as the end" / "this is the end" / "end with this" / "finish with"
   - "from X to Y" (X is start, Y is end)
   - "starting from X" / "ending at Y"
   - "X as the beginning" / "Y as the ending"

2. If frames are marked with [USER DESIGNATED: START FRAME] or [USER DESIGNATED: END FRAME] above, those designations MUST be used.

3. The user may reference frames by:
   - Explicit @Frame-XXXX mentions
   - Descriptions of visual content (e.g., "the sunset", "the cat photo", "the building")
   - Position words like "first", "second"
   - Ordinal references like "frame 1", "frame 2" (matching the order in Available Frames)

4. **DO NOT assume frame order based on how they appear in the list unless the user's prompt is ambiguous.**

Return ONLY valid JSON in this exact format:
{ "startNodeId": "<exact ID or null>", "endNodeId": "<exact ID or null>" }

Use the exact IDs from the Available Frames list. Return null for any frame you cannot determine.`;

  parts.push({ text: textPrompt });

  try {
    const res = await ai.models.generateContent({
      model,
      contents: { parts },
      config: { responseMimeType: 'application/json' }
    });
    return JSON.parse(res.text || '{}');
  } catch (e) {
    console.warn('parseVideoIntent failed:', e);
    return {};
  }
};

/**
 * Helper to parse user intent for image generation when referencing other frames.
 * Accepts image data so the model can visually identify which frame the user means.
 */
export const parseImageIntent = async (
  prompt: string,
  availableNodes: { id: string; label: string; imageData?: string }[]
): Promise<{ referenceNodeId?: string }> => {
  const ai = getAiClient();
  const model = 'gemini-3-pro-preview';

  // Build content parts: include images if available
  const parts: any[] = [];

  // Add frame images with labels
  for (const node of availableNodes) {
    if (node.imageData) {
      try {
        const media = toBase64FromDataUrl(node.imageData);
        parts.push({
          inlineData: {
            data: media.data,
            mimeType: media.mimeType
          }
        });
        parts.push({ text: `[Above image is ${node.label} (ID: ${node.id})]` });
      } catch {
        // Skip nodes with invalid image data
      }
    }
  }

  // Build the text prompt
  const nodeList = availableNodes.map(n => `- ${n.label} (ID: ${n.id})`).join('\n');
  const textPrompt = `
You are analyzing a user's request to generate or edit an image.

User Prompt: "${prompt}"

Available Reference Frames:
${nodeList}

${parts.length > 0 ? 'I have shown you the actual images above with their labels.' : 'No image previews available.'}

Your task:
Determine which frame (if any) the user wants to use as a REFERENCE for the new image.
The user may reference frames by:
- Explicit @Frame-XXXX mentions
- Descriptions of visual content (e.g., "the sunset", "like the cat photo", "similar to the building")
- Words like "this", "that", "the previous one"

Return ONLY valid JSON in this exact format:
{ "referenceNodeId": "<exact ID or null>" }

Use the exact ID from the Available Reference Frames list. Return null if no reference is implied.`;

  parts.push({ text: textPrompt });

  try {
    const res = await ai.models.generateContent({
      model,
      contents: { parts },
      config: { responseMimeType: 'application/json' }
    });
    return JSON.parse(res.text || '{}');
  } catch (e) {
    console.warn('parseImageIntent failed:', e);
    return {};
  }
}

/**
 * Helper to parse user intent for style transfer when multiple sources are connected.
 * Determines which frame should be the BASE (content to modify) and which should be the STYLE (reference).
 */
export const parseStyleIntent = async (
  prompt: string,
  availableNodes: { id: string; label: string; imageData?: string }[]
): Promise<{ baseNodeId?: string; styleNodeId?: string }> => {
  const ai = getAiClient();
  const model = 'gemini-3-pro-preview';

  // Build content parts: include images if available
  const parts: any[] = [];

  // Add frame images with labels
  for (const node of availableNodes) {
    if (node.imageData) {
      try {
        const media = toBase64FromDataUrl(node.imageData);
        parts.push({
          inlineData: {
            data: media.data,
            mimeType: media.mimeType
          }
        });
        parts.push({ text: `[Above image is ${node.label} (ID: ${node.id})]` });
      } catch {
        // Skip nodes with invalid image data
      }
    }
  }

  // Build the text prompt
  const nodeList = availableNodes.map(n => `- ${n.label} (ID: ${n.id})`).join('\n');
  const textPrompt = `
You are analyzing a user's request to generate or modify an image using style transfer or image manipulation.

User Prompt: "${prompt}"

Available Frames:
${nodeList}

${parts.length > 0 ? 'I have shown you the actual images above with their labels.' : 'No image previews available.'}

Your task:
Analyze the user's prompt to understand their INTENT:
1. Determine which frame should be the BASE image (the content/subject that will be transformed or modified)
2. Determine which frame should be the STYLE reference (the style, look, or aesthetic to apply)

Common patterns to recognize:
- "make X in the style of Y" → X is BASE, Y is STYLE
- "apply the style of X to Y" → Y is BASE, X is STYLE
- "X like Y" or "X similar to Y" → X is BASE, Y is STYLE
- "transform X using Y" → X is BASE, Y is STYLE
- "Y version of X" → X is BASE, Y is STYLE
- "blend X and Y" → First mentioned is typically BASE

The user may reference frames by:
- Explicit @Frame-XXXX mentions
- Frame numbers like "frame 1", "frame 2" (where numbers correspond to order in the available frames list)
- Descriptions of visual content (e.g., "the sunset", "the cat photo")
- Relative terms like "first image", "second one"

Return ONLY valid JSON in this exact format:
{ "baseNodeId": "<exact ID or null>", "styleNodeId": "<exact ID or null>" }

Use the exact IDs from the Available Frames list. Return null if you cannot determine a role for a frame.`;

  parts.push({ text: textPrompt });

  try {
    const res = await ai.models.generateContent({
      model,
      contents: { parts },
      config: { responseMimeType: 'application/json' }
    });
    return JSON.parse(res.text || '{}');
  } catch (e) {
    console.warn('parseStyleIntent failed:', e);
    return {};
  }
}

/**
 * Generates a video using Veo
 */
export const generateVideo = async (
  prompt: string,
  startImageUrl?: string,
  endImageUrl?: string,
  aspectRatio: '16:9' | '9:16' | '1:1' = '16:9',
  signal?: AbortSignal
): Promise<string> => {
  if (signal?.aborted) throw new Error('Operation aborted');

  const ai = getAiClient();
  const standardModel = 'veo-3.1-generate-preview';
  const fastModel = 'veo-3.1-fast-generate-preview';

  // Veo strictly supports 16:9 or 9:16. 
  let targetRatio = aspectRatio;
  if (targetRatio === '1:1') targetRatio = '16:9';

  const config: any = {
    numberOfVideos: 1,
    resolution: '720p',
    aspectRatio: targetRatio
  };

  // Clean prompt of node tags if any
  const cleanPrompt = prompt.replace(/@Frame-[a-zA-Z0-9]+/g, '').trim();

  const payload: any = {
    model: fastModel,
    prompt: cleanPrompt || "A smooth cinematic video",
    config
  };

  let usedVideoDerivedReferences = false;
  let usingVideoExtensionInput = false;
  const supportsVideoExtensionInput = true;

  if (startImageUrl) {
    if (signal?.aborted) throw new Error('Operation aborted');

    if (supportsVideoExtensionInput) {
      try {
        const sourceVideo = await toBase64VideoMedia(startImageUrl, 'video/mp4');

        // Convert to Blob for upload
        const videoBlob = await dataUrlToBlob(`data:${sourceVideo.mimeType};base64,${sourceVideo.data}`);

        if (signal?.aborted) throw new Error('Operation aborted');

        // Upload the video file
        const uploadResult = await ai.files.upload({
          file: videoBlob,
          config: { mimeType: sourceVideo.mimeType }
        }); // Note: upload doesn't support signal in the SDK yet, but we check after.

        if (signal?.aborted) throw new Error('Operation aborted');

        // Wait for file to be active
        let file: any = (uploadResult as any).file;
        let attempts = 0;
        while (file.state === 'PROCESSING' && attempts < 30) {
          if (signal?.aborted) throw new Error('Operation aborted');
          await new Promise(resolve => setTimeout(resolve, 2000));
          file = await ai.files.get({ name: file.name });
          attempts++;
        }

        if (file.state === 'FAILED') {
          throw new Error(`Video upload failed: ${file.error?.message || 'Unknown error'}`);
        }

        // Use fileUri for generation
        payload.video = {
          fileUri: file.uri,
          mimeType: sourceVideo.mimeType
        };
        payload.model = standardModel;
        usingVideoExtensionInput = true;
      } catch (uploadError) {
        if ((uploadError as Error).message === 'Operation aborted') throw uploadError;
        console.warn("Video upload failed, falling back to image:", uploadError);
        // Fall back to frame-based image input.
      }
    }

    if (!usingVideoExtensionInput) {
      if (signal?.aborted) throw new Error('Operation aborted');
      const startMedia = await toBase64ImageMedia(startImageUrl, 'image/png', 0.12);
      usedVideoDerivedReferences = usedVideoDerivedReferences || Boolean(startMedia.derivedFromVideo);
      payload.image = {
        imageBytes: startMedia.data,
        mimeType: startMedia.mimeType
      };
      payload.model = standardModel;
    }
  }

  if (endImageUrl && !usingVideoExtensionInput) {
    if (signal?.aborted) throw new Error('Operation aborted');
    const endMedia = await toBase64ImageMedia(endImageUrl, 'image/png', 0.85);
    usedVideoDerivedReferences = usedVideoDerivedReferences || Boolean(endMedia.derivedFromVideo);
    config.lastFrame = {
      imageBytes: endMedia.data,
      mimeType: endMedia.mimeType
    };
  }

  if (usingVideoExtensionInput) {
    delete payload.image;
    delete config.lastFrame;
  }

  if (usedVideoDerivedReferences) {
    payload.prompt = `${payload.prompt}\nMaintain visual continuity from the supplied source-video frame references.`;
  }

  try {
    if (signal?.aborted) throw new Error('Operation aborted');

    let operation = await ai.models.generateVideos(payload);

    if (!operation || !operation.name) {
      throw new Error("Failed to start video generation operation.");
    }

    // Polling loop
    let retries = 0;
    while (!operation.done && retries < 60) {
      if (signal?.aborted) throw new Error('Operation aborted');

      await new Promise(resolve => setTimeout(resolve, 5000));
      operation = await ai.operations.getVideosOperation({ operation: operation });
      retries++;
    }

    if (!operation.done) throw new Error("Video generation timed out.");

    if (operation.error) {
      throw new Error(`Video Gen Error: ${operation.error.message || operation.error.code}`);
    }

    const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
    if (!downloadLink) throw new Error("No video URI returned from operation.");

    const videoRes = await fetch(`${downloadLink}&key=${process.env.API_KEY}`, { signal });
    const blob = await videoRes.blob();
    const videoBlob = new Blob([blob], { type: 'video/mp4' });
    return URL.createObjectURL(videoBlob);

  } catch (error) {
    if ((error as Error).message === 'Operation aborted') {
      throw error;
    }
    console.error("Video generation failed:", error);
    throw error;
  }
};

/**
 * Chat with Canvas: Interprets natural language to control the canvas
 */





