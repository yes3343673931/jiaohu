import { useEffect, useRef, forwardRef, useImperativeHandle } from 'react';
import { globalAudio } from '../lib/AudioManager';
import { EmotionData } from '../lib/gemini';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
  type: 'ambient' | 'text' | 'gesture';
  seed: number;
}

const BASE_COLORS = [
  '#00f3ff', // Cyan
  '#ff00e5', // Magenta
  '#7b00ff', // Purple
  '#00ff88', // Neon Green
];

export interface EffectsCanvasRef {
  explodeText: (text: string) => void;
  triggerClimax: () => void;
  triggerRemoteParticle: () => void;
}

export const EffectsCanvas = forwardRef<EffectsCanvasRef, { intensity: number, emotion: EmotionData, hands?: any[] }>( ({ intensity, emotion, hands }, ref) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<Particle[]>([]);
  const timeRef = useRef<number>(0);
  const audioDataRef = useRef<Uint8Array>(new Uint8Array(1024));
  const isClimaxRef = useRef(false);

  // Helper to interp hex color based on valence
  const getEmotionalColor = (v: number) => {
     if (v > 0.3) return '#00ff88'; // Green/Cyan
     if (v > 0) return '#00f3ff';   // Cyan
     if (v > -0.3) return '#7b00ff';// Purple
     return '#ff00e5';              // Magenta/Red
  };

  const spawnParticle = (x: number, y: number, type: 'ambient' | 'text' | 'gesture', customColor?: string) => {
    const angle = Math.random() * Math.PI * 2;
    const speed = type === 'text' ? Math.random() * 15 + 5 : Math.random() * 2 + 0.5;
    particlesRef.current.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 1,
      maxLife: type === 'text' ? Math.random() * 80 + 40 : Math.random() * 150 + 100,
      color: customColor || BASE_COLORS[Math.floor(Math.random() * BASE_COLORS.length)],
      size: type === 'text' ? Math.random() * 3 + 1 : Math.random() * 4 + 2,
      type,
      seed: Math.random()
    });
  };

  useImperativeHandle(ref, () => ({
    explodeText: (text: string) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const offscreen = document.createElement('canvas');
      offscreen.width = canvas.width;
      offscreen.height = canvas.height;
      const offCtx = offscreen.getContext('2d')!;
      
      offCtx.fillStyle = 'white';
      offCtx.font = `bold ${Math.min(canvas.width * 0.1, 100)}px sans-serif`;
      offCtx.textAlign = 'center';
      offCtx.textBaseline = 'middle';
      offCtx.fillText(text, canvas.width / 2, canvas.height / 2);

      const imageData = offCtx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imageData.data;
      
      const step = 8; 
      for (let y = 0; y < canvas.height; y += step) {
        for (let x = 0; x < canvas.width; x += step) {
          const alpha = data[((y * canvas.width + x) * 4) + 3];
          if (alpha > 128) {
             const particleColor = Math.random() > 0.5 ? '#ffffff' : getEmotionalColor(emotion.valence);
             spawnParticle(x, y, 'text', particleColor);
          }
        }
      }
    },
    triggerClimax: () => {
        isClimaxRef.current = true;
        const cvs = canvasRef.current;
        if(cvs) {
            for(let i=0; i<300; i++) {
                spawnParticle(cvs.width/2, cvs.height/2, 'text', '#ffffff');
            }
        }
        setTimeout(() => {
            isClimaxRef.current = false;
        }, 5000);
    },
    triggerRemoteParticle: () => {
        const cvs = canvasRef.current;
        if(cvs) {
            // Pick a random location on screen for the remote node burst
            const rx = cvs.width * 0.2 + Math.random() * cvs.width * 0.6;
            const ry = cvs.height * 0.2 + Math.random() * cvs.height * 0.6;
            for(let i=0; i<50; i++) {
                spawnParticle(rx, ry, 'text', BASE_COLORS[Math.floor(Math.random() * BASE_COLORS.length)]);
            }
        }
    }
  }));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    let animFrame: number;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', resize);
    resize();

    for (let i = 0; i < 60; i++) {
        spawnParticle(Math.random() * window.innerWidth, Math.random() * window.innerHeight, 'ambient');
    }

    const render = () => {
      timeRef.current += 16;
      const time = timeRef.current;
      globalAudio.updateDroneModulation(time, intensity);
      globalAudio.getAnalyserData(audioDataRef.current);
      
      let audioVolume = 0;
      for(let i=0; i<50; i++) audioVolume += audioDataRef.current[i];
      audioVolume = audioVolume / 50 / 255;

      const trailAlpha = isClimaxRef.current ? (0.1 + intensity * 0.1) : Math.max(0.05, 0.2 - emotion.arousal * 0.15 - intensity * 0.05);

      if (isClimaxRef.current) {
         ctx.fillStyle = `rgba(255, 255, 255, ${trailAlpha})`;
      } else {
         ctx.fillStyle = `rgba(2, 2, 5, ${trailAlpha})`;
      }
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const numWaves = 3 + Math.floor(emotion.arousal * 3);
      const baseWaveColor = getEmotionalColor(emotion.valence);

      ctx.globalCompositeOperation = 'lighter';
      for (let w = 0; w < numWaves; w++) {
        ctx.beginPath();
        const baseY = canvas.height - (canvas.height * 0.2) + (w * 10);
        ctx.moveTo(0, baseY);
        for (let i = 0; i < canvas.width; i += 10) {
            const dataIndex = Math.floor((i / canvas.width) * 100);
            const val = (audioDataRef.current[dataIndex] || 0) / 255;
            
            const noise = (1 - emotion.valence) * (Math.random() - 0.5) * 20; 
            
            const amp = 40 + (intensity * 200) + (val * 200 * (1 + emotion.arousal)) + noise;
            
            const waveOffset = w * Math.PI / 4; 
            const freq = 0.005 + (emotion.arousal * 0.005) + (w * 0.002);
            
            const y = baseY + Math.sin(i * freq + time * 0.001 + waveOffset) * amp * (w % 2 === 0 ? 1 : -1);
            ctx.lineTo(i, y);
        }
        
        ctx.strokeStyle = baseWaveColor;
        ctx.globalAlpha = 0.15 + intensity * 0.2 + emotion.arousal * 0.1;
        ctx.lineWidth = 2 + (audioVolume * 10) + w;
        ctx.stroke();
      }
      
      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2 - 50);
      ctx.rotate(time * 0.0005 * (1 + emotion.arousal * 2));
      
      const points = Math.floor(3 + ((emotion.valence + 1) / 2) * 5); 
      const radius = 60 + (intensity * 60) + (audioVolume * 60 * emotion.arousal);
      
      ctx.beginPath();
      for (let i = 0; i < points; i++) {
        const angle = (i / points) * Math.PI * 2;
        const distortion = Math.sin(time * 0.002 + i) * 15 * emotion.arousal;
        const r = radius + distortion;
        const x = Math.cos(angle) * r;
        const y = Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      
      ctx.strokeStyle = baseWaveColor;
      ctx.lineWidth = 2 + (audioVolume * 3);
      ctx.globalAlpha = 0.3 + intensity * 0.3;
      ctx.stroke();
      
      ctx.fillStyle = baseWaveColor;
      ctx.globalAlpha = 0.05;
      ctx.fill();
      ctx.restore();
      ctx.globalAlpha = 1.0;

      // Draw hand landmarks
      if (hands && hands.length > 0) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineWidth = 2 + audioVolume * 5;
        
        hands.forEach((hand: any) => {
          const keypoints = hand.keypoints;
          if (keypoints && keypoints.length > 0) {
            
            // Map video coords (640x480) to canvas coords
            // Assume the video covers the center of the screen
            const scaleX = canvas.width / 640;
            const scaleY = canvas.height / 480;
            const scale = Math.max(scaleX, scaleY);
            const offsetX = (canvas.width - 640 * scale) / 2;
            const offsetY = (canvas.height - 480 * scale) / 2;

            const mapCoord = (p: any) => {
              // Ensure we return valid numbers
              return { 
                x: (p.x * scale) + offsetX, 
                y: (p.y * scale) + offsetY 
              };
            };
            
            // Draw skeletal connections
            const connections = [
              [0, 1], [1, 2], [2, 3], [3, 4], // Thumb
              [0, 5], [5, 6], [6, 7], [7, 8], // Index finger
              [5, 9], [9, 10], [10, 11], [11, 12], // Middle finger
              [9, 13], [13, 14], [14, 15], [15, 16], // Ring finger
              [13, 17], [0, 17], [17, 18], [18, 19], [19, 20] // Pinky & Palm
            ];

            ctx.strokeStyle = '#22d3ee'; // cyan-400
            ctx.globalAlpha = 0.6 + intensity * 0.4;
            
            connections.forEach(([i, j]) => {
              if (keypoints[i] && keypoints[j]) {
                const p1 = mapCoord(keypoints[i]);
                const p2 = mapCoord(keypoints[j]);
                ctx.beginPath();
                ctx.moveTo(p1.x, p1.y);
                ctx.lineTo(p2.x, p2.y);
                ctx.stroke();

                // Add random particles along the skeleton
                if (Math.random() > 0.95 && !isClimaxRef.current) {
                  spawnParticle((p1.x + p2.x) / 2, (p1.y + p2.y) / 2, 'gesture', baseWaveColor);
                }
              }
            });

            // Draw joints
            ctx.fillStyle = '#f472b6'; // pink-400
            keypoints.forEach((point: any) => {
              const p = mapCoord(point);
              ctx.beginPath();
              ctx.arc(p.x, p.y, 4 + audioVolume * 10, 0, 2 * Math.PI);
              ctx.fill();
            });
          }
        });
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1.0;
      }

      const particles = particlesRef.current;
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        if (p.type !== 'text') {
            particles.splice(i, 1);
            continue;
        }

        if (isClimaxRef.current) {
            const dx = canvas.width/2 - p.x;
            const dy = canvas.height/2 - p.y;
            const dist = Math.sqrt(dx*dx + dy*dy);
            p.vx += (dx / dist) * 0.5;
            p.vy += (dy / dist) * 0.5;
            p.color = '#ffffff';
        }

        const arousalMultiplier = 1 + emotion.arousal;
        const jitter = (1 - emotion.valence) * (Math.random() - 0.5);

        p.x += (p.vx * (1 + audioVolume * 2) * arousalMultiplier) + jitter;
        p.y += (p.vy * (1 + audioVolume * 2) * arousalMultiplier) + jitter;
        p.vx *= 0.95;
        p.vy *= 0.95;
        p.life -= 1;

        if (p.life <= 0 || p.x < 0 || p.x > canvas.width || p.y < 0 || p.y > canvas.height) {
           particles.splice(i, 1);
           continue;
        }

        ctx.beginPath();
        const lifeRatio = p.life / p.maxLife;
        const wobble = Math.sin(time * 0.005 + p.seed * 100) * (1 - emotion.valence); 
        const sizeMultiplier = Math.max(0.1, 1 + wobble);

        ctx.arc(p.x, p.y, p.size * lifeRatio * (1 + audioVolume) * sizeMultiplier, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        
        ctx.shadowBlur = 10 + emotion.arousal * 20;
        ctx.shadowColor = p.color;
        ctx.fill();
        ctx.shadowBlur = 0; 
      }
      
      ctx.globalCompositeOperation = 'source-over';

      animFrame = requestAnimationFrame(render);
    };

    render();

    const handleMouseMove = (e: MouseEvent) => {
        if (Math.random() > (0.8 - emotion.arousal * 0.5)) { 
            spawnParticle(e.clientX, e.clientY, 'gesture', getEmotionalColor(emotion.valence));
        }
    };
    window.addEventListener('mousemove', handleMouseMove);

    return () => {
      cancelAnimationFrame(animFrame);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', handleMouseMove);
    };
  }, [intensity, emotion, hands]);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-0"
    />
  );
});

EffectsCanvas.displayName = 'EffectsCanvas';

