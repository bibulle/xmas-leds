// Journal of what happened to the tree (#100), kept by the server for 24 hours

export type LedEventKind = 'server' | 'online' | 'offline' | 'restart' | 'send' | 'power' | 'mode' | 'restore';

export interface LedEvent {
  time: string; // ISO date
  kind: LedEventKind;
  text: string; // in French
  ok?: boolean; // false: something failed
}

export const EVENTS_MAX_AGE_MS = 24 * 3600 * 1000;
export const EVENTS_MAX = 300;
