export interface StarterDeckTemplate {
  id: string;
  name: string;
  description: string;
  color: string;
  cards: Array<{ front: string; back: string; tags: string[] }>;
}

export const STARTER_DECKS: StarterDeckTemplate[] = [
  {
    id: 'filipino-heritage',
    name: 'Philippine History & Culture',
    description: 'Key milestones, literature, and classic Filipino vocabulary (with cloze cards).',
    color: '#1B6B52',
    cards: [
      {
        front: 'Who wrote *Noli Me Tángere* and *El Filibusterismo*?',
        back: '**Dr. José Rizal** — published in 1887 (Berlin) and 1891 (Ghent).',
        tags: ['history', 'literature'],
      },
      {
        front: 'The secret society founded by Andrés Bonifacio in 1892 was the {{Katipunan}} (KKK).',
        back: '*Kataastaasan, Kagalanggalangang Katipunan ng mga Anak ng Bayan*.',
        tags: ['history', 'cloze'],
      },
      {
        front: 'When was Philippine Independence proclaimed in Kawit, Cavite?',
        back: '**June 12, 1898**, led by General Emilio Aguinaldo.',
        tags: ['history'],
      },
      {
        front: 'What does the classic Tagalog word **dunong** mean?',
        back: 'Deep knowledge, wisdom, or learning.',
        tags: ['vocabulary', 'tagalog'],
      },
      {
        front: 'What does the classic Tagalog word **sikhay** mean?',
        back: 'Diligence, perseverance, and steady effort.',
        tags: ['vocabulary', 'tagalog'],
      },
      {
        front: 'What ancient pre-colonial Philippine script is still celebrated today?',
        back: '**Baybayin** — an abugida writing system used across Luzon before Spanish colonization.',
        tags: ['culture', 'writing'],
      },
      {
        front: 'The 1986 peaceful revolution along Epifanio de los Santos Avenue is called the {{EDSA People Power Revolution}}.',
        back: 'Took place February 22–25, 1986, restoring democracy in the Philippines.',
        tags: ['history', 'cloze'],
      },
      {
        front: 'What does the classic Tagalog word **lirip** (ᜎᜒᜇᜒᜉ᜔) mean?',
        back: 'Deep understanding, contemplation, or grasping the true depth of an idea.',
        tags: ['vocabulary', 'tagalog'],
      },
    ],
  },
  {
    id: 'web-engineering',
    name: 'Full-Stack Web Fundamentals',
    description: 'Algorithms, HTTP, React, and PostgreSQL concepts formatted with Markdown & code.',
    color: '#2563EB',
    cards: [
      {
        front: 'What is the time complexity of **binary search** on a sorted array?',
        back: '`O(log n)` — each step halves the remaining search space.',
        tags: ['algorithms', 'big-o'],
      },
      {
        front: 'Why store JWTs in `HttpOnly` cookies instead of `localStorage`?',
        back: '- `HttpOnly` cookies cannot be read by JavaScript (`document.cookie`), mitigating **XSS** token theft.\n- Pair with `SameSite=Lax` and `Secure` for CSRF/transport defense.',
        tags: ['security', 'auth'],
      },
      {
        front: 'In PostgreSQL, why should you explicitly index {{foreign key}} columns?',
        back: 'PostgreSQL does **not** automatically create indexes on FK columns — indexing them prevents full table scans during `JOIN`s and parent `DELETE` cascades.',
        tags: ['postgres', 'cloze'],
      },
      {
        front: 'What does HTTP status `409 Conflict` indicate?',
        back: 'The request conflicts with the current state of the resource (for example, registering an email that already exists).',
        tags: ['http', 'api'],
      },
      {
        front: 'Why use timestamp subtraction (`endTime - Date.now()`) for a Pomodoro timer?',
        back: 'Browsers throttle `setInterval` in background tabs. Computing remaining time from a target timestamp keeps the countdown **drift-free**.',
        tags: ['frontend', 'javascript'],
      },
      {
        front: 'What does `min-w-0` fix on a Flexbox child (`flex-1 min-w-0`)?',
        back: 'Overrides Flexbox default `min-width: auto` so wide children (like scroll containers or long text) shrink inside the viewport instead of causing horizontal overflow.',
        tags: ['css', 'layout'],
      },
      {
        front: 'What are the 4 core properties of ACID transactions?\n```sql\nBEGIN; ... COMMIT;\n```',
        back: '- **Atomicity** — all or nothing\n- **Consistency** — valid state transitions\n- **Isolation** — concurrent safety\n- **Durability** — persisted after commit',
        tags: ['postgres', 'databases'],
      },
      {
        front: 'In the SM-2 algorithm, what is the minimum floor for a card’s ease factor?',
        back: '`1.3` — prevents repeatedly missed cards from collapsing to infinitely short intervals.',
        tags: ['algorithms', 'sm2'],
      },
    ],
  },
];
