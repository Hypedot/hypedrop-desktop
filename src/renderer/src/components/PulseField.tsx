import React, { useEffect, useRef } from 'react';
import { motionAllowed, notePress, onPulse, pulse, WAVE_SPEED, type Pulse, type Tone } from '../lib/pulse';
import { playTap } from '../utils/gameSounds';

const GRID = 26;
const COLORS: Record<Tone, string> = { beam: '142,163,255', signal: '255,96,112', gold: '255,203,102' };
const PRESSABLE = 'button, a[href], [role="switch"], summary, label:has(input[type="checkbox"])';

type Wave = Pulse & { born: number };
type Spark = { x: number; y: number; vx: number; vy: number; born: number; life: number; tone: Tone };

/**
 * A field of points behind the app, dark until a wave of light runs through it.
 * It draws only while something is moving, so it costs nothing during a game.
 */
export default function PulseField({ quiet }: { quiet: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const echoRef = useRef<HTMLDivElement>(null);
  const quietRef = useRef(quiet);
  quietRef.current = quiet;

  useEffect(() => {
    const canvas = canvasRef.current!;
    const context = canvas.getContext('2d')!;
    let waves: Wave[] = [];
    let sparks: Spark[] = [];
    let frame = 0;

    const draw = (now: number) => {
      const { width, height } = canvas;
      context.clearRect(0, 0, width, height);
      waves = waves.filter(wave => (now - wave.born) * WAVE_SPEED < 700 + 1500 * wave.power);
      for (const wave of waves) {
        const radius = Math.max(0, now - wave.born) * WAVE_SPEED;
        const limit = 700 + 1500 * wave.power;
        const band = 90 + 190 * wave.power;
        const strength = Math.min(1, 0.25 + wave.power * 0.75) * (1 - radius / limit);
        const left = Math.max(0, Math.floor((wave.x - radius) / GRID));
        const right = Math.min(Math.ceil(width / GRID), Math.ceil((wave.x + radius) / GRID));
        const top = Math.max(0, Math.floor((wave.y - radius) / GRID));
        const bottom = Math.min(Math.ceil(height / GRID), Math.ceil((wave.y + radius) / GRID));
        // The front itself: a thin bright line with a soft glow around it.
        context.strokeStyle = `rgb(${COLORS[wave.tone]})`;
        for (const [line, alpha] of [[90 * wave.power, 0.07], [34 * wave.power, 0.1], [1.6, 0.55]]) {
          context.globalAlpha = alpha * strength;
          context.lineWidth = line;
          context.beginPath();
          context.arc(wave.x, wave.y, radius, 0, Math.PI * 2);
          context.stroke();
        }
        context.fillStyle = `rgb(${COLORS[wave.tone]})`;
        for (let column = left; column <= right; column++) {
          for (let row = top; row <= bottom; row++) {
            const x = column * GRID, y = row * GRID;
            const dx = x - wave.x, dy = y - wave.y;
            const distance = Math.hypot(dx, dy);
            const behind = radius - distance;
            if (behind < 0 || behind > band) continue;
            const glow = Math.pow(1 - behind / band, 1.6) * strength;
            if (glow < 0.02) continue;
            // Points are pushed outwards as the wave passes, then fall back.
            const push = Math.sin((behind / band) * Math.PI) * 9 * wave.power;
            const size = 1.2 + 3.4 * glow;
            context.globalAlpha = Math.min(1, glow * 1.15);
            context.fillRect(x + (dx / (distance || 1)) * push - size / 2, y + (dy / (distance || 1)) * push - size / 2, size, size);
          }
        }
      }
      sparks = sparks.filter(spark => now - spark.born < spark.life);
      context.lineCap = 'round';
      for (const spark of sparks) {
        const age = Math.max(0, now - spark.born) / 1000;
        const drag = (1 - Math.exp(-2.6 * age)) / 2.6;
        const x = spark.x + spark.vx * drag, y = spark.y + spark.vy * drag + 160 * age * age;
        const tail = 0.03 * Math.exp(-2 * age);
        const fade = 1 - (now - spark.born) / spark.life;
        context.globalAlpha = Math.max(0, fade);
        context.strokeStyle = `rgb(${COLORS[spark.tone]})`;
        context.lineWidth = 2.4 * fade + 0.6;
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(x - spark.vx * tail, y - spark.vy * tail);
        context.stroke();
      }
      context.globalAlpha = 1;
      frame = waves.length || sparks.length ? requestAnimationFrame(draw) : 0;
      if (!frame) context.clearRect(0, 0, width, height);
    };

    const resize = () => { canvas.width = window.innerWidth; canvas.height = window.innerHeight; };
    resize();
    const stopPulses = onPulse(next => {
      const born = performance.now();
      waves = [...waves.slice(-5), { ...next, born }];
      for (let index = 0; index < (next.sparks || 0); index++) {
        const angle = Math.random() * Math.PI * 2, speed = 260 + Math.random() * 900;
        sparks.push({ x: next.x, y: next.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, born, life: 600 + Math.random() * 900, tone: next.tone });
      }
      if (!frame) frame = requestAnimationFrame(draw);
    });

    // The shape of whatever was pressed rings outwards.
    const echo = (target: HTMLElement) => {
      const rect = target.getBoundingClientRect();
      const layer = echoRef.current;
      if (!layer || rect.width > window.innerWidth * 0.75) return;
      const ring = document.createElement('div');
      const radius = parseFloat(getComputedStyle(target).borderTopLeftRadius) || 8;
      Object.assign(ring.style, {
        position: 'absolute', left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px`,
        borderRadius: `${radius}px`, border: '2px solid #8EA3FF',
        transform: target.matches('[class*="btn-"], .slant') ? `skewX(-${Math.atan(10 / rect.height)}rad)` : ''
      });
      layer.appendChild(ring);
      const grow = 16;
      ring.animate(
        [{ opacity: 0.95, borderWidth: '2px' }, {
          left: `${rect.left - grow}px`, top: `${rect.top - grow}px`, width: `${rect.width + grow * 2}px`, height: `${rect.height + grow * 2}px`,
          borderRadius: `${radius + grow}px`, opacity: 0, borderWidth: '1px'
        }],
        { duration: 460, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'forwards' }
      ).onfinish = () => ring.remove();
      const squeeze = rect.width > 260 ? 0.985 : 0.93;
      target.animate([{ scale: 1 }, { scale: squeeze, offset: 0.25 }, { scale: 1 + (1 - squeeze) * 0.45, offset: 0.62 }, { scale: 1 }], { duration: 300, easing: 'ease-out' });
    };

    const press = (event: Event) => {
      const target = (event.target as Element | null)?.closest?.<HTMLElement>(PRESSABLE);
      const pointer = event as PointerEvent;
      // A click without a pointer came from the keyboard.
      if (event.type === 'click' && (event as MouseEvent).detail !== 0) return;
      if (event.type === 'pointerdown' && pointer.button !== 0) return;
      if (!target || (target as HTMLButtonElement).disabled) return;
      const rect = target.getBoundingClientRect();
      const keyboard = event.type === 'click';
      const x = keyboard ? rect.left + rect.width / 2 : pointer.clientX;
      const y = keyboard ? rect.top + rect.height / 2 : pointer.clientY;
      notePress(x, y);
      if (!motionAllowed()) return;
      if (!quietRef.current) playTap();
      echo(target);
      pulse({ x, y, power: 0.22 });
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointerdown', press, true);
    window.addEventListener('click', press, true);
    return () => {
      stopPulses();
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointerdown', press, true);
      window.removeEventListener('click', press, true);
    };
  }, []);

  return (
    <>
      <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />
      <div ref={echoRef} aria-hidden className="pointer-events-none fixed inset-0 z-[200] overflow-hidden" />
    </>
  );
}
