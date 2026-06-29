/**
 * Type declarations for shared/keyLineMatch.js
 */

export function tokenize(s: string): string[];

export function matchKeyLine(
  reply: string,
  keyLine: string,
  threshold?: number
): { hit: boolean; score: number; exact: boolean; sentence: string };

export function matchAnyKeyLine(
  reply: string,
  keyLines: string[],
  threshold?: number
): { hit: boolean; score: number; exact: boolean; sentence: string; keyLine: string };

export function matchesKeywordBounded(text: string, keyword: string): boolean;

export function matchesAnyKeyword(text: string, keywords: string[]): string | null;
