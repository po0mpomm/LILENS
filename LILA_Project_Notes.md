# LILA Player Journey Visualization Tool: Complete Project Notes

Ye file is poori chat ka consolidated record hai: assignment kya hai, data me kya mila, kya decide hua, aur step-by-step kya karna hai.

> **Legend:** ✅ = data se verify kiya hua fact. ⚠️ = mera inference/assumption (ARCHITECTURE.md me assumption ki tarah likhna).

---

## 1. Assignment ek line me (layman)

Ek game ke players ka record sirf numbers me pada hai. Un numbers ko **map ki picture pe dikhana** hai (CCTV footage ki tarah: kaun kahan gaya, kahan ladai hui, kahan log mare, kaunsa area ignore hua), aur phir us se **3 cheezein seekhni hain jo game banane wali team ke kaam aayen**.

**Kaun use karega:** LILA Games ki Level Design team (Level Designers, data scientists nahi). Isliye UX simple aur visual honi chahiye.

**Game:** LILA BLACK, ek extraction shooter (README me "battle-royale style" bhi likha hai). Players loot karte hain, bots/players se ladte hain, aur ek shrinking storm se bachke extract karna hota hai.

---

## 2. Assignment ki requirements

### Must-have (Core)
1. Parquet data load + parse
2. Player journeys sahi minimap pe, world coordinates properly mapped
3. Human vs bot visually alag
4. Event types ke alag markers: kill, death, loot, storm death
5. Filters: map, date, aur/ya match
6. Timeline/playback (match ko time ke saath chalta dekhna)
7. Heatmaps: kill zones, death zones, high-traffic areas
8. Hosted aur shareable link se accessible

### Jo prescribe nahi kiya gaya
Tech stack, design/UX, architecture sab hamari choice. Mockup nahi diya gaya.

### Guidelines
- AI tools allowed hain (Claude, Cursor, ChatGPT, Copilot)
- Quality > quantity: 4 polished features > 10 adhoore
- Data me nuances hain (coordinate mapping, bytes encoding, bot detection, timestamps). Inhe sahi karna test ka hissa hai
- Assumptions document karo, blocked mat raho
- Estimated effort: 10-15 ghante. Deadline: **5 din**

### Evaluation criteria
| Area | Kya dekhenge |
|---|---|
| System design | Sensible architecture, tech stack, data pipeline |
| Attention to detail | Coordinates sahi? Events accurate? Edge cases handled? |
| End-to-end execution | Tool chalta hai? Hosted hai? Bina madad ke use ho sakta hai? |
| Product thinking | Level Designer ke liye useful? Sahi cheezein filterable/interactive? |
| Code quality | Organized, readable, structured |
| Communication | Architecture doc clear? Trade-offs samjhaye? |

---

## 3. Kya submit karna hai

**Sirf ek GitHub repo link.** Doc ya Drive links accept nahi honge. Repo ke andar sab kuch hona chahiye:

1. **Source code + deployed URL**
2. **README.md**: tech stack, setup steps, env vars
3. **ARCHITECTURE.md** (1 page):
   - Kya banaya, kyun
   - Data flow: parquet se screen tak
   - **Coordinate mapping approach** (assignment ke hisaab se sabse tricky part)
   - Assumptions (jahan data ambiguous tha)
   - Major tradeoffs (table chalega)
4. **INSIGHTS.md**: tool se 3 game insights. Har ek me:
   - Data me kya dikha
   - Proof (pattern/stat)
   - Actionable? Kaunse metrics affect honge, kya action lena chahiye
   - Level Designer ko kyun care karna chahiye
5. **Walkthrough**: checklist me "Walkthrough covers all major features" likha hai, par "What to Submit" me explicitly nahi. ⚠️ Assumption: README me screenshots/GIFs ya video link daalo aur note karo.

### Final checklist (assignment ki)
- [ ] Tool live hai hosted URL pe
- [ ] Player paths minimap pe sahi render hote hain
- [ ] Human aur bots visually alag
- [ ] Kill, death, loot, storm events marked
- [ ] Map/date/match filtering kaam karti hai
- [ ] Timeline/playback match progression dikhata hai
- [ ] Heatmaps: kill zones, death zones, traffic
- [ ] Architecture doc me coordinate mapping covered
- [ ] 3 insights evidence ke saath
- [ ] Walkthrough sab major features cover kare

---

## 4. Data package ka overview (✅ verify kiya)

### Zip contents
```
player_data/
├── February_10/   437 files
├── February_11/   293 files
├── February_12/   268 files
├── February_13/   166 files
├── February_14/    79 files   ← partial day
├── minimaps/
│   ├── AmbroseValley_Minimap.png
│   ├── GrandRift_Minimap.png
│   └── Lockdown_Minimap.jpg
├── README.md
└── .DS_Store                  ← junk, ignore karo
```

### Totals
| Metric | Value |
|---|---|
| Files | 1,243 (sab parquet, koi corrupt nahi) |
| Event rows | 89,104 |
| Unique players | 245 humans + 94 bots = 339 |
| Unique matches | 796 |
| Maps | AmbroseValley, GrandRift, Lockdown |

### Per day
| Day | Files | Rows | Matches |
|---|---|---|---|
| Feb 10 | 437 | 33,687 | 285 |
| Feb 11 | 293 | 21,235 | 201 |
| Feb 12 | 268 | 18,429 | 162 |
| Feb 13 | 166 | 11,106 | 112 |
| Feb 14 (partial) | 79 | 4,647 | 37 |

### Per map
| Map | Matches | Rows |
|---|---|---|
| AmbroseValley | 566 | 61,013 |
| Lockdown | 171 | 21,238 |
| GrandRift | 59 | 6,853 |

### Matches per day per map
| Day | Ambrose | GrandRift | Lockdown |
|---|---|---|---|
| Feb 10 | 200 | 24 | 61 |
| Feb 11 | 138 | 13 | 50 |
| Feb 12 | 127 | 9 | 26 |
| Feb 13 | 78 | 5 | 29 |
| Feb 14 | 24 | 8 | 5 |

### File format
- Files `.nakama-0` extension ke saath hain, par andar **Apache Parquet** hai (pandas/pyarrow se khulti hain)
- Filename: `{user_id}_{match_id}.nakama-0`. Ek file = ek player ki ek match me journey
- Missing values: koi nahi

### Schema
| Column | Type | Matlab |
|---|---|---|
| user_id | string | UUID = human, numeric = bot |
| match_id | string | match ID (`.nakama-0` suffix ke saath) |
| map_id | string | AmbroseValley / GrandRift / Lockdown |
| x | float32 | World X |
| y | float32 | **Elevation** (2D plot me use nahi hota) |
| z | float32 | World Z |
| ts | timestamp(ms) | ⚠️ Label ke saath gadbad hai, section 5.1 dekho |
| event | bytes | Event type, decode karna padta hai |

### 8 event types (✅ counts)
| Event | Count | Matlab |
|---|---|---|
| Position | 51,347 | Human ki position sample |
| BotPosition | 21,712 | Bot ki position sample |
| Loot | 12,885 | Item uthaya |
| BotKill | 2,415 | Human ne bot ko mara |
| BotKilled | 700 | Human ko bot ne mara |
| KilledByStorm | 39 | Storm se death |
| Kill | 3 | Human ne human ko mara |
| Killed | 3 | Human ko human ne mara |

---

## 5. Data me jo traps/nuances mile (✅ verify kiye, sabse important section)

### 5.1 Timestamp ka label galat hai ⚠️ (inference, par strong evidence)
- Column type `timestamp[ms]` hai. Stored integer ~`1,770,702,385`.
- **ms maano:** date 1970-01-21 aati hai, aur har journey ~0.4 *second* ki nikalti hai. Ye impossible hai.
- **Epoch seconds maano:** `1770702385` = **2026-02-10 05:46:25**, jo data ke folder (Feb 10-14) se exactly match karta hai.
- Is interpretation me: journey duration **median ~306 sec (~5 min), max ~890 sec (~15 min)**, aur position samples ke beech median gap **~5 sec**. Ye realistic hai.
- README bolta hai "time elapsed within match, not wall-clock". Data uske ulat dikhta hai: values wall-clock epoch seconds jaisi hain.
- **Kya karna hai:** stored int ko seconds maano, phir har match ka `t0 = min(ts)` lekar `t = ts − t0` (match ke start se relative seconds).
- ARCHITECTURE.md me ye reasoning likhna.

### 5.2 Matches mostly single-player hain
- 779 matches me **sirf 1 human**, 16 matches me **0 humans** (sirf bots), sirf **1 match me 2 humans**
- Bots sirf **52 matches** me hain (bots/match: median 7, max 15, min 4)
- README ka "10 humans + 40 bots" example data me nahi dikhta
- Matlab: "ek match ke saare players ek saath dikhao" wala feature zyada tar ek hi player dikhayega
- Human journeys: 781. Ek human journey me average ~19.8 non-position events

### 5.3 Bot detection: filename rule aur event rule match nahi karte
- Filename rule (`user_id` sirf digits = bot) reliable hai
- Par **3 numeric IDs `Position` events bhi emit karte hain** (636 rows, 17 matches), aur bots ke **115 `Loot`** events hain
- Humans ke files me `BotKill` (2,232) aur `BotKilled` (403) hain, jo sahi hai ("human ne bot ko mara")
- **Rule:** bot/human classification **hamesha `user_id` se**, event name se nahi

### 5.4 PvP lagbhag exist nahi karta
- `Kill`/`Killed` total sirf **3 pairs** (Feb 10 Ambrose, Feb 10 GrandRift, Feb 11 Ambrose)
- Har pair me same `user_id` ke paas dono `Kill` aur `Killed` events hain (ajeeb, unclear kyun)
- Asli combat PvE hai: `BotKill` 2,415, `BotKilled` 700
- Storm deaths 39: Ambrose 17, Lockdown 17, GrandRift 5
- **Asar:** "Player-vs-player kill zone" heatmap khaali hoga. Kill/death heatmaps bot kills pe based banana padega

### 5.5 Duplicate rows
- Exact duplicates (same user, match, ts, event, x, z): **1,505 extra rows**
- Duplicate groups me involved rows: Loot 2,364, Position 420, BotKill 75, BotKilled 6
- ⚠️ Ambiguous: do alag items ek hi second, ek hi jagah uthaye ja sakte hain, to kuch Loot "duplicates" asli ho sakte hain
- **Rule:** delete nahi karna, `is_dup` flag lagao. Default me hide, option me show

### 5.6 Minimap images README ke 1024×1024 se alag hain
| Map | Actual size | Note |
|---|---|---|
| AmbroseValley | 4320×4320 PNG | 9.7 MB |
| GrandRift | 2160×2158 PNG | Square nahi hai (thoda sa) |
| Lockdown | **9000×9000 JPG** | **11.8 MB**, browser me heavy |

- **Rule:** hamesha UV (0 se 1) me kaam karo. Image ka pixel size hardcode mat karo. Web ke liye max ~2048px WebP me resize karo, aspect ratio mat badalna.

### 5.7 Data imbalance
- GrandRift me sirf 59 matches. Uske insights statistically weak honge
- Feb 14 partial day hai (37 matches). Trends me gir ke mat gino

### 5.8 Chhote edge cases
- Ek match (`ac049b28-8116-4ff1-9e60-4be0537b8cc9.nakama-0`) **2 alag din ke folders me** phaila hai. ⚠️ Assumption: us din ko match ki date maano jisme zyada events hain
- 7 journeys me ≤5 rows hain (bahut chhoti)
- 1,243 files hain par (match_id, user_id) ke unique combos 1,242 mile. ⚠️ **Open item:** ek file ka extra hona abhi explain nahi hua. Preprocessing me check karna (shayad ek file kisi aur folder me same journey ya alag naming)

---

## 6. Coordinate mapping (assignment ka "tricky part")

### Map config (README se)
| Map | Scale | Origin X | Origin Z |
|---|---|---|---|
| AmbroseValley | 900 | -370 | -473 |
| GrandRift | 581 | -290 | -290 |
| Lockdown | 1000 | -500 | -500 |

### Formula
```
Step 1 (UV, 0-1):
  u = (x - origin_x) / scale
  v = (z - origin_z) / scale

Step 2 (pixel, image width W, height H):
  pixel_x = u * W
  pixel_y = (1 - v) * H      ← Y flip, image origin top-left hota hai
```

- **`y` column (elevation) 2D plot me use nahi hota.** Sirf `x` aur `z`.
- **Worked example (Ambrose):** x=-301.45, z=-355.55 → u=0.0762, v=0.1305 → pixel (78, 890) on 1024 image.

### ✅ Verification (maine kiya)
- Teeno maps pe saare points ka u,v nikala: **koi bhi point 0-1 range ke bahar nahi** (out-of-bounds = 0)
- Teeno maps pe events overlay karke visually dekha: points playable area ke andar girte hain, rasto/clusters map ke features se match karte hain, aur storm deaths map ke edges ki taraf dikhte hain
- Conclusion: README ka formula sahi hai. Bas image ke actual size ke hisaab se scale karna hai.

### Elevation (y) ranges (reference)
Ambrose 100-163, GrandRift 8-47, Lockdown 33-71. Kuch advanced feature (jaise multi-level maps) ke liye kaam aa sakta hai, core me nahi chahiye.

---

## 7. Final decisions (tech + architecture)

### Tech stack
| Layer | Choice | Kyun |
|---|---|---|
| Preprocessing | Python (pandas + pyarrow + Pillow) | Parquet padhna aasaan, ek baar chalta hai |
| Frontend | Vite + React + HTML Canvas | Fast, 89k points ke liye Canvas theek, heavy library nahi |
| Backend/DB | **Koi nahi** | Data sirf 89k rows, static JSON kaafi hai |
| Hosting | Vercel (GitHub se auto-deploy) | Free, shareable link |

### Architecture flow
```
LEVEL 0  RAW DATA (kabhi edit nahi)
         1243 parquet + 3 minimaps + README
            │
LEVEL 1  PREPROCESSING (Python, ek baar)
         read → decode → fix time → flag bots → flag dupes → map coords → export
            │
LEVEL 2  STATIC DATA STORE (public/)
         index.json + matches/<id>.json + (heatmap grids) + minimaps (resized)
            │
LEVEL 3  FRONTEND (browser)
         Filters → Data Loader → Render Layers → Playback Engine
            │
LEVEL 4  HOSTING (Vercel link)
            │
LEVEL 5  ANALYSIS + DOCS
         3 insights → INSIGHTS.md, ARCHITECTURE.md, README.md
```

### Render layers (Canvas, neeche se upar)
1. Minimap image
2. Heatmap overlay
3. Paths (human ek color, bot dusra)
4. Event markers
5. Playback ke current position dots

### Tradeoffs (ARCHITECTURE.md ke liye starting point)
| Decision | Option liya | Alternative | Kyun |
|---|---|---|---|
| Backend | Static JSON, koi server nahi | FastAPI + DB | Data chhota, deploy aasaan, kam fail points |
| Rendering | Canvas | SVG / Leaflet / D3 | 89k points pe SVG slow, Canvas tez |
| Dedupe | Flag karo, delete nahi | Hata do | Loot "duplicates" asli ho sakte hain |
| Coordinates store | UV (0-1) | Pixel | Image size badle to bhi kaam kare |
| Match data | Per-match lazy load | Ek bada file | Browser me ek saath 89k rows load na ho |
| Heatmap | Frontend me filtered data se | Precomputed only | Date/match filter ke saath chalna chahiye |
| Time | Seconds maan ke match-relative | README ke hisaab se ms | Data ka evidence seconds ko support karta hai |

---

## 8. Step-by-step plan

> Rule: ek feature poora chale tabhi agla shuru karo. AI se ek baar me ek hi step maango.

### PHASE A: Setup (Day 1, ~1 ghanta)
1. **Software:** Python 3.10+, Node.js LTS, Git, VS Code/Cursor. Check: `python --version`, `node --version`, `git --version`
2. **Accounts:** GitHub, Vercel (free, "Continue with GitHub")
3. **Folder structure:**
   ```
   lila-tool/
   ├── data/raw/      ← zip extract (kabhi edit nahi, .gitignore me)
   ├── scripts/       ← preprocess.py
   ├── public/        ← cleaned data + maps
   └── src/           ← frontend code
   ```
   `git init`, `.gitignore` me `data/raw/`
4. **Libraries:** `pip install pandas pyarrow pillow`
5. **Stack fix:** Python + Vite/React/Canvas + Vercel, koi backend nahi

### PHASE B: Preprocessing (Day 1, ~3-4 ghante) → `scripts/preprocess.py`
6. **Saari files padho** (`pyarrow.parquet.read_table`), `day` aur `source_file` columns jodo, `.DS_Store` skip. *Done:* 1,243 files, 89,104 rows
7. **Event decode** bytes → text. *Done:* 8 unique events
8. **Timestamp fix:** int64 ko epoch seconds maano, `t = ts − min(ts of match)`. *Done:* match duration ~1-15 min, sample gap ~5 sec
9. **Bot flag:** `user_id` regex `^\d+$`. *Done:* 245 humans, 94 bots
10. **Duplicate flag:** `is_dup = df.duplicated([user_id, match_id, ts, event, x, z])`, delete nahi. *Done:* ~1,505 True
11. **Coordinates:** u,v nikalo (section 6), y ignore. *Done:* sab 0-1 ke beech
12. **Match-level info:** map, date, #humans, #bots, duration, #kills, #loot, #storm deaths. Multi-day match ka rule lagao
13. **Export:** `public/data/index.json` (796 matches ki short list), `public/data/matches/<id>.json` (compact keys: `{u,v,t,e,uid,bot}`)
14. **Heatmap:** pehle frontend calculation se chalo (filters ke saath kaam karta hai). Precompute baad me, agar slow ho
15. **Minimaps resize:** max 2048px WebP, aspect ratio same, `public/maps/`
16. **Sanity script:** total rows, matches, humans/bots, u/v ranges, event counts print karo. 2-3 match JSON khud kholo. Open item (1243 vs 1242) bhi yahin check karo

### PHASE C: Frontend (Day 2-3)
17. **Vite + React:** `npm create vite@latest . -- --template react`, `npm install`, `npm run dev`
18. **Basic render:** minimap + ek match ka path. *Done:* path map ke andar, rasto pe dikhe
19. **PEHLA DEPLOY:** GitHub push → Vercel import. *Done:* live link khulta hai. Ab har feature push karte raho
20. **Human vs bot:** humans bright color + thicker, bots dusra color + thinner. Legend
21. **Event markers:**
    | Event | Marker |
    |---|---|
    | BotKill / Kill | Laal X / crosshair |
    | Killed / BotKilled | Khopdi ya laal circle |
    | KilledByStorm | Purple/magenta lightning |
    | Loot | Chhota green diamond |

    Legend + har type ka on/off. `is_dup` default hide
22. **Filters:** Map dropdown (counts ke saath), Date (Feb 10-14 + All), Match dropdown (jaise "12 min · 1 human · 7 bots · 3 kills"). Teeno combine ho sakein
23. **Playback:** Play/Pause, scrubber (0 → duration), speed 1x/2x/5x/10x. Sirf `t_event ≤ t` wale draw ho. Samples 5 sec ke gap pe hain, isliye **interpolation** karo. Death ke baad dot fade/band
24. **Heatmaps:** Off / Traffic / Kills / Deaths / Loot. Filtered saare matches ka aggregate. Transparency, legend me scale
25. **Extras (optional, time bache to):** hover tooltip, zoom/pan, stat cards
26. **Edge cases test:** bot-only match, 1-human match, 2-human match, GrandRift, ≤5 row journey, multi-day match, empty filter result ("No matches")

### PHASE D: Insights (Day 4, sabse zyada dimaag yahan)
27. **Sawal poochho:**
    - Kahan sabse zyada kills? Intentional hai?
    - Storm deaths kahan, ek hi jagah baar-baar?
    - Map ke kaunse hisse khaali (zero traffic)?
    - Loot kahan concentrated, aur kya wahan fights bhi hain?
    - Teeno maps ki tulna (kills/match, storm deaths/match)
    - Match kitni der chalte hain, log jaldi kyun marte hain?
28. **Number nikalo:** har pattern ko pandas se stat me badlo ("X% storm deaths ek quadrant me")
29. **Har insight me 4 cheezein:** kya dikha / proof / actionable (kaunsa metric, kya change) / Level Designer kyun care kare

**Shuruaati hints (⚠️ khud verify karna):**
- PvP almost nahi (3 pairs), action mostly bots ke saath
- 779/796 matches me sirf 1 human (game/matchmaking ka sawal)
- GrandRift ka data kam (59 matches), uske conclusions weak
- Storm deaths: Ambrose 17, Lockdown 17, GrandRift 5. Per-match rate nikalo, kyunki Lockdown me matches kam hain par deaths barabar

Ye hints hain, final insights nahi. Map-based, jagah-specific insights tool se nikalo.

### PHASE E: Documents (Day 5)
30. **README.md:** stack, setup (`pip install`, `python scripts/preprocess.py`, `npm install`, `npm run dev`), env vars ("koi nahi"), deployed URL, features, walkthrough (screenshots/GIF/video link)
31. **ARCHITECTURE.md (1 page):** stack + kyun, data flow, **coordinate mapping**, assumptions (timestamp seconds, bot by `user_id`, dupes flagged, match date rule, `BotKilled` ka matlab, 1243 vs 1242), tradeoffs table
32. **INSIGHTS.md:** 3 insights, step 29 ke format me

### PHASE F: Final check + submit
33. Assignment checklist (section 3) ek-ek tick karo
34. Link incognito/dusre browser/phone pe kholo. Bina tumhari madad ke chal raha hai?
35. Repo me sab ho: code, README, ARCHITECTURE.md, INSIGHTS.md, URL. Phir **sirf GitHub repo link** submit karo

---

## 9. Timeline (5 din)

| Din | Kaam |
|---|---|
| 1 | Setup + preprocessing (steps 1-16) |
| 2 | Basic site + **pehla deploy** (17-19) |
| 3 | Features: bot/human, markers, filters, playback, heatmap (20-24) |
| 4 | Edge cases (26) + **insights (27-29)**, is din ko protect karo |
| 5 | Docs + final testing + submit (30-35) |

---

## 10. Difficulty aur risk (honest assessment)

- **Rating: 6.5/10.** Data chhota hai aur mapping formula diya hua hai, par 8-9 alag kaam hain, data me traps hain, aur insights AI nahi, khud sochne padte hain.
- **Time:** unhone 10-15 ghante bola hai. Beginner ke liye realistically **20-30 ghante**, kyunki AI ke code me bugs aate hain.
- **Sabse bada risk:** tool bana ke insights ke liye time na bachna.
- **Doosra risk:** timestamp/bot/duplicate traps miss karna (attention to detail ke marks).

---

## 11. Key rules (ek jagah)

1. Raw data kabhi edit nahi karna
2. Bot = `user_id` sirf digits (event name se nahi)
3. Time = seconds, match start se relative
4. Duplicates flag karo, delete nahi
5. UV (0-1) store karo, pixel nahi. `y` ignore
6. Y-axis flip: `pixel_y = (1 − v) × H`
7. Minimaps resize karo, aspect ratio mat badlo
8. Pehle din deploy kar do
9. Ek feature poora, phir agla
10. Insights ke liye Day 4 reserve
11. Heatmap filtered *aggregate* dikhaye, ek match ka nahi
12. Sirf GitHub repo link submit

---

## 12. Open items / jo abhi confirm nahi hai

- [ ] 1,243 files vs 1,242 unique (match_id, user_id) combos: ek file ka extra hona explain karna
- [ ] Kill/Killed pairs me same user ke paas dono events kyun (3 cases)
- [ ] 3 numeric IDs `Position` events kyun bhej rahe hain (bot ya galat label)
- [ ] Loot duplicates asli hain ya bug
- [ ] Timestamp interpretation (seconds) ARCHITECTURE.md me clearly justify karna
- [ ] Walkthrough ka exact format (README me GIF/video link)
