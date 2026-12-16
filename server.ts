import 'dotenv/config';
import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const ALLOWED_VOICES = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr', 'Orus']);
const RADIO_CLIP_DIR = path.resolve(__dirname, 'public/audio/radio');

const apiKey = process.env.GEMINI_API_KEY;
const aiDefault = apiKey
  ? new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const aiAlpha = apiKey
  ? new GoogleGenAI({
      apiKey,
      apiVersion: 'v1alpha',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const aiBeta = apiKey
  ? new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const ttsCache = new Map<string, Buffer>();
const graphicsCache = new Map<string, unknown>();

function wrapPcmAsWav(
  pcm: Buffer,
  sampleRate = 24000,
  numChannels = 1,
  bitsPerSample = 16
): Buffer {
  if (pcm.byteLength >= 12 && pcm.subarray(0, 4).toString('ascii') === 'RIFF') {
    return pcm;
  }
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const hdr = Buffer.alloc(44);
  hdr.write('RIFF', 0);
  hdr.writeUInt32LE(36 + pcm.byteLength, 4);
  hdr.write('WAVE', 8);
  hdr.write('fmt ', 12);
  hdr.writeUInt32LE(16, 16);
  hdr.writeUInt16LE(1, 20);
  hdr.writeUInt16LE(numChannels, 22);
  hdr.writeUInt32LE(sampleRate, 24);
  hdr.writeUInt32LE(byteRate, 28);
  hdr.writeUInt16LE(blockAlign, 32);
  hdr.writeUInt16LE(bitsPerSample, 34);
  hdr.write('data', 36);
  hdr.writeUInt32LE(pcm.byteLength, 40);
  return Buffer.concat([hdr, pcm]);
}

async function readCachedClipFile(clipId: string): Promise<Buffer | null> {
  if (!clipId) return null;
  try {
    const filePath = path.join(RADIO_CLIP_DIR, `${clipId}.wav`);
    const data = await fs.readFile(filePath);
    return data.byteLength > 64 ? wrapPcmAsWav(data) : null;
  } catch {
    return null;
  }
}

async function writeCachedClipFile(clipId: string, wav: Buffer): Promise<void> {
  if (!clipId) return;
  try {
    await fs.mkdir(RADIO_CLIP_DIR, { recursive: true });
    await fs.writeFile(path.join(RADIO_CLIP_DIR, `${clipId}.wav`), wrapPcmAsWav(wav));
  } catch (err) {
    console.warn('[radio-tts] disk cache write skipped:', err instanceof Error ? err.message : err);
  }
}

async function synthesizePersianRadioWav(
  textFa: string,
  voiceName: string,
  style: string
): Promise<Buffer | null> {
  if (!aiAlpha || !aiBeta) return null;

  // Attempt 1 (with 1 retry for transient rate-limit): Gemini 3.8 Flash Lite TTS on v1alpha
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const resp = await aiAlpha.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: textFa,
                speechMetadata: { style },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });
      const cand = resp.candidates?.[0];
      const b64 = cand?.content?.parts?.[0]?.inlineData?.data;
      if (b64) return wrapPcmAsWav(Buffer.from(b64, 'base64'));
      if (cand?.finishReason === 'SAFETY' || cand?.finishReason === 'PROHIBITED_CONTENT') {
        break;
      }
    } catch {
      // Fallback below
    }
    if (attempt === 0) {
      await new Promise((r) => setTimeout(r, 900));
    }
  }

  // Attempt 2: Gemini 3.8 Flash Lite TTS on v1beta without speechMetadata
  try {
    const resp = await aiBeta.models.generateContent({
      model: 'gemini-3.8-flash-lite-tts',
      contents: [{ role: 'user', parts: [{ text: textFa }] }],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        },
      },
    });
    const b64 = resp.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (b64) return wrapPcmAsWav(Buffer.from(b64, 'base64'));
  } catch {
    // Fallback to 2.5 preview TTS below
  }

  // Attempt 3: Gemini 2.5 Flash Preview TTS on v1beta
  try {
    const resp = await aiBeta.models.generateContent({
      model: 'gemini-2.5-flash-preview-tts',
      contents: [{ role: 'user', parts: [{ text: textFa }] }],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        },
      },
    });
    const b64 = resp.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (b64) return wrapPcmAsWav(Buffer.from(b64, 'base64'));
  } catch {
    // Let client fall back gracefully
  }

  return null;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.post('/api/radio-tts', async (req, res) => {
    try {
      const body = req.body as {
        id?: string;
        textFa?: string;
        voiceName?: string;
        style?: string;
      };
      const textFa = typeof body?.textFa === 'string' ? body.textFa.trim() : '';
      if (!textFa || textFa.length > 350) {
        res.status(400).json({ error: 'Invalid radio text payload' });
        return;
      }

      const safeId =
        typeof body?.id === 'string' ? body.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) : '';
      const voiceName =
        typeof body?.voiceName === 'string' && ALLOWED_VOICES.has(body.voiceName)
          ? body.voiceName
          : 'Charon';
      const style =
        typeof body?.style === 'string' && body.style.trim()
          ? body.style.trim().slice(0, 220)
          : 'Natural Persian male mountain paragliding instructor speaking calmly over a handheld VHF radio';

      const cacheKey = `${voiceName}:${safeId || textFa}`;
      let wavBuffer: Buffer | null = ttsCache.get(cacheKey) ?? null;

      if (!wavBuffer && safeId) {
        wavBuffer = await readCachedClipFile(safeId);
        if (wavBuffer) {
          ttsCache.set(cacheKey, wavBuffer);
        }
      }

      if (!wavBuffer) {
        wavBuffer = await synthesizePersianRadioWav(textFa, voiceName, style);
        if (wavBuffer && safeId) {
          void writeCachedClipFile(safeId, wavBuffer);
        }
      }

      if (!wavBuffer) {
        res.status(204).end();
        return;
      }

      if (ttsCache.size >= 64) {
        const oldestKey = ttsCache.keys().next().value;
        if (oldestKey) ttsCache.delete(oldestKey);
      }
      ttsCache.set(cacheKey, wavBuffer);

      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(wavBuffer);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'TTS generation failed';
      console.error('[radio-tts]', msg);
      res.status(204).end();
    }
  });

  app.post('/api/gemini-graphics', async (req, res) => {
    if (!aiDefault) {
      res.status(503).json({
        error: 'کلید GEMINI_API_KEY روی سرور تنظیم نشده است؛ گرافیک روی تنظیمات پایه HD اجرا می‌شود.',
      });
      return;
    }
    try {
      const body = req.body as {
        weatherKey?: string;
        weatherLabel?: string;
        wingKey?: string;
        sunElev?: number;
        sunAzim?: number;
      };
      const weatherKey =
        typeof body?.weatherKey === 'string' && body.weatherKey.trim()
          ? body.weatherKey.trim().slice(0, 40)
          : 'spring_morning';
      const weatherLabel =
        typeof body?.weatherLabel === 'string' && body.weatherLabel.trim()
          ? body.weatherLabel.trim().slice(0, 80)
          : 'صبح بهاری زاگرس';
      const wingKey =
        typeof body?.wingKey === 'string' && body.wingKey.trim()
          ? body.wingKey.trim().slice(0, 40)
          : 'sunset';
      const sunElev = typeof body?.sunElev === 'number' ? body.sunElev : 32;
      const sunAzim = typeof body?.sunAzim === 'number' ? body.sunAzim : 118;

      const cacheKey = `${weatherKey}:${wingKey}`;
      const cached = graphicsCache.get(cacheKey);
      if (cached) {
        res.json(cached);
        return;
      }

      const interaction = await aiDefault.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction:
          'You are the Real-Time 3D Atmospheric & PBR Graphics Director for a Three.js paragliding simulator set at Veys (Bisheh Kuh mountain 1675m MSL, Zagros limestone cliffs, Bireymond agricultural plain) in Kermanshah, Iran. Choose photorealistic, physically coherent sky, fog, sun, hemisphere bounce, bloom, mist, and Zagros terrain shading parameters tailored to the weather and sun angle. Write titleFa as one crisp Persian sentence describing the atmosphere.',
        input: `Direct the real-time WebGL PBR & GLSL shader lighting profile for weather="${weatherKey}" (${weatherLabel}), wingPalette="${wingKey}", sunElevation=${sunElev}deg, sunAzimuth=${sunAzim}deg.`,
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              titleFa: { type: 'string' },
              skyTop: { type: 'string', description: '6-digit hex color like #114780' },
              skyHorizon: { type: 'string', description: '6-digit hex color like #c2e2f7' },
              sunColor: { type: 'string', description: '6-digit hex color like #fff5dc' },
              fogColor: { type: 'string', description: '6-digit hex color matching skyHorizon' },
              fogDensity: { type: 'number', description: 'Exponential fog density 0.00007 to 0.00024' },
              sunIntensity: { type: 'number', description: 'Directional sunlight intensity 1.3 to 2.2' },
              hemiSkyColor: { type: 'string', description: '6-digit hex sky ambient bounce color' },
              hemiGroundColor: { type: 'string', description: '6-digit hex warm ground bounce color' },
              hemiIntensity: { type: 'number', description: 'Hemisphere light intensity 0.6 to 1.15' },
              exposure: { type: 'number', description: 'ACESFilmic exposure 0.95 to 1.24' },
              bloomStrength: { type: 'number', description: 'Subtle bloom strength 0.14 to 0.38' },
              bloomThreshold: { type: 'number', description: 'Bloom luminance threshold 0.78 to 0.92' },
              cirrusOpacity: { type: 'number', description: 'High-altitude cirrus cloud opacity 0.18 to 0.62' },
              valleyMistOpacity: { type: 'number', description: 'Kermanshah valley mist opacity 0.10 to 0.42' },
              rockWarmth: { type: 'number', description: 'Zagros limestone warmth multiplier 0.9 to 1.35' },
              meadowSaturation: { type: 'number', description: 'Spring pasture saturation multiplier 0.9 to 1.3' },
              canopyTranslucency: { type: 'number', description: 'Paraglider Ripstop sunlight scatter 0.25 to 0.6' },
            },
            required: [
              'titleFa',
              'skyTop',
              'skyHorizon',
              'sunColor',
              'fogColor',
              'fogDensity',
              'sunIntensity',
              'hemiSkyColor',
              'hemiGroundColor',
              'hemiIntensity',
              'exposure',
              'bloomStrength',
              'bloomThreshold',
              'cirrusOpacity',
              'valleyMistOpacity',
              'rockWarmth',
              'meadowSaturation',
              'canopyTranslucency',
            ],
          },
        },
        store: false,
      });

      const jsonText = interaction.output_text?.trim();
      if (!jsonText) {
        res.status(502).json({ error: 'پاسخ خالی از مدل Gemini 4 Hydrogen دریافت شد.' });
        return;
      }

      const parsed = JSON.parse(jsonText) as Record<string, unknown>;
      const payload = {
        ...parsed,
        model: 'gemini-4-hydrogen',
      };
      graphicsCache.set(cacheKey, payload);
      res.json(payload);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gemini graphics director failed';
      console.error('[gemini-graphics]', msg);
      res.status(502).json({ error: msg });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Veys Paraglider server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
