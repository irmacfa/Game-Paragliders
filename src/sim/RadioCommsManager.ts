import { RadioHudState } from './constants';
import {
  InstructorId,
  pickContextualRadioMessage,
  RadioContextInput,
  RadioTransmission,
  VEYS_RADIO_BANK,
} from './radioMessages';

export interface RadioCommsAudioSink {
  preloadRadioMessages: (msgs: ReadonlyArray<RadioTransmission>) => void;
  playRadioTransmission: (msg: RadioTransmission) => void;
  stopRadio: () => void;
  isPlaying?: () => boolean;
}

export interface RadioCommsOptions {
  minIntervalSec?: number;
  maxIntervalSec?: number;
  bannerDurationSec?: number;
  rng?: () => number;
}

export class RadioCommsManager {
  private readonly audioSink: RadioCommsAudioSink;
  private readonly minIntervalSec: number;
  private readonly maxIntervalSec: number;
  private readonly bannerDurationSec: number;
  private readonly rng: () => number;

  private activeRadio: RadioHudState | null = null;
  private radioClearTime = 0;
  private nextRadioTime = 9999;
  private recentRadioIds: string[] = [];
  private lastInstructorId: InstructorId | null = null;
  private offARiserAnnounced = false;
  private lastStallWarnTime = -999;
  private lastLowAltWarnTime = -999;
  private preloaded = false;

  constructor(audioSink: RadioCommsAudioSink, options: RadioCommsOptions = {}) {
    this.audioSink = audioSink;
    this.minIntervalSec = options.minIntervalSec ?? 2.0;
    this.maxIntervalSec = options.maxIntervalSec ?? 4.5;
    this.bannerDurationSec = options.bannerDurationSec ?? 7.5;
    this.rng = options.rng ?? Math.random;
  }

  public getActiveRadio(): RadioHudState | null {
    return this.activeRadio;
  }

  public preloadAllInstructorClips(): void {
    if (this.preloaded) return;
    this.preloaded = true;
    this.audioSink.preloadRadioMessages(VEYS_RADIO_BANK);
  }

  public onSessionStart(simTime: number): void {
    this.activeRadio = null;
    this.offARiserAnnounced = false;
    this.lastStallWarnTime = -999;
    this.lastLowAltWarnTime = -999;
    this.recentRadioIds = [];
    this.lastInstructorId = null;
    this.nextRadioTime = simTime + 0.25 + this.rng() * 0.45;
    this.preloadAllInstructorClips();
  }

  public onResetToMenu(): void {
    this.activeRadio = null;
    this.offARiserAnnounced = false;
    this.lastLowAltWarnTime = -999;
    this.lastInstructorId = null;
    this.nextRadioTime = 9999;
    this.audioSink.stopRadio();
  }

  public setEnabled(enabled: boolean, simTime: number): boolean {
    if (!enabled) {
      this.audioSink.stopRadio();
      if (this.activeRadio) {
        this.activeRadio = null;
        return true;
      }
      return false;
    }
    this.nextRadioTime = Math.min(this.nextRadioTime, simTime + 0.5);
    return false;
  }

  public onOffARiser(simTime: number, ctx: RadioContextInput, radioEnabled: boolean): boolean {
    if (this.offARiserAnnounced) return false;
    this.offARiserAnnounced = true;
    if (!radioEnabled) return false;
    return this.triggerTransmission(simTime, { ...ctx, justOffARiser: true });
  }

  public onLaunch(simTime: number, ctx: RadioContextInput, radioEnabled: boolean): boolean {
    if (!radioEnabled) return false;
    return this.triggerTransmission(simTime, { ...ctx, justLaunched: true });
  }

  public onCrash(simTime: number, ctx: RadioContextInput, radioEnabled: boolean): boolean {
    if (!radioEnabled) return false;
    return this.triggerTransmission(simTime, { ...ctx, phase: 'CRASHED', crashed: true });
  }

  public update(
    simTime: number,
    radioEnabled: boolean,
    ctx: RadioContextInput,
    isPaused: boolean
  ): boolean {
    if (isPaused) return false;
    let changed = false;
    const playingNow = this.audioSink.isPlaying?.() ?? false;

    // Wait for audio playback to finish before scheduling next ambient chatter
    if (playingNow) {
      const span = Math.max(1.2, this.maxIntervalSec - this.minIntervalSec);
      this.nextRadioTime = Math.max(
        this.nextRadioTime,
        simTime + this.minIntervalSec + this.rng() * span
      );
      if (this.activeRadio && this.radioClearTime < simTime + 0.6) {
        this.radioClearTime = simTime + 0.6;
      }
    }

    if (this.activeRadio && !playingNow && simTime >= this.radioClearTime) {
      this.activeRadio = null;
      changed = true;
    }

    if (!radioEnabled) return changed;
    if (ctx.phase !== 'GROUND' && ctx.phase !== 'FLYING') return changed;

    // Urgent instructor warning when pilot nears ground (AGL < 20m) or dangerously low terrain
    const activeCatId = this.activeRadio?.id ?? '';
    const isUrgentActive =
      playingNow && (activeCatId.includes('low_alt') || activeCatId.includes('landing_plain'));
    if (
      ctx.phase === 'FLYING' &&
      (ctx.nearGroundLandingWarn || ctx.altAGL < 20 || ctx.lowAltitudeDanger) &&
      simTime - this.lastLowAltWarnTime > 6.5 &&
      !isUrgentActive
    ) {
      this.lastLowAltWarnTime = simTime;
      if (this.triggerTransmission(simTime, ctx)) {
        return true;
      }
    }

    // Immediate angry Yasemi warning when pilot stalls the wing
    if (ctx.stalling && simTime - this.lastStallWarnTime > 9.0) {
      this.lastStallWarnTime = simTime;
      if (this.triggerTransmission(simTime, ctx)) {
        return true;
      }
    }

    if (!playingNow && simTime >= this.nextRadioTime) {
      if (this.triggerTransmission(simTime, ctx)) {
        changed = true;
      }
    }
    return changed;
  }

  public triggerTransmission(simTime: number, ctx: RadioContextInput): boolean {
    const msg = pickContextualRadioMessage(
      ctx,
      this.recentRadioIds,
      this.rng,
      this.lastInstructorId
    );
    this.lastInstructorId = msg.instructorId;
    this.recentRadioIds.push(msg.id);
    const historyCap = Math.max(10, VEYS_RADIO_BANK.length - 3);
    if (this.recentRadioIds.length > historyCap) {
      this.recentRadioIds.shift();
    }

    this.activeRadio = {
      id: msg.id,
      caller: msg.caller,
      channel: msg.channel,
      textFa: msg.textFa,
      intensity: msg.intensity,
    };

    this.radioClearTime = simTime + this.bannerDurationSec;
    const span = Math.max(1.2, this.maxIntervalSec - this.minIntervalSec);
    this.nextRadioTime = simTime + this.minIntervalSec + this.rng() * span;

    this.audioSink.playRadioTransmission(msg);
    return true;
  }
}
