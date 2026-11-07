import { WardrobeItem } from '../data/mock';
import { LookVoteKind } from '../domain/lookTaste';

/**
 * A word about a look for the ideas' order. The thumbs are gone: the heart that saves a look says 'like', ✕ puts it aside
 * («не сейчас»); dislikes given before still count (domain/lookTaste). null takes the word back.
 */
export type VoteHandler = (selection: WardrobeItem[], vote: LookVoteKind | null) => void;
