import { createContext } from 'svelte';
import type { CardDef } from '../engine';

// Inspect only what the tile displays. Opponents' face-down cards use a placeholder.
export const [getInspector, setInspector] = createContext<(card: CardDef) => void>();
