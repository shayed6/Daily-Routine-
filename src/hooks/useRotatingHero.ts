import { useCallback, useEffect, useState } from 'react';
import { HERO_SCENES } from '../types/app';

const HERO_IDX_KEY = 'myday_hero_scene_idx_v1';
const ROTATION_MS = 9000;

export function useRotatingHero() {
  const [sceneIndex, setSceneIndex] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(HERO_IDX_KEY));
      if (Number.isInteger(saved) && saved >= 0 && saved < HERO_SCENES.length) {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return 0;
  });

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSceneIndex((prev) => {
        const next = (prev + 1) % HERO_SCENES.length;
        try {
          localStorage.setItem(HERO_IDX_KEY, String(next));
        } catch {
          // Ignore storage errors
        }
        return next;
      });
    }, ROTATION_MS);
    return () => window.clearInterval(timer);
  }, []);

  const selectScene = useCallback((index: number) => {
    const safe = ((index % HERO_SCENES.length) + HERO_SCENES.length) % HERO_SCENES.length;
    setSceneIndex(safe);
    try {
      localStorage.setItem(HERO_IDX_KEY, String(safe));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const nextScene = useCallback(() => {
    setSceneIndex((prev) => {
      const next = (prev + 1) % HERO_SCENES.length;
      try {
        localStorage.setItem(HERO_IDX_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  return {
    sceneIndex,
    currentScene: HERO_SCENES[sceneIndex] ?? HERO_SCENES[0],
    nextScene,
    selectScene,
  };
}
