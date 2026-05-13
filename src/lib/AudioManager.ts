/**
 * AudioManager handles generative Web Audio API components for the World Core Processor.
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private droneOscs: OscillatorNode[] = [];
  
  private intensity: number = 0;
  private initialized: boolean = false;

  // Major pentatonic scale for a much more relaxing, positive vibe (C major pentatonic)
  private scale = [130.81, 146.83, 164.81, 196.00, 220.00, 261.63, 293.66, 329.63, 392.00, 440.00];
  
  // Rhythm loop 
  private rhythmInterval: number | null = null;

  async init() {
    if (this.initialized) return;
    
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    this.ctx = new AudioContextClass();
    
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.4; // softer overall volume
    this.masterGain.connect(this.ctx.destination);

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.masterGain.connect(this.analyser);

    this.startDrone();
    this.initialized = true;
  }

  private startDrone() {
    if (!this.ctx || !this.masterGain) return;

    this.droneFilter = this.ctx.createBiquadFilter();
    this.droneFilter.type = 'lowpass';
    this.droneFilter.frequency.value = 80;
    this.droneFilter.Q.value = 2; // Much softer resonance
    
    const droneGain = this.ctx.createGain();
    droneGain.gain.value = 0; // Starts at 0 volume so there is no background music before interaction starts
    
    this.droneFilter.connect(droneGain);
    droneGain.connect(this.masterGain);

    // Create a warm, thick drone with sine and triangle waves
    const freqs = [65.41, 65.41 * 1.005, 98.00]; // Root and fifth (C2 and G2)
    freqs.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.value = freq;
      osc.connect(this.droneFilter!);
      osc.start();
      this.droneOscs.push(osc);
    });

    // expose droneGain so we can fade it in later
    (this as any).droneGainNode = droneGain;
  }

  fadeDroneIn() {
    if (this.ctx && (this as any).droneGainNode) {
        (this as any).droneGainNode.gain.linearRampToValueAtTime(0.3, this.ctx.currentTime + 2.0);
    }
  }

  updateDroneModulation(time: number, intensity: number) {
    if (!this.droneFilter || !this.ctx) return;
    const baseFreq = 80 + (intensity * 400); // Rises gently
    const mod = Math.sin(time * 0.0005) * 30 * (1 + intensity); // slow modulation
    this.droneFilter.frequency.setTargetAtTime(baseFreq + mod, this.ctx.currentTime, 0.5);
  }

  playNodePulse(isRemote: boolean = false) {
    if (!this.ctx || !this.masterGain || !this.initialized) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    
    // Pick a random note from the relaxing pentatonic scale
    const baseFreq = this.scale[Math.floor(Math.random() * this.scale.length)];
    const freq = isRemote ? baseFreq * 1.5 : baseFreq;
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
    // Remove the pitch drop to keep it serene and calming
    
    // Smooth, long envelope
    gain.gain.setValueAtTime(0, this.ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.15, this.ctx.currentTime + 0.2); // gentle attack
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 3.0 + (this.intensity * 2.0)); // long floaty release
    
    // Echo delay
    const delay = this.ctx.createDelay();
    delay.delayTime.value = 0.5; // slower delay 
    const feedback = this.ctx.createGain();
    feedback.gain.value = 0.4;
    
    delay.connect(feedback);
    feedback.connect(delay);
    gain.connect(delay);
    delay.connect(this.masterGain);
    
    osc.connect(gain);
    gain.connect(this.masterGain);
    
    osc.start();
    osc.stop(this.ctx.currentTime + 6);
    
    setTimeout(() => {
      osc.disconnect();
      gain.disconnect();
    }, 7000);
  }

  playImpactSound() {
    if (!this.ctx || !this.masterGain || !this.initialized) return;
    
    // Instead of white noise explosion, play a gentle, warm chord or chime
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, this.ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.2, this.ctx.currentTime + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 4.0);

    const chord = [261.63, 329.63, 392.00, 523.25]; // C major chord 
    
    chord.forEach((freq, idx) => {
        const osc = this.ctx!.createOscillator();
        osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, this.ctx!.currentTime);
        
        // slight detune
        osc.detune.value = (Math.random() - 0.5) * 10;
        
        osc.connect(gain);
        osc.start();
        osc.stop(this.ctx!.currentTime + 4.0);
    });
    
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 2000;
    filter.frequency.exponentialRampToValueAtTime(200, this.ctx.currentTime + 3.0);
    
    gain.connect(filter);
    filter.connect(this.masterGain);
  }

  setIntensity(newIntensity: number) {
    this.intensity = Math.min(1, Math.max(0, newIntensity));
    this.manageRhythm();
  }
  
  private manageRhythm() {
    if (!this.ctx) return;
    
    if (this.intensity > 0.6 && !this.rhythmInterval) {
        // Start evolving arpeggiation/rhythm only at high intensity, play slowly
        this.rhythmInterval = window.setInterval(() => {
            this.playRhythmTick();
        }, 500); // Slower, calmer pulse
    } else if (this.intensity <= 0.6 && this.rhythmInterval) {
        window.clearInterval(this.rhythmInterval);
        this.rhythmInterval = null;
    }
  }

  private playRhythmTick() {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    
    osc.type = 'sine'; // Sine wave for very soft rhythm
    osc.frequency.value = this.scale[Math.floor(Math.random() * 4)]; 
    
    gain.gain.setValueAtTime(0, this.ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.05 + (this.intensity * 0.05), this.ctx.currentTime + 0.05); // softer attack
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.3); // softer release
    
    osc.connect(gain);
    gain.connect(this.masterGain);
    
    osc.start();
    osc.stop(this.ctx.currentTime + 0.4);
  }

  getAnalyserData(dataArray: Uint8Array) {
    if (this.analyser) {
        this.analyser.getByteFrequencyData(dataArray);
    }
  }
}

export const globalAudio = new AudioManager();
