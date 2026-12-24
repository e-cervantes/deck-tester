import type { BotLevel } from '../ai';
import { readFileSync } from 'node:fs';
import { parentPort, workerData } from 'node:worker_threads';
import type { CardLibrary, DeckEntry } from '../data/library';
import { playPod, podFromData, syntheticPod } from './pod';

interface Job {
  ids: string[] | null;
  levels: BotLevel[];
  seed: number;
  from: number;
  to: number;
  dataDir: string;
  maxTurns: number;
}

const job = workerData as Job;
const pod =
  job.ids === null
    ? syntheticPod(job.levels)
    : podFromData(
        job.ids,
        job.levels,
        JSON.parse(readFileSync(`${job.dataDir}/cards.json`, 'utf8')) as CardLibrary,
        JSON.parse(readFileSync(`${job.dataDir}/decks.json`, 'utf8')) as DeckEntry[],
      );
parentPort?.postMessage(playPod(pod, job.seed, job.from, job.to, job.maxTurns));
