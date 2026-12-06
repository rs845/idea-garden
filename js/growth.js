// Game rules: how much each kind of care grows a plant, and the stages.
// Tweak freely! Everything visual reads from here.

export const CARE = {
  water:      { points: 1, emoji: '💧', label: 'Water',      verb: 'watered' },
  comment:    { points: 2, emoji: '💬', label: 'Comment',    verb: 'left a thought' },
  experiment: { points: 4, emoji: '🧪', label: 'Experiment', verb: 'ran an experiment' },
};

// The four phases of the creative process from Rick Rubin's "The Creative Act".
// `visual` picks which plant drawing to show (see plant.js: 0 seed … 4 full bloom).
export const STAGES = [
  { name: 'Seed',            at: 0,  visual: 0, blurb: 'A seed is a possibility. Collect it, give it some light, see if it wants to grow.' },
  { name: 'Experimentation', at: 3,  visual: 1, blurb: 'Play! Try things without judging them. Which directions make it come alive?' },
  { name: 'Crafting',        at: 10, visual: 2, blurb: 'A direction emerged. Now it is about building and shaping it with care.' },
  { name: 'Completion',      at: 20, visual: 4, blurb: 'Complete and ready to share with the world. 🌸' },
];

export const THIRSTY_AFTER_DAYS = 4;

export function growthOf(seed) {
  const points = seed.nurtures.reduce((sum, n) => sum + (CARE[n.kind]?.points ?? 0), 0);
  let stage = 0;
  STAGES.forEach((s, i) => { if (points >= s.at) stage = i; });
  const next = STAGES[stage + 1];
  const progress = next ? (points - STAGES[stage].at) / (next.at - STAGES[stage].at) : 1;
  const lastCare = seed.nurtures.at(-1)?.created_at ?? seed.created_at;
  const daysSinceCare = (Date.now() - new Date(lastCare).getTime()) / 86400000;
  return {
    points,
    stage,
    stageInfo: STAGES[stage],
    next,
    progress,
    toNext: next ? next.at - points : 0,
    thirsty: daysSinceCare >= THIRSTY_AFTER_DAYS,
  };
}

// One watering per person per plant per day keeps it meaningful.
export function wateredToday(seed, name) {
  const today = new Date().toDateString();
  return seed.nurtures.some(
    (n) => n.kind === 'water' && n.author === name && new Date(n.created_at).toDateString() === today,
  );
}
