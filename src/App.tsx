/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Shield, Target, Trophy, RotateCcw, Zap, AlertTriangle } from 'lucide-react';
import { 
  Point, 
  EnemyRocket, 
  PlayerMissile, 
  Explosion, 
  City, 
  Battery, 
  GameStatus 
} from './types';

// Constants
const TARGET_SCORE = 1000;
const POINTS_PER_KILL = 20;
const CANVAS_WIDTH = 800;
const CANVAS_HEIGHT = 600;

const BATTERY_AMMO = [20, 40, 20]; // Left, Middle, Right

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<GameStatus>('START');
  const [score, setScore] = useState(0);
  const [ammo, setAmmo] = useState<number[]>([...BATTERY_AMMO]);
  const [lang, setLang] = useState<'zh' | 'en'>('zh');

  // Game state refs for the loop
  const stateRef = useRef({
    enemies: [] as EnemyRocket[],
    missiles: [] as PlayerMissile[],
    explosions: [] as Explosion[],
    cities: [] as City[],
    batteries: [] as Battery[],
    lastEnemySpawn: 0,
    spawnRate: 2000, // ms
    frameCount: 0,
  });

  const t = {
    zh: {
      title: 'Tina新星防御',
      start: '开始游戏',
      win: '恭喜！你成功保卫了地球',
      lose: '防线溃败，城市已成废墟',
      retry: '再玩一次',
      score: '得分',
      target: '目标',
      ammo: '弹药',
      howToPlay: '点击屏幕发射拦截导弹。预判敌方火箭轨迹，利用爆炸范围摧毁它们。',
    },
    en: {
      title: 'Tina Nova Defense',
      start: 'Start Game',
      win: 'Victory! Earth is Saved',
      lose: 'Defeat! The Defense has Fallen',
      retry: 'Play Again',
      score: 'Score',
      target: 'Target',
      ammo: 'Ammo',
      howToPlay: 'Click to fire interceptors. Predict rocket paths and use AoE explosions to destroy them.',
    }
  }[lang];

  const initGame = useCallback(() => {
    const cities: City[] = [];
    const citySpacing = CANVAS_WIDTH / 8;
    // 6 cities
    for (let i = 0; i < 6; i++) {
      const x = (i < 3 ? i + 1 : i + 2) * citySpacing;
      cities.push({
        id: `city-${i}`,
        pos: { x, y: CANVAS_HEIGHT - 30 },
        isDestroyed: false,
      });
    }

    const batteries: Battery[] = [
      { id: 'bat-0', pos: { x: 40, y: CANVAS_HEIGHT - 40 }, isDestroyed: false, ammo: BATTERY_AMMO[0], maxAmmo: BATTERY_AMMO[0] },
      { id: 'bat-1', pos: { x: CANVAS_WIDTH / 2, y: CANVAS_HEIGHT - 40 }, isDestroyed: false, ammo: BATTERY_AMMO[1], maxAmmo: BATTERY_AMMO[1] },
      { id: 'bat-2', pos: { x: CANVAS_WIDTH - 40, y: CANVAS_HEIGHT - 40 }, isDestroyed: false, ammo: BATTERY_AMMO[2], maxAmmo: BATTERY_AMMO[2] },
    ];

    stateRef.current = {
      enemies: [],
      missiles: [],
      explosions: [],
      cities,
      batteries,
      lastEnemySpawn: 0,
      spawnRate: 2000,
      frameCount: 0,
    };
    setScore(0);
    setAmmo([...BATTERY_AMMO]);
    setStatus('PLAYING');
  }, []);

  const handleCanvasClick = (e: React.MouseEvent | React.TouchEvent) => {
    if (status !== 'PLAYING') return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    let clientX, clientY;

    if ('touches' in e) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = (e as React.MouseEvent).clientX;
      clientY = (e as React.MouseEvent).clientY;
    }

    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const targetX = (clientX - rect.left) * scaleX;
    const targetY = (clientY - rect.top) * scaleY;

    // Find best battery to fire from
    let bestBatteryIdx = -1;
    let minDist = Infinity;

    stateRef.current.batteries.forEach((bat, idx) => {
      if (!bat.isDestroyed && bat.ammo > 0) {
        const d = Math.sqrt(Math.pow(bat.pos.x - targetX, 2) + Math.pow(bat.pos.y - targetY, 2));
        if (d < minDist) {
          minDist = d;
          bestBatteryIdx = idx;
        }
      }
    });

    if (bestBatteryIdx !== -1) {
      const bat = stateRef.current.batteries[bestBatteryIdx];
      bat.ammo -= 1;
      
      // Update UI ammo
      setAmmo(prev => {
        const next = [...prev];
        next[bestBatteryIdx] = bat.ammo;
        return next;
      });

      stateRef.current.missiles.push({
        id: `missile-${Date.now()}`,
        pos: { ...bat.pos },
        startPos: { ...bat.pos },
        target: { x: targetX, y: targetY },
        speed: 5,
        isDead: false,
      });
    }
  };

  useEffect(() => {
    if (status !== 'PLAYING') return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;

    const loop = (time: number) => {
      stateRef.current.frameCount++;
      
      // 1. Update State
      update(time);
      
      // 2. Render
      render(ctx);

      animationFrameId = requestAnimationFrame(loop);
    };

    const update = (time: number) => {
      const state = stateRef.current;

      // Spawn enemies
      if (time - state.lastEnemySpawn > state.spawnRate) {
        const targets = [...state.cities.filter(c => !c.isDestroyed), ...state.batteries.filter(b => !b.isDestroyed)];
        if (targets.length > 0) {
          const target = targets[Math.floor(Math.random() * targets.length)];
          const startX = Math.random() * CANVAS_WIDTH;
          const angle = Math.atan2(target.pos.y, target.pos.x - startX);
          
          state.enemies.push({
            id: `enemy-${Date.now()}`,
            pos: { x: startX, y: 0 },
            target: { ...target.pos },
            speed: 0.8 + (score / 500), // Speed up as score increases
            angle,
            isDead: false,
          });
        }
        state.lastEnemySpawn = time;
        // Gradually increase spawn rate
        state.spawnRate = Math.max(800, 2000 - (score / 2));
      }

      // Update enemies
      state.enemies.forEach(enemy => {
        enemy.pos.x += Math.cos(enemy.angle) * enemy.speed;
        enemy.pos.y += Math.sin(enemy.angle) * enemy.speed;

        // Check if hit target
        const dist = Math.sqrt(Math.pow(enemy.pos.x - enemy.target.x, 2) + Math.pow(enemy.pos.y - enemy.target.y, 2));
        if (dist < 5) {
          enemy.isDead = true;
          // Damage target
          const city = state.cities.find(c => c.pos.x === enemy.target.x && c.pos.y === enemy.target.y);
          if (city) city.isDestroyed = true;
          const battery = state.batteries.find(b => b.pos.x === enemy.target.x && b.pos.y === enemy.target.y);
          if (battery) {
            battery.isDestroyed = true;
            battery.ammo = 0;
            setAmmo(prev => {
              const next = [...prev];
              const idx = state.batteries.indexOf(battery);
              next[idx] = 0;
              return next;
            });
          }
          // Create impact explosion
          state.explosions.push({
            id: `exp-impact-${Date.now()}`,
            pos: { ...enemy.pos },
            radius: 0,
            maxRadius: 30,
            growthRate: 1,
            isExpanding: true,
            isDead: false,
          });
        }
      });

      // Update missiles
      state.missiles.forEach(m => {
        const dx = m.target.x - m.pos.x;
        const dy = m.target.y - m.pos.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        
        if (dist < m.speed) {
          m.isDead = true;
          // Create explosion
          state.explosions.push({
            id: `exp-${Date.now()}`,
            pos: { ...m.target },
            radius: 0,
            maxRadius: 45,
            growthRate: 1.5,
            isExpanding: true,
            isDead: false,
          });
        } else {
          const angle = Math.atan2(dy, dx);
          m.pos.x += Math.cos(angle) * m.speed;
          m.pos.y += Math.sin(angle) * m.speed;
        }
      });

      // Update explosions
      state.explosions.forEach(exp => {
        if (exp.isExpanding) {
          exp.radius += exp.growthRate;
          if (exp.radius >= exp.maxRadius) {
            exp.isExpanding = false;
          }
        } else {
          exp.radius -= exp.growthRate * 0.5;
          if (exp.radius <= 0) {
            exp.isDead = true;
          }
        }

        // Check collision with enemies
        state.enemies.forEach(enemy => {
          if (!enemy.isDead) {
            const d = Math.sqrt(Math.pow(enemy.pos.x - exp.pos.x, 2) + Math.pow(enemy.pos.y - exp.pos.y, 2));
            if (d < exp.radius) {
              enemy.isDead = true;
              setScore(s => {
                const newScore = s + POINTS_PER_KILL;
                if (newScore >= TARGET_SCORE) setStatus('WON');
                return newScore;
              });
            }
          }
        });
      });

      // Cleanup
      state.enemies = state.enemies.filter(e => !e.isDead);
      state.missiles = state.missiles.filter(m => !m.isDead);
      state.explosions = state.explosions.filter(e => !e.isDead);

      // Check game over
      if (state.batteries.every(b => b.isDestroyed)) {
        setStatus('LOST');
      }
    };

    const render = (ctx: CanvasRenderingContext2D) => {
      const state = stateRef.current;
      
      // Clear
      ctx.fillStyle = '#0a0a0a';
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      // Draw ground
      ctx.fillStyle = '#1a1a1a';
      ctx.fillRect(0, CANVAS_HEIGHT - 20, CANVAS_WIDTH, 20);

      // Draw cities
      state.cities.forEach(city => {
        if (!city.isDestroyed) {
          ctx.fillStyle = '#4ade80';
          ctx.fillRect(city.pos.x - 15, city.pos.y - 10, 30, 20);
          // Windows
          ctx.fillStyle = '#000';
          ctx.fillRect(city.pos.x - 10, city.pos.y - 5, 5, 5);
          ctx.fillRect(city.pos.x + 5, city.pos.y - 5, 5, 5);
        } else {
          ctx.fillStyle = '#454545';
          ctx.fillRect(city.pos.x - 15, city.pos.y, 30, 10);
        }
      });

      // Draw batteries
      state.batteries.forEach(bat => {
        if (!bat.isDestroyed) {
          ctx.fillStyle = '#3b82f6';
          ctx.beginPath();
          ctx.arc(bat.pos.x, bat.pos.y, 20, Math.PI, 0);
          ctx.fill();
          // Cannon
          ctx.strokeStyle = '#3b82f6';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(bat.pos.x, bat.pos.y - 10);
          ctx.lineTo(bat.pos.x, bat.pos.y - 25);
          ctx.stroke();
        } else {
          ctx.fillStyle = '#454545';
          ctx.beginPath();
          ctx.arc(bat.pos.x, bat.pos.y + 10, 15, Math.PI, 0);
          ctx.fill();
        }
      });

      // Draw enemies
      state.enemies.forEach(enemy => {
        ctx.strokeStyle = '#f87171';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(enemy.pos.x, enemy.pos.y);
        ctx.lineTo(enemy.pos.x - Math.cos(enemy.angle) * 10, enemy.pos.y - Math.sin(enemy.angle) * 10);
        ctx.stroke();
        
        // Trail
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.3)';
        ctx.beginPath();
        ctx.moveTo(enemy.pos.x, enemy.pos.y);
        ctx.lineTo(enemy.pos.x - Math.cos(enemy.angle) * 100, enemy.pos.y - Math.sin(enemy.angle) * 100);
        ctx.stroke();
      });

      // Draw missiles
      state.missiles.forEach(m => {
        ctx.strokeStyle = '#60a5fa';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(m.startPos.x, m.startPos.y);
        ctx.lineTo(m.pos.x, m.pos.y);
        ctx.stroke();
        
        // Target X
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1;
        const size = 5;
        ctx.beginPath();
        ctx.moveTo(m.target.x - size, m.target.y - size);
        ctx.lineTo(m.target.x + size, m.target.y + size);
        ctx.moveTo(m.target.x + size, m.target.y - size);
        ctx.lineTo(m.target.x - size, m.target.y + size);
        ctx.stroke();
      });

      // Draw explosions
      state.explosions.forEach(exp => {
        const gradient = ctx.createRadialGradient(exp.pos.x, exp.pos.y, 0, exp.pos.x, exp.pos.y, exp.radius);
        gradient.addColorStop(0, '#fff');
        gradient.addColorStop(0.3, '#fbbf24');
        gradient.addColorStop(1, 'rgba(239, 68, 68, 0)');
        
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(exp.pos.x, exp.pos.y, exp.radius, 0, Math.PI * 2);
        ctx.fill();
      });
    };

    animationFrameId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animationFrameId);
  }, [status, score]);

  return (
    <div className="min-h-screen bg-[#050505] text-white font-mono flex flex-col items-center justify-center p-4 overflow-hidden">
      {/* Header / HUD */}
      <div className="w-full max-w-4xl flex flex-col md:flex-row items-center justify-between mb-4 gap-4">
        <div className="flex items-center gap-4">
          <h1 className="text-2xl font-bold tracking-tighter text-blue-500 uppercase italic">
            {t.title}
          </h1>
          <button 
            onClick={() => setLang(l => l === 'zh' ? 'en' : 'zh')}
            className="px-2 py-1 border border-white/20 rounded text-xs hover:bg-white/10 transition-colors"
          >
            {lang === 'zh' ? 'EN' : '中文'}
          </button>
        </div>

        <div className="flex items-center gap-8 bg-[#111] border border-white/10 px-6 py-2 rounded-xl">
          <div className="flex flex-col items-center">
            <span className="text-[10px] uppercase opacity-50">{t.score}</span>
            <span className="text-xl font-bold text-emerald-400">{score.toString().padStart(4, '0')}</span>
          </div>
          <div className="h-8 w-px bg-white/10" />
          <div className="flex flex-col items-center">
            <span className="text-[10px] uppercase opacity-50">{t.target}</span>
            <span className="text-xl font-bold text-blue-400">{TARGET_SCORE}</span>
          </div>
        </div>
      </div>

      {/* Main Game Area */}
      <div className="relative group">
        <canvas
          ref={canvasRef}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          onClick={handleCanvasClick}
          onTouchStart={handleCanvasClick}
          className="bg-black rounded-lg shadow-2xl border border-white/10 cursor-crosshair w-full max-w-[800px] aspect-[4/3] touch-none"
        />

        {/* Ammo HUD - Overlaying Canvas */}
        <div className="absolute bottom-8 left-0 right-0 px-8 flex justify-between pointer-events-none">
          {ammo.map((count, i) => (
            <div key={i} className="flex flex-col items-center bg-black/60 backdrop-blur-sm p-2 rounded-lg border border-white/5">
              <span className="text-[10px] uppercase opacity-70 mb-1">{t.ammo}</span>
              <div className="flex gap-0.5 max-w-[60px] flex-wrap justify-center">
                {Array.from({ length: Math.min(count, 20) }).map((_, j) => (
                  <div key={j} className="w-1 h-3 bg-blue-500 rounded-full" />
                ))}
                {count > 20 && <span className="text-[10px] ml-1">+{count - 20}</span>}
              </div>
              <span className="text-xs font-bold mt-1">{count}</span>
            </div>
          ))}
        </div>

        {/* Overlays */}
        <AnimatePresence>
          {status !== 'PLAYING' && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/80 backdrop-blur-md flex flex-col items-center justify-center p-8 text-center rounded-lg"
            >
              {status === 'START' && (
                <motion.div 
                  initial={{ y: 20 }}
                  animate={{ y: 0 }}
                  className="space-y-8 max-w-md"
                >
                  <div className="space-y-2">
                    <h2 className="text-5xl font-black italic tracking-tighter uppercase text-blue-500">
                      {t.title}
                    </h2>
                    <p className="text-sm text-white/60 leading-relaxed">
                      {t.howToPlay}
                    </p>
                  </div>
                  <button 
                    onClick={initGame}
                    className="group relative px-12 py-4 bg-blue-600 hover:bg-blue-500 transition-all rounded-full font-bold text-lg flex items-center gap-3 mx-auto overflow-hidden"
                  >
                    <Zap className="w-5 h-5 fill-current" />
                    {t.start}
                    <div className="absolute inset-0 bg-white/20 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-500 skew-x-12" />
                  </button>
                </motion.div>
              )}

              {status === 'WON' && (
                <motion.div 
                  initial={{ scale: 0.9 }}
                  animate={{ scale: 1 }}
                  className="space-y-6"
                >
                  <Trophy className="w-20 h-20 text-yellow-400 mx-auto animate-bounce" />
                  <div className="space-y-2">
                    <h2 className="text-4xl font-bold text-emerald-400 uppercase italic">{t.win}</h2>
                    <p className="text-xl opacity-70">{t.score}: {score}</p>
                  </div>
                  <button 
                    onClick={initGame}
                    className="px-10 py-4 bg-emerald-600 hover:bg-emerald-500 rounded-full font-bold flex items-center gap-2 mx-auto"
                  >
                    <RotateCcw className="w-5 h-5" />
                    {t.retry}
                  </button>
                </motion.div>
              )}

              {status === 'LOST' && (
                <motion.div 
                  initial={{ scale: 0.9 }}
                  animate={{ scale: 1 }}
                  className="space-y-6"
                >
                  <AlertTriangle className="w-20 h-20 text-red-500 mx-auto animate-pulse" />
                  <div className="space-y-2">
                    <h2 className="text-4xl font-bold text-red-500 uppercase italic">{t.lose}</h2>
                    <p className="text-xl opacity-70">{t.score}: {score}</p>
                  </div>
                  <button 
                    onClick={initGame}
                    className="px-10 py-4 bg-red-600 hover:bg-red-500 rounded-full font-bold flex items-center gap-2 mx-auto"
                  >
                    <RotateCcw className="w-5 h-5" />
                    {t.retry}
                  </button>
                </motion.div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Footer Info */}
      <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-8 w-full max-w-4xl text-center md:text-left">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-blue-400 mb-1 justify-center md:justify-start">
            <Shield className="w-4 h-4" />
            <span className="text-xs font-bold uppercase tracking-widest">Defense Protocol</span>
          </div>
          <p className="text-[10px] text-white/40 uppercase leading-relaxed">
            Protect the 6 civilian sectors. Batteries are your only line of defense. Once a sector is lost, it remains lost.
          </p>
        </div>
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-emerald-400 mb-1 justify-center md:justify-start">
            <Target className="w-4 h-4" />
            <span className="text-xs font-bold uppercase tracking-widest">Tactical Guidance</span>
          </div>
          <p className="text-[10px] text-white/40 uppercase leading-relaxed">
            Interceptors take time to travel. Aim for the predicted impact point. Explosions destroy everything in their radius.
          </p>
        </div>
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-yellow-400 mb-1 justify-center md:justify-start">
            <Zap className="w-4 h-4" />
            <span className="text-xs font-bold uppercase tracking-widest">Resource Intel</span>
          </div>
          <p className="text-[10px] text-white/40 uppercase leading-relaxed">
            Central battery holds double capacity. Use side batteries for flanking maneuvers. Ammo is finite per engagement.
          </p>
        </div>
      </div>
    </div>
  );
}
