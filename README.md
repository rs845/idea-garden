# 🌱 Idea Garden

We all have more ideas than we can execute on. Idea Garden is a shared garden where friends **plant ideas as seeds** and **nurture each other's ideas** until they grow.

Plants move through the four phases of the creative process from Rick Rubin's *The Creative Act: A Way of Being*:

| Phase | Care points | |
|---|---|---|
| 🌰 Seed | 0 | Just planted |
| 🧪 Experimentation | 3 | Playing with directions |
| 🛠️ Crafting | 10 | Building and shaping |
| 🌸 Completion | 20 | Ready to share |

Ways to care for a plant:
- 💧 **Water** (+1): a quick "I like this". Once a day per person per plant.
- 💬 **Comment** (+2): cheer it on, ask a question, build on it.
- 🧪 **Log an experiment** (+4): a tiny real-world test and what happened.

Plants that go 4 days without care get thirsty and droop. 🥺

Tap **🪐 Space view** to float the whole garden in zero gravity: drag to spin it in 3D, scroll or pinch to zoom. Link straight to it with `?view=space`.

## Tech (deliberately tiny)

No build step, no framework. Plain HTML, CSS and JavaScript modules.

```
index.html        page shell
styles.css        all the cute
js/app.js         UI: garden, plant/seed modals, care actions
js/plant.js       draws the potted plant SVG for each phase
js/space.js       the 3D zero-gravity view (CSS 3D, no WebGL)
js/growth.js      game rules: points, phases, thirst  ← easiest place to tinker
js/store.js       data: Supabase (shared) or localStorage (local mode)
js/config.js      Supabase URL + publishable key
supabase/schema.sql  database tables + security rules
```

Data lives in [Supabase](https://supabase.com) (free tier). Live updates mean you see friends watering in real time. Pushing to `main` deploys to GitHub Pages automatically.

## Run it locally

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

That talks to the shared garden. To tinker without touching real data, blank out the values in `js/config.js` and the app runs in **local mode** (saved only in your browser).

## Contributing

1. Ask Rachel to add you as a collaborator (or fork the repo).
2. Make a branch, change stuff, open a pull request.
3. Merged to `main` = live within a minute or two.

Ideas for what to build next live in [Issues](../../issues). Plant some there too. 🌷

## Notes on safety

Sign-in is just a name, so anyone with the link can plant and water. The database only allows reading and adding, never editing or deleting from the app. Clean up in the Supabase dashboard if needed.
