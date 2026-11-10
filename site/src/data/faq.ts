/** One question of a FAQ list (components/FaqList.astro). */
export interface FaqItem {
  q: string;
  a: string;
  /** Optional chips above the answer (e.g. what can be tried on), with a label for the list. */
  list?: string[];
  listLabel?: string;
  link?: { href: string; label: string };
}
