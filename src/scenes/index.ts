import { countryside } from './countryside';
import { night } from './night';
import { toybox } from './toybox';
import type { Scene, SceneId } from './types';

export type { Prop, Scene, SceneId } from './types';
export const SCENES: Record<SceneId, Scene> = { countryside, toybox, night };
