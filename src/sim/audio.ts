import { RadioTransmission } from './radioMessages';

export class ParagliderAudioEngine {
  private ctx: AudioContext | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private radioBus: DynamicsCompressorNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private nextBeepTime = 0;
  private activeRadioNodes: AudioNode[] = [];
  private activeRadioSources: AudioScheduledSourceNode[] = [];
  private radioStopTimer = 0;
  private radioSessionId = 0;
  private radioActive = false;
  private readonly ttsAudioCache = new Map<string, AudioBuffer>();
  private readonly ttsPending = new Map<string, Promise<AudioBuffer | null>>();
  public enabled = true;
  public radioEnabled = true;

  public init(): void {
    if (this.ctx) {
      this.ensureResumed();
      return;
    }
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;

    this.ctx = new AC();
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    const bufSize = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufSize; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.95 * b2 + w * 0.048;
      data[i] = (b0 + b1 + b2 + w * 0.05) * 0.6;
    }
    this.noiseBuf = buf;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 320;
    this.windFilter.Q.value = 0.7;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;

    src.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.ctx.destination);
    src.start();

    // Dedicated compressor bus so VHF voices cut cleanly over wind noise
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 12;
    comp.ratio.value = 8;
    comp.attack.value = 0.004;
    comp.release.value = 0.16;
    comp.connect(this.ctx.destination);
    this.radioBus = comp;
  }

  public ensureResumed(): void {
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public isPlaying(): boolean {
    return this.radioActive;
  }

  public stopRadio(): void {
    this.radioSessionId++;
    this.radioActive = false;
    clearTimeout(this.radioStopTimer);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser speechSynthesis errors
      }
    }
    for (const s of this.activeRadioSources) {
      try {
        s.stop();
      } catch {
        // Ignore already-stopped sources
      }
    }
    for (const node of this.activeRadioNodes) {
      try {
        node.disconnect();
      } catch {
        // Ignore already-disconnected nodes
      }
    }
    this.activeRadioSources = [];
    this.activeRadioNodes = [];
  }

  public silence(): void {
    if (this.windGain && this.ctx) {
      this.windGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
    }
    this.stopRadio();
  }

  public update(airspeedMS: number, varioMS: number, airborne: boolean): void {
    if (!this.ctx || !this.enabled || !this.windGain || !this.windFilter) {
      if (this.windGain && this.ctx) {
        this.windGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
      }
      return;
    }
    const now = this.ctx.currentTime;
    const normSpd = Math.min(1.3, Math.max(0, (airspeedMS - 2) / 14));
    // Duck ambient wind subtly while a VHF radio call is actively speaking
    const duck = this.radioActive ? 0.35 : 1.0;
    this.windGain.gain.setTargetAtTime(((airborne ? 0.04 : 0.015) + normSpd * 0.22) * duck, now, 0.08);
    this.windFilter.frequency.setTargetAtTime(240 + normSpd * 780, now, 0.08);

    if (airborne && now >= this.nextBeepTime) {
      if (varioMS > 0.25) {
        const c = Math.min(1, (varioMS - 0.25) / 4.5);
        const period = 0.65 - c * 0.49;
        this.triggerBeep(580 + c * 720, Math.min(0.18, period * 0.48), 0.065);
        this.nextBeepTime = now + period;
      } else if (varioMS < -2.1) {
        this.triggerBeep(230, 0.28, 0.045, 'sawtooth');
        this.nextBeepTime = now + 0.42;
      }
    }
  }

  public triggerBeep(freq: number, dur: number, vol: number, type: OscillatorType = 'sine'): void {
    if (!this.ctx || !this.enabled) return;
    this.ensureResumed();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  public triggerCrashImpact(): void {
    if (!this.enabled) return;
    if (!this.ctx || !this.noiseBuf) this.init();
    if (!this.ctx || !this.noiseBuf) return;
    this.ensureResumed();
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Heavy low-end impact thud
    const thudOsc = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thudOsc.type = 'triangle';
    thudOsc.frequency.setValueAtTime(125, now);
    thudOsc.frequency.exponentialRampToValueAtTime(34, now + 0.36);
    thudGain.gain.setValueAtTime(0.001, now);
    thudGain.gain.linearRampToValueAtTime(0.42, now + 0.012);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    thudOsc.connect(thudGain);
    thudGain.connect(ctx.destination);
    thudOsc.start(now);
    thudOsc.stop(now + 0.44);

    // Scuff / crunch burst
    const crunchSrc = ctx.createBufferSource();
    crunchSrc.buffer = this.noiseBuf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1400, now);
    lp.frequency.exponentialRampToValueAtTime(260, now + 0.38);
    const cGain = ctx.createGain();
    cGain.gain.setValueAtTime(0.001, now);
    cGain.gain.linearRampToValueAtTime(0.32, now + 0.015);
    cGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    crunchSrc.connect(lp);
    lp.connect(cGain);
    cGain.connect(ctx.destination);
    crunchSrc.start(now);
    crunchSrc.stop(now + 0.44);
  }

  private isValidRiffWav(buf: ArrayBuffer): boolean {
    if (buf.byteLength < 44) return false;
    const bytes = new Uint8Array(buf, 0, 4);
    return bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46;
  }

  private async fetchPersianTtsAudio(msg: RadioTransmission): Promise<AudioBuffer | null> {
    if (!this.ctx) return null;
    const cached = this.ttsAudioCache.get(msg.id);
    if (cached) return cached;

    const existing = this.ttsPending.get(msg.id);
    if (existing) return existing;

    const task = (async (): Promise<AudioBuffer | null> => {
      try {
        // 1. Try pre-recorded static WAV clip first (instant, zero API latency)
        const staticRes = await fetch(`/audio/radio/${encodeURIComponent(msg.id)}.wav`);
        if (staticRes.ok) {
          const arrBuf = await staticRes.arrayBuffer();
          if (this.isValidRiffWav(arrBuf) && this.ctx) {
            const decoded = await this.ctx.decodeAudioData(arrBuf);
            this.ttsAudioCache.set(msg.id, decoded);
            return decoded;
          }
        }

        // 2. Fallback to server-side Gemini TTS (which also caches to disk)
        const res = await fetch('/api/radio-tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: msg.id,
            textFa: msg.ttsTextFa ?? msg.textFa,
            voiceName: msg.voiceName,
            style: msg.voiceStyle,
          }),
        });
        if (res.status === 200 && this.ctx) {
          const arrBuf = await res.arrayBuffer();
          if (this.isValidRiffWav(arrBuf) && this.ctx) {
            const decoded = await this.ctx.decodeAudioData(arrBuf);
            this.ttsAudioCache.set(msg.id, decoded);
            return decoded;
          }
        }

        // 3. Fallback to real pre-recorded Persian instructor shouting WAV when API key is unset
        if (msg.fallbackAudioId && this.ctx) {
          const fbRes = await fetch(`/audio/radio/${encodeURIComponent(msg.fallbackAudioId)}.wav`);
          if (fbRes.ok && this.ctx) {
            const fbBuf = await fbRes.arrayBuffer();
            if (this.isValidRiffWav(fbBuf) && this.ctx) {
              const decoded = await this.ctx.decodeAudioData(fbBuf);
              this.ttsAudioCache.set(msg.id, decoded);
              return decoded;
            }
          }
        }
        return null;
      } catch {
        return null;
      } finally {
        this.ttsPending.delete(msg.id);
      }
    })();

    this.ttsPending.set(msg.id, task);
    return task;
  }

  public preloadRadioMessages(msgs: ReadonlyArray<RadioTransmission>): void {
    if (!this.ctx) return;
    // Load sequentially in tiny waves to avoid flooding network/API
    void (async () => {
      for (const m of msgs) {
        if (!this.ctx) break;
        if (!this.ttsAudioCache.has(m.id) && !this.ttsPending.has(m.id)) {
          await this.fetchPersianTtsAudio(m);
        }
      }
    })();
  }

  private createVhfShaper(ctx: AudioContext, drive = 10): WaveShaperNode {
    const shaper = ctx.createWaveShaper();
    const samples = 256;
    const curve = new Float32Array(samples);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = ((3 + drive) * x * 20 * (Math.PI / 180)) / (Math.PI + drive * Math.abs(x));
    }
    shaper.curve = curve;
    shaper.oversample = '2x';
    return shaper;
  }

  public playRadioTransmission(msg: RadioTransmission): void {
    if (!this.enabled || !this.radioEnabled) return;
    if (!this.ctx || !this.noiseBuf) {
      this.init();
    }
    if (!this.ctx || !this.noiseBuf) return;

    this.stopRadio();
    this.radioActive = true;
    const session = ++this.radioSessionId;
    const ctx = this.ctx;

    void (async () => {
      if (ctx.state === 'suspended') {
        try {
          await ctx.resume();
        } catch {
          // Ignore resume error if not yet unlocked
        }
      }
      if (session !== this.radioSessionId || !this.ctx || !this.enabled || !this.radioEnabled) {
        return;
      }

      // Play PTT key-up dual chirp immediately
      const chirpNow = ctx.currentTime;
      const pttOsc = ctx.createOscillator();
      const pttGain = ctx.createGain();
      pttOsc.type = 'triangle';
      pttOsc.frequency.setValueAtTime(1420, chirpNow);
      pttOsc.frequency.setValueAtTime(1840, chirpNow + 0.055);
      pttGain.gain.setValueAtTime(0.0001, chirpNow);
      pttGain.gain.linearRampToValueAtTime(0.08, chirpNow + 0.01);
      pttGain.gain.setValueAtTime(0.075, chirpNow + 0.05);
      pttGain.gain.exponentialRampToValueAtTime(0.0001, chirpNow + 0.12);
      pttOsc.connect(pttGain);
      pttGain.connect(this.radioBus ?? ctx.destination);
      pttOsc.start(chirpNow);
      pttOsc.stop(chirpNow + 0.14);
      this.activeRadioSources.push(pttOsc);
      this.activeRadioNodes.push(pttOsc, pttGain);

      const ttsBuffer = await this.fetchPersianTtsAudio(msg);
      if (session !== this.radioSessionId || !this.ctx || !this.enabled || !this.radioEnabled) {
        return;
      }
      if (ctx.state === 'suspended') {
        try {
          await ctx.resume();
        } catch {
          // Ignore
        }
      }
      this.playRadioBody(msg, ttsBuffer, session);
    })();
  }

  private playRadioBody(
    msg: RadioTransmission,
    ttsBuffer: AudioBuffer | null,
    session: number
  ): void {
    if (!this.ctx || !this.noiseBuf || session !== this.radioSessionId) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const outBus = this.radioBus ?? ctx.destination;

    const isFurious = msg.intensity === 'furious';
    let speechDur = 0.25 + msg.cadenceCount * 0.34;
    let usedBrowserSpeech = false;

    if (ttsBuffer) {
      speechDur = Math.max(1.8, ttsBuffer.duration);

      const voiceSrc = ctx.createBufferSource();
      voiceSrc.buffer = ttsBuffer;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = isFurious ? 380 : 320;

      const presence = ctx.createBiquadFilter();
      presence.type = 'peaking';
      presence.frequency.value = 1950;
      presence.Q.value = 1.4;
      presence.gain.value = isFurious ? 6.5 : 2.5;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = isFurious ? 3200 : 2950;
      lp.Q.value = isFurious ? 1.5 : 1.0;

      const shaper = this.createVhfShaper(ctx, isFurious ? 24 : 9);

      const targetVol = isFurious ? 1.95 : 1.65;
      const voiceGain = ctx.createGain();
      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(targetVol, now + 0.03);
      voiceGain.gain.setValueAtTime(targetVol, now + speechDur - 0.05);
      voiceGain.gain.exponentialRampToValueAtTime(0.001, now + speechDur + 0.02);

      voiceSrc.connect(hp);
      hp.connect(presence);
      presence.connect(lp);
      lp.connect(shaper);
      shaper.connect(voiceGain);
      voiceGain.connect(outBus);
      voiceSrc.start(now + 0.04);

      this.activeRadioSources.push(voiceSrc);
      this.activeRadioNodes.push(voiceSrc, hp, presence, lp, shaper, voiceGain);
    } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        const voices = window.speechSynthesis.getVoices();
        const faVoice = voices.find((v) => /^(fa|pes|prs|ar)/i.test(v.lang));
        if (faVoice) {
          usedBrowserSpeech = true;
          const utter = new SpeechSynthesisUtterance(msg.ttsTextFa ?? msg.textFa);
          utter.voice = faVoice;
          utter.lang = faVoice.lang;
          utter.rate = isFurious ? 1.18 : 1.06;
          utter.pitch = isFurious ? 0.84 : msg.tonePitchHz > 180 ? 1.12 : 0.92;
          utter.volume = 1.0;
          window.speechSynthesis.speak(utter);
          speechDur = Math.max(2.6, Math.min(5.5, msg.textFa.length * 0.055));
        }
      } catch {
        usedBrowserSpeech = false;
      }
    }

    // Inject crisp radio censor bleep for "[بوق]" moments in Yasemi's angry radio clips
    const bleepIdx = msg.textFa.indexOf('[بوق]');
    if (bleepIdx >= 0) {
      const ratio = Math.min(0.85, Math.max(0.15, bleepIdx / Math.max(1, msg.textFa.length)));
      const bleepAt = now + 0.05 + speechDur * ratio;
      const bleepOsc = ctx.createOscillator();
      const bleepGain = ctx.createGain();
      bleepOsc.type = 'sine';
      bleepOsc.frequency.setValueAtTime(1040, bleepAt);
      bleepGain.gain.setValueAtTime(0.0001, bleepAt);
      bleepGain.gain.linearRampToValueAtTime(0.12, bleepAt + 0.015);
      bleepGain.gain.setValueAtTime(0.12, bleepAt + 0.22);
      bleepGain.gain.exponentialRampToValueAtTime(0.0001, bleepAt + 0.26);
      bleepOsc.connect(bleepGain);
      bleepGain.connect(outBus);
      bleepOsc.start(bleepAt);
      bleepOsc.stop(bleepAt + 0.28);
      this.activeRadioSources.push(bleepOsc);
      this.activeRadioNodes.push(bleepOsc, bleepGain);
    }

    const totalDur = speechDur + 0.24;

    // VHF RF static bed + squelch tail ("کِررش-تیک")
    const staticSrc = ctx.createBufferSource();
    staticSrc.buffer = this.noiseBuf;
    staticSrc.loop = true;

    const rfBand = ctx.createBiquadFilter();
    rfBand.type = 'bandpass';
    rfBand.frequency.value = 1480;
    rfBand.Q.value = 1.35;

    const rfGain = ctx.createGain();
    rfGain.gain.setValueAtTime(0.0001, now);
    rfGain.gain.linearRampToValueAtTime(0.032, now + 0.06);
    rfGain.gain.setValueAtTime(0.025, now + speechDur);
    rfGain.gain.linearRampToValueAtTime(0.1, now + speechDur + 0.05);
    rfGain.gain.exponentialRampToValueAtTime(0.0001, now + totalDur);

    staticSrc.connect(rfBand);
    rfBand.connect(rfGain);
    rfGain.connect(outBus);
    staticSrc.start(now);
    staticSrc.stop(now + totalDur + 0.04);
    this.activeRadioSources.push(staticSrc);
    this.activeRadioNodes.push(staticSrc, rfBand, rfGain);

    // Formant fallback if offline & no Persian voice
    if (!ttsBuffer && !usedBrowserSpeech) {
      const voiceCarrier = ctx.createOscillator();
      voiceCarrier.type = 'sawtooth';
      const f1 = ctx.createBiquadFilter();
      f1.type = 'bandpass';
      f1.frequency.value = 980;
      f1.Q.value = 2.6;

      const f2 = ctx.createBiquadFilter();
      f2.type = 'highpass';
      f2.frequency.value = 460;

      const vGain = ctx.createGain();
      vGain.gain.setValueAtTime(0.0001, now + 0.05);

      let t = now + 0.06;
      for (let i = 0; i < msg.cadenceCount; i++) {
        const sylDur = 0.14 + ((i * 37 + msg.cadenceCount) % 4) * 0.038;
        const pitchMod = msg.tonePitchHz * (0.9 + ((i * 23) % 5) * 0.045);
        const formantHz = 720 + ((i * 53) % 7) * 145;
        voiceCarrier.frequency.setValueAtTime(pitchMod, t);
        voiceCarrier.frequency.linearRampToValueAtTime(pitchMod * 0.88, t + sylDur);
        f1.frequency.setValueAtTime(formantHz, t);
        vGain.gain.linearRampToValueAtTime(0.045, t + 0.025);
        vGain.gain.linearRampToValueAtTime(0.006, t + sylDur);
        t += sylDur + 0.055;
      }

      voiceCarrier.connect(f1);
      f1.connect(f2);
      f2.connect(vGain);
      vGain.connect(outBus);
      voiceCarrier.start(now + 0.05);
      voiceCarrier.stop(now + speechDur);
      this.activeRadioSources.push(voiceCarrier);
      this.activeRadioNodes.push(voiceCarrier, f1, f2, vGain);
    }

    // End Roger Beep
    const rogerOsc = ctx.createOscillator();
    const rogerGain = ctx.createGain();
    rogerOsc.type = 'sine';
    rogerOsc.frequency.setValueAtTime(1650, now + speechDur + 0.08);
    rogerGain.gain.setValueAtTime(0.0001, now + speechDur + 0.08);
    rogerGain.gain.linearRampToValueAtTime(0.055, now + speechDur + 0.1);
    rogerGain.gain.exponentialRampToValueAtTime(0.0001, now + totalDur);
    rogerOsc.connect(rogerGain);
    rogerGain.connect(outBus);
    rogerOsc.start(now + speechDur + 0.08);
    rogerOsc.stop(now + totalDur + 0.02);
    this.activeRadioSources.push(rogerOsc);
    this.activeRadioNodes.push(rogerOsc, rogerGain);

    this.radioStopTimer = window.setTimeout(() => {
      if (session === this.radioSessionId) {
        this.radioActive = false;
        this.activeRadioSources = [];
        this.activeRadioNodes = [];
      }
    }, Math.ceil((totalDur + 0.2) * 1000));
  }

  public dispose(): void {
    this.stopRadio();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.windGain = null;
      this.windFilter = null;
      this.radioBus = null;
      this.noiseBuf = null;
    }
    this.ttsAudioCache.clear();
    this.ttsPending.clear();
  }
}
