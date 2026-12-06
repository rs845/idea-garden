// Data layer. Two backends with the same shape:
//  - Supabase (shared with friends, live updates)
//  - local (localStorage, for hacking on the app without a database)
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

const listeners = new Set();
const notify = () => listeners.forEach((fn) => fn());

function attachNurtures(seeds, nurtures) {
  const bySeed = new Map(seeds.map((s) => [s.id, { ...s, nurtures: [] }]));
  for (const n of nurtures) bySeed.get(n.seed_id)?.nurtures.push(n);
  for (const s of bySeed.values()) s.nurtures.sort((a, b) => a.created_at.localeCompare(b.created_at));
  return [...bySeed.values()].sort((a, b) => a.created_at.localeCompare(b.created_at));
}

// ---------- Supabase backend ----------
async function supabaseBackend() {
  const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  sb.channel('garden')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'seeds' }, notify)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'nurtures' }, notify)
    .subscribe();

  const check = ({ data, error }) => {
    if (error) throw new Error(error.message);
    return data;
  };

  return {
    mode: 'shared',
    async listSeeds() {
      const [seeds, nurtures] = await Promise.all([
        sb.from('seeds').select('*').then(check),
        sb.from('nurtures').select('*').then(check),
      ]);
      return attachNurtures(seeds, nurtures);
    },
    async plantSeed(seed) {
      const row = check(await sb.from('seeds').insert(seed).select().single());
      notify();
      return row;
    },
    async nurture(n) {
      check(await sb.from('nurtures').insert(n));
      notify();
    },
  };
}

// ---------- Local backend ----------
function localBackend() {
  const KEY = 'idea-garden-local-db';
  const load = () => JSON.parse(localStorage.getItem(KEY) || '{"seeds":[],"nurtures":[]}');
  const save = (db) => localStorage.setItem(KEY, JSON.stringify(db));
  const now = () => new Date().toISOString();
  window.addEventListener('storage', (e) => e.key === KEY && notify());

  return {
    mode: 'local',
    async listSeeds() {
      const db = load();
      return attachNurtures(db.seeds, db.nurtures);
    },
    async plantSeed(seed) {
      const db = load();
      const row = { id: crypto.randomUUID(), created_at: now(), ...seed };
      db.seeds.push(row);
      save(db);
      notify();
      return row;
    },
    async nurture(n) {
      const db = load();
      db.nurtures.push({ id: crypto.randomUUID(), created_at: now(), ...n });
      save(db);
      notify();
    },
  };
}

export async function createStore() {
  const backend = SUPABASE_URL && SUPABASE_ANON_KEY ? await supabaseBackend() : localBackend();
  return { ...backend, onChange: (fn) => listeners.add(fn) };
}
