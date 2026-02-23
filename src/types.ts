/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface Point {
  x: number;
  y: number;
}

export interface Entity {
  id: string;
  pos: Point;
}

export interface EnemyRocket extends Entity {
  target: Point;
  speed: number;
  angle: number;
  isDead: boolean;
}

export interface PlayerMissile extends Entity {
  target: Point;
  speed: number;
  startPos: Point;
  isDead: boolean;
}

export interface Explosion extends Entity {
  radius: number;
  maxRadius: number;
  growthRate: number;
  isExpanding: boolean;
  isDead: boolean;
}

export interface City extends Entity {
  isDestroyed: boolean;
}

export interface Battery extends Entity {
  isDestroyed: boolean;
  ammo: number;
  maxAmmo: number;
}

export type GameStatus = 'START' | 'PLAYING' | 'WON' | 'LOST';

export interface GameState {
  score: number;
  status: GameStatus;
  enemies: EnemyRocket[];
  missiles: PlayerMissile[];
  explosions: Explosion[];
  cities: City[];
  batteries: Battery[];
}
