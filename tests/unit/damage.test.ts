import { describe, expect, it } from 'vitest';
import { damageFrom, damageLevel, MOST_DENTS, noDamage } from '../../src/game/damage';

const LEVEL = { x: 0, y: 0, z: 0, w: 1 };
/** Turned a quarter to the left: the nose points to +X of the world. */
const TURNED = { x: 0, y: Math.SQRT1_2, z: 0, w: Math.SQRT1_2 };
const v = (x: number, z: number, y = 0) => ({ x, y, z });

describe('damage of a crash', () => {
  it('is none in braking, turning and landing', () => {
    const none = noDamage();
    expect(damageFrom(none, v(0, 20), v(0, 19.8), LEVEL)).toBe(none);
    expect(damageFrom(none, v(0, 20, -8), v(0, 20, 1), LEVEL)).toBe(none);
    expect(damageLevel(none)).toBeNull();
  });

  it('marks the front when the car stops against something ahead', () => {
    const hit = damageFrom(noDamage(), v(0, 15), v(0, 3), LEVEL);
    expect(hit.dents).toHaveLength(1);
    expect(hit.dents[0]?.z).toBeCloseTo(1.9);
    expect(hit.front).toBeGreaterThan(0);
    expect(hit.rear).toBe(0);
    expect(damageLevel(hit)).toBe('medium');
  });

  it('knows the side from the way the car faces', () => {
    const ahead = damageFrom(noDamage(), v(12, 0), v(2, 0), TURNED);
    expect(ahead.front).toBeGreaterThan(0);
    // Pushed towards +X: the blow came from the right of a car that faces +Z.
    const right = damageFrom(noDamage(), v(0, 10), v(4, 10), LEVEL);
    expect(right.dents[0]?.x).toBeCloseTo(-0.85);
    expect(right.front + right.rear).toBe(0);
  });

  it('deepens a dent hit again, and keeps a limited number of them', () => {
    let damage = damageFrom(noDamage(), v(0, 8), v(0, 5), LEVEL);
    const first = damage.dents[0]?.depth ?? 0;
    damage = damageFrom(damage, v(0, 8), v(0, 5), LEVEL);
    expect(damage.dents).toHaveLength(1);
    expect(damage.dents[0]?.depth).toBeGreaterThan(first);
    for (let angle = 0; angle < 6.3; angle += 0.5) {
      damage = damageFrom(damage, v(Math.sin(angle) * 6, Math.cos(angle) * 6), v(0, 0), LEVEL);
    }
    expect(damage.dents.length).toBeLessThanOrEqual(MOST_DENTS);
    expect(damageLevel(damage)).toBe('heavy');
  });
});
