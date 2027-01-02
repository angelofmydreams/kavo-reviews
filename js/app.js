const sb = SUPABASE_URL && SUPABASE_ANON_KEY ? supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { flowType: "pkce" } }) : null;
const app = document.getElementById("app");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const base = location.origin + location.pathname;
const plural = { Album: "Albums", EP: "EPs", Single: "Singles", Song: "Songs", Feature: "Features" };

let cache = null;
async function published() {
  if (!sb) return [];
  if (cache && Date.now() - cache.at < 60000) return cache.data;
  const { data, error } = await sb.from("reviews").select("*").eq("status", "published").order("published_at", { ascending: false });
  if (error) throw error;
  cache = { at: Date.now(), data };
  return data;
}
const art = (r) => r.artwork_url ? `<img class="art" loading="lazy" decoding="async" src="${esc(r.artwork_url)}" alt="Artwork for ${esc(r.title)} by ${esc(r.artist)}">` : `<div class="art">KAVO</div>`;
const meta = (r) => `<small class="meta"><b>${plural[r.category]}</b><span>${esc(r.genre)}</span><span>${new Date(r.published_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</span></small>`;
const icon = (d) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">${d}</svg>`;
const verdicts = ["Flop", "Patchy", "Solid", "Stellar", "Flawless"];
const score = (r) => {
  if (r.rating == null && !r.verdict) return "";
  const n = r.verdict || Math.min(5, Math.max(1, Math.round(r.rating)));
  return `<span class="score">${r.rating == null ? "" : `<strong>${Number(r.rating).toFixed(2)}/5</strong>`}${[1, 2, 3, 4, 5].map((i) => `<i class="disc${i <= n ? " on" : ""}"></i>`).join("")}<b>${verdicts[n - 1]}</b></span>`;
};
// Rich text: only bold, italic, links and line breaks survive
const clean = (node) => [...node.childNodes].map((n) => {
  if (n.nodeType === 3) return esc(n.textContent);
  if (n.nodeType !== 1 || ["SCRIPT", "STYLE"].includes(n.tagName)) return "";
  const inner = clean(n), tag = n.tagName, href = n.getAttribute("href") || "";
  if (tag === "BR") return "<br>";
  if (tag === "B" || tag === "STRONG") return `<b>${inner}</b>`;
  if (tag === "I" || tag === "EM") return `<i>${inner}</i>`;
  if (tag === "A" && /^https?:\/\//i.test(href)) return `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${inner}</a>`;
  return tag === "DIV" || tag === "P" ? `<div>${inner || "<br>"}</div>` : inner;
}).join("");
const MARK = "<!--rich-->";
const rich = (s = "") => s.startsWith(MARK) ? clean(new DOMParser().parseFromString(s, "text/html").body) : esc(s).replace(/\n/g, "<br>");
const artistLink = (name) => `<a class="artist-link" href="#artists/${encodeURIComponent(name)}">${esc(name)}</a>`;
const card = (r) => `<div class="card"><a href="#review/${esc(r.slug)}"><span class="cover">${art(r)}<b>See Full Review</b></span><h3>${esc(r.title)}</h3></a>${artistLink(r.artist)}</div>`;
const types = [["Album", "Albums"], ["Single", "Singles"], ["Song", "Songs"], ["EP", "EPs"]];
const collections = async (kind) => sb ? ok(await sb.from("collections").select("*").eq("kind", kind).order("created_at", { ascending: false })) : [];
const pickFrom = (c, list) => c.kind === "artist" && !c.review_ids.length ? list.filter((r) => r.artist.toLowerCase() === c.title.toLowerCase()) : c.review_ids.map((id) => list.find((r) => r.id === id)).filter(Boolean);
const ABOUT = "KAVO Reviews is an independent digital music magazine dedicated to exploring, reviewing, and celebrating music. It features thoughtful reviews of albums, EPs, and singles, offering honest opinions, musical insights, and discoveries.";
const aboutText = async () => (sb && ok(await sb.from("site_text").select("content").eq("key", "about").maybeSingle())?.content) || ABOUT;
const artistList = async () => (sb ? ok(await sb.from("artists").select("*").order("name")) : []);
const writer = (id, label) => `<div class="wide writer"><div class="tools"><button type="button" data-cmd="bold"><b>B</b></button><button type="button" data-cmd="italic"><i>I</i></button><button type="button" data-cmd="createLink">Link</button><button type="button" data-cmd="unlink">Remove link</button></div><div id="${id}" class="editor" contenteditable="true" role="textbox" aria-multiline="true" aria-label="${label}"></div></div>`;
async function shelves(kind, label, only) {
  const list = await published(), all = (await collections(kind)).filter((c) => !only || c.id === only);
  app.innerHTML = all.map((c) => section(`${label} / <span>${esc(c.title)}</span>`, `${c.artwork_url ? `<img class="banner" src="${esc(c.artwork_url)}" alt="">` : ""}${c.description ? `<p>${esc(c.description)}</p>` : ""}${grid(pickFrom(c, list))}`)).join("") || section(label, `<p class="muted">Nothing here yet.</p>`);
}
const section = (title, body, soft = "", link = "") => `<section class="${soft}"><div class="head"><h2>${title}</h2>${link}</div>${body}</section>`;
const grid = (list) => list.length ? `<div class="grid">${list.map(card).join("")}</div>` : `<p class="muted">No reviews here yet.</p>`;
const input = (name, label, type = "text", extra = "required") => `<input name="${name}" type="${type}" placeholder="${label}" aria-label="${label}" ${extra}>`;
const options = (list, sel) => list.map((o) => `<option ${o === sel ? "selected" : ""}>${o}</option>`).join("");
const say = (msg) => { const el = document.getElementById("msg"); if (el) el.textContent = msg; };

function onSubmit(id, fn) {
  document.getElementById(id).onsubmit = async (e) => {
    e.preventDefault();
    const form = e.target, button = form.querySelector("button:not([type=button])");
    if (!sb) return say("The database isn't connected yet.");
    button.disabled = true; say("Please wait…");
    try { await fn(Object.fromEntries(new FormData(form, e.submitter)), form); }
    catch (err) { say(err.message); }
    button.disabled = false;
  };
}
const ok = ({ data, error }) => { if (error) throw error; return data; };

let tab = "reviews";
const pages = {
  async home() {
    const list = await published(), home = [...await collections("feature"), ...await collections("pick")].filter((c) => c.on_home && pickFrom(c, list).length);
    const about = "KAVO Reviews is an independent digital music magazine dedicated to exploring, reviewing, and celebrating music. It features thoughtful reviews of albums, EPs, and singles, offering honest opinions, musical insights, and discoveries.";
    app.innerHTML = `<p class="lede">${about}</p><p><a class="more" href="#reviews">See Reviews &gt;</a></p>
    ${home.map((c) => `${section(esc(c.title), grid(pickFrom(c, list).slice(0, 4)))}<p><a class="more" href="#${c.kind === "pick" ? "picks" : "features"}/${c.id}">See ${c.kind === "pick" ? "Best Pick" : "Feature"} &gt;</a></p>`).join("")}
    ${list.length ? section("Latest Reviews", grid(list.slice(0, 4))) : ""}
    <div class="roll" aria-hidden="true">${'<i class="vinyl"></i>'.repeat(3)}</div>
    ${section("How KAVO rates", `<div class="legend">${[1, 2, 3, 4, 5].map((n) => score({ verdict: n })).join("")}</div>`)}
    <div class="ask"><h2>Got a record in mind? Let KAVO hear it.</h2><a class="btn" href="#request">Send a request</a></div>`;
  },
  features(id) { return shelves("feature", "FEATURES", id); },
  picks(id) { return shelves("pick", "BEST PICKS", id); },
  async artists(arg) {
    const [list, profiles] = await Promise.all([published(), artistList()]);
    const worksOf = (n) => list.filter((r) => r.artist.toLowerCase() === n.toLowerCase());
    const photo = (a) => a.image_url ? `<img class="portrait" src="${esc(a.image_url)}" alt="">` : `<span class="portrait" aria-hidden="true">${esc(a.name[0].toUpperCase())}</span>`;
    const count = (n) => `${n} review${n === 1 ? "" : "s"}`;
    if (arg) {
      const name = decodeURIComponent(arg), a = profiles.find((p) => p.name.toLowerCase() === name.toLowerCase()) || { name, bio: "" };
      const items = worksOf(a.name);
      document.title = `${a.name} | KAVO Reviews`;
      app.innerHTML = `<a class="more" href="#artists">&lt; All artists</a><div class="artist-head">${photo(a)}<div><h1>${esc(a.name)}</h1><p class="muted">${count(items.length)}</p>${a.bio ? `<p class="bio">${esc(a.bio)}</p>` : ""}</div></div>
      ${types.map(([c, label]) => { const own = items.filter((r) => r.category === c); return own.length ? section(label, grid(own)) : ""; }).join("") || `<p class="muted">No reviews yet.</p>`}`;
      return;
    }
    const all = profiles.filter((a) => worksOf(a.name).length).sort((a, b) => a.name.localeCompare(b.name));
    app.innerHTML = `<div class="head"><h2>ARTISTS</h2></div><input id="find-artist" class="find-artist" type="search" placeholder="Find an artist" aria-label="Find an artist"><div id="people"></div>`;
    const draw = (q) => {
      const found = all.filter((a) => a.name.toLowerCase().includes(q.toLowerCase()));
      document.getElementById("people").innerHTML = found.length ? `<div class="people">${found.map((a) => `<a href="#artists/${encodeURIComponent(a.name)}">${photo(a)}<b>${esc(a.name)}</b><small class="muted">${count(worksOf(a.name).length)}</small></a>`).join("")}</div>` : `<p class="muted">No artists found.</p>`;
    };
    document.getElementById("find-artist").oninput = (e) => draw(e.target.value);
    draw("");
  },
  async search() {
    const [list, profiles] = await Promise.all([published(), artistList()]);
    app.innerHTML = `<form id="find" class="search" role="search">${input("q", "Search by artist, title or genre", "search", 'autocomplete="off"')}<button aria-label="Search">${icon('<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>')}</button></form><div id="results" aria-live="polite"></div>`;
    const f = document.getElementById("find");
    const draw = () => {
      const q = f.q.value.trim().toLowerCase(), out = document.getElementById("results");
      if (!q) return (out.innerHTML = "");
      const people = profiles.map((a) => ({ ...a, count: list.filter((r) => r.artist.toLowerCase() === a.name.toLowerCase()).length })).filter((a) => a.count && a.name.toLowerCase().includes(q));
      const found = list.filter((r) => `${r.title} ${r.artist} ${r.genre}`.toLowerCase().includes(q));
      out.innerHTML = (people.length ? `<div class="hits">${people.map((a) => `<a href="#artists/${encodeURIComponent(a.name)}">${a.image_url ? `<img class="portrait" src="${esc(a.image_url)}" alt="">` : `<span class="portrait" aria-hidden="true">${esc(a.name[0].toUpperCase())}</span>`}<span><b>${esc(a.name)}</b><small class="muted">Artist · ${a.count} review${a.count === 1 ? "" : "s"}</small></span></a>`).join("")}</div>` : "")
        + (found.length ? section("Reviews", grid(found)) : people.length ? "" : `<p class="muted">No results for “${esc(f.q.value)}”.</p>`);
    };
    f.q.oninput = draw; f.onsubmit = (e) => { e.preventDefault(); draw(); }; f.q.focus();
  },
  async reviews(cat) {
    const list = await published();
    app.innerHTML = types.filter(([c]) => !cat || c === cat).map(([c, name]) => section(`REVIEWS / <span>${name}</span>`, grid(list.filter((r) => r.category === c)))).join("");
  },
  async review(slug) {
    const r = (await published()).find((x) => x.slug === slug);
    if (!r) return (app.innerHTML = "<h1>Review not found</h1>");
    document.title = `${r.title} by ${r.artist} | KAVO Reviews`;
    app.innerHTML = `<article class="review"><header><h1>${esc(r.title)}</h1><p class="who">${artistLink(r.artist)}</p><p class="details">${[plural[r.category], esc(r.genre), new Date(r.published_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })].filter(Boolean).join(" · ")}</p>${score(r)}</header>
      ${art(r)}<div class="text">${rich(r.review_content)}</div>${r.listening_link ? `<p><a href="${esc(r.listening_link)}" target="_blank" rel="noopener">Listen to this release</a></p>` : ""}</article>`;
  },
  async about() {
    app.innerHTML = `<div class="narrow"><h1>About KAVO</h1><div class="text">${rich(await aboutText())}</div></div>`;
  },
  request() {
    app.innerHTML = `<div class="ask-form"><h2>SEND A REQUEST</h2><form id="f"><label>Title${input("song_title", "Title", "text", "required maxlength=200")}</label><label>Artist${input("artist", "Artist", "text", "required maxlength=200")}</label><label>Classification<select name="classification" required>${options(["Album", "Single", "Song", "EP"])}</select></label><input name="website" hidden tabindex="-1"><button>SUBMIT</button></form><p id="msg" role="status"></p></div>`;
    onSubmit("f", async ({ website, ...v }, form) => {
      if (!website) ok(await sb.from("music_requests").insert(v));
      form.reset(); say("Request received. Thank you!");
    });
  },
  async "kavo-desk"() {
    auth("Admin Login", input("email", "Email", "email") + input("password", "Password", "password"), "Log in", async (v) => {
      ok(await sb.auth.signInWithPassword(v)); location.hash = "admin";
    }, '<p><a href="#forgot">Forgot password?</a></p>');
  },
  forgot() { auth("Forgot password", input("email", "Email", "email"), "Send reset link", async (v) => {
    ok(await sb.auth.resetPasswordForEmail(v.email, { redirectTo: base + "#reset" })); say("Check your email.");
  }); },
  reset() { auth("New password", input("password", "New password", "password", "required minlength=10"), "Save password", async (v) => {
    ok(await sb.auth.updateUser(v)); location.hash = "admin";
  }); },
  async admin() {
    if (!sb || !ok(await sb.rpc("is_admin"))) return (location.hash = "kavo-desk");
    const get = async (t) => ok(await sb.from(t).select("*").order("created_at", { ascending: false }));
    const [reviews, requests, allSets, artists] = await Promise.all([get("reviews"), get("music_requests"), get("collections"), artistList()]);
    const sets = allSets.filter((c) => c.kind !== "artist");
    const empty = (t) => `<p class="muted">${t}</p>`;
    const field = (label, control, cls = "") => `<label class="${cls}">${label}${control}</label>`;
    const dl = (id, items) => `<datalist id="${id}">${items.map((x) => `<option value="${esc(x)}">`).join("")}</datalist>`;
    const actions = (attr, id, table) => `<button class="ghost" ${attr}="${id}">Edit</button><button class="ghost" data-del="${id}" data-table="${table}">Delete</button>`;
    const search = (id, label) => `<input id="${id}" type="search" class="find" placeholder="${label}" aria-label="${label}">`;
    const file = (label) => field(label, `<input name="file" type="file" accept="image/jpeg,image/png,image/webp">`);
    app.innerHTML = `<aside><a class="word" href="#home">KΛVO</a>${[["reviews", "Reviews"], ["editor", "Write a review"], ["collections", "Collections"], ["artists", "Artists"], ["about", "About Page"], ["requests", "Requests"]].map(([id, t]) => `<button data-tab="${id}">${t}</button>`).join("")}<button id="out">Sign Out</button></aside>
    <div class="work">
    <section data-panel="reviews"><h2>Reviews</h2>${search("find-reviews", "Search")}<div id="review-rows">${reviews.map((r) => `<div class="row"><span><b>${esc(r.title)}</b><br><small class="muted">${esc(r.artist)} · ${esc(r.category)} · ${esc(r.genre)} · ${r.status}</small></span>${actions("data-edit", r.id, "reviews")}</div>`).join("") || empty("No reviews yet.")}</div></section>
    <section data-panel="editor"><h2 id="heading">New Review</h2><form id="f" class="box two">
      ${field("Title", `<input name="title" required>`)}<div class="picker">${field("Artist", `<input name="artist" autocomplete="off" placeholder="Type an artist name" required>`)}<div id="suggest" hidden></div><div id="chosen"></div></div>
      ${field("Category", `<input name="category" list="dl-category" autocomplete="off" required>`)}<div class="picker">${field("Genre", `<input id="genre-q" autocomplete="off" placeholder="Type a genre, then pick or add">`)}<div id="genre-list" class="suggest" hidden></div><div id="genre-chips" class="chips"></div></div>
      ${field("Score", `<input name="rating" type="number" min="0" max="5" step="0.01" placeholder="4.69">`)}${field("Verdict", `<select name="verdict"><option value="">Auto from score</option>${verdicts.map((v, i) => `<option value="${i + 1}">${"●".repeat(i + 1)}${"○".repeat(4 - i)} ${v}</option>`).join("")}</select>`)}
      ${field("Spotify or YouTube Link", `<input name="listening_link" type="url">`)}${file("Artwork (max 5 MB)")}
      <label class="wide check"><input type="checkbox" name="is_featured"> Feature on homepage</label>
      <div class="wide">Review</div>${writer("editor", "Review")}
      <div class="wide buttons"><button class="ghost" name="status" value="draft">Save draft</button><button name="status" value="published">Publish review</button></div>
      ${dl("dl-category", types.map(([c]) => c))}</form><p id="msg" role="status"></p></section>
    <section data-panel="collections"><h2>Collections</h2><form id="c" class="box stackform">
      ${field("Type", `<select name="kind"><option value="feature">Feature</option><option value="pick">Best Pick</option></select>`)}
      <div class="picker">${field("Reviews in this collection", `<input id="pick-q" autocomplete="off" placeholder="Search a title or artist to add">`)}<div id="pick-list" class="suggest" hidden></div><div id="pick-chips" class="chips"></div></div>
      ${field("Collection Title", `<input name="title" required maxlength="120">`)}${field("Description", `<input name="description">`)}${file("Artwork (max 5 MB)")}
      <label class="check"><input type="checkbox" name="on_home"> Show on homepage</label><button>Save collection</button></form>
      ${sets.map((c) => `<div class="row"><span><b>${esc(c.title)}</b><br><small class="muted">${c.kind === "pick" ? "Best Pick" : "Feature"} · ${c.review_ids.length} reviews</small></span>${actions("data-set", c.id, "collections")}</div>`).join("")}</section>
    <section data-panel="artists"><h2>Artists</h2><p><button type="button" id="add-artist">Add artist</button></p><form id="ar" class="box stackform" hidden>
      ${field("Name", `<input name="name" required>`)}${field("Bio", `<textarea name="bio" rows="5"></textarea>`)}${file("Photo (max 5 MB)")}<button>Save artist</button></form>
      ${search("find-artists", "Search artist")}<div id="artist-rows">${artists.map((a) => `<div class="row"><span><b>${esc(a.name)}</b><br><small class="muted">${reviews.filter((r) => r.artist.toLowerCase() === a.name.toLowerCase()).length} reviews</small></span>${actions("data-artist", a.id, "artists")}</div>`).join("") || empty("No artist profiles yet.")}</div></section>
    <section data-panel="about"><h2>About page</h2><form id="a" class="box">${writer("about-editor", "About description")}<div class="buttons"><button>Publish</button></div></form></section>
    <section data-panel="requests"><h2>Music requests</h2>${requests.map((m) => `<div class="row"><span><b>${esc(m.song_title)}</b>, ${esc(m.artist)}<br><small class="muted">${esc(m.classification)} ${esc(m.message)}</small> ${m.listening_link ? `<a href="${esc(m.listening_link)}" target="_blank" rel="noopener">Listen</a>` : ""}</span><select data-status="${m.id}" aria-label="Status">${options(["Pending", "On Queue", "Listening", "Reviewed", "Declined"], m.status)}</select><button class="ghost" data-del="${m.id}" data-table="music_requests">Delete</button></div>`).join("") || empty("No requests yet.")}</section>
    </div>`;
    const $ = (id) => document.getElementById(id);
    const show = (id) => {
      tab = id;
      app.querySelectorAll("[data-panel]").forEach((p) => (p.hidden = p.dataset.panel !== id));
      app.querySelectorAll("aside [data-tab]").forEach((b) => b.setAttribute("aria-current", b.dataset.tab === id));
    };
    app.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => show(b.dataset.tab)));
    show(tab);
    $("out").onclick = async () => { await sb.auth.signOut(); location.hash = "home"; };
    const filter = (input, rows) => ($(input).oninput = (e) => app.querySelectorAll(rows).forEach((el) => (el.hidden = !el.textContent.toLowerCase().includes(e.target.value.toLowerCase()))));
    filter("find-reviews", "#review-rows .row"); filter("find-artists", "#artist-rows .row");
    app.querySelectorAll(".find").forEach((el) => (el.onkeydown = (e) => e.key === "Enter" && e.preventDefault()));
    $("f").onkeydown = (e) => { if (e.key === "Enter" && e.target.tagName === "INPUT") e.preventDefault(); };

    const upload = async (f) => {
      if (f.size > 5 * 1024 * 1024) throw Error("The image is larger than 5 MB.");
      const path = `${crypto.randomUUID()}.${f.type.split("/")[1]}`;
      ok(await sb.storage.from("artwork").upload(path, f));
      return sb.storage.from("artwork").getPublicUrl(path).data.publicUrl;
    };
    const save = (table, row, id) => (id ? sb.from(table).update(row).eq("id", id) : sb.from(table).insert(row));
    const form = (id, fn) => onSubmit(id, async (...args) => {
      try { await fn(...args); } catch (e) { toast(e.message); }
      say("");
    });
    let editing = null, editingSet = null, editingArtist = null;
    const editor = $("editor"), aboutBox = $("about-editor");
    app.querySelectorAll(".editor").forEach((el) => (el.onpaste = (e) => { e.preventDefault(); document.execCommand("insertText", false, e.clipboardData.getData("text/plain")); }));
    app.querySelectorAll("[data-cmd]").forEach((b) => {
      b.onmousedown = (e) => e.preventDefault();
      b.onclick = () => {
        const box = b.closest(".writer").querySelector(".editor"), sel = getSelection(), cmd = b.dataset.cmd;
        if (!sel.rangeCount || !box.contains(sel.anchorNode)) return toast("Highlight some text first");
        if (cmd !== "createLink") return document.execCommand(cmd);
        if (sel.isCollapsed) return toast("Highlight the words to link");
        const range = sel.getRangeAt(0).cloneRange();
        let url = prompt("Paste the link", "https://")?.trim();
        if (!url || url === "https://") return;
        if (!/^https?:\/\//i.test(url)) url = "https://" + url;
        box.focus(); sel.removeAllRanges(); sel.addRange(range);
        document.execCommand("createLink", false, url);
      };
    });
    const fill = (el, data) => { for (const c of el.elements) if (c.name && c.type !== "file" && c.tagName !== "BUTTON" && c.name !== "review_ids") c.type === "checkbox" ? (c.checked = data[c.name]) : (c.value = data[c.name] ?? ""); };
    const on = (attr, fn) => app.querySelectorAll(`[data-${attr}]`).forEach((b) => (b.onclick = () => { fn(b.dataset[attr]); scrollTo(0, 0); }));
    on("edit", (id) => { editing = reviews.find((r) => r.id === id); fill($("f"), editing); editor.innerHTML = rich(editing.review_content); chosen(); genres.set(splitGenres(editing.genre)); $("heading").textContent = "Edit Review"; show("editor"); });
    on("set", (id) => { const c = sets.find((x) => x.id === id); editingSet = id; fill($("c"), c); picks.set(c.review_ids.filter((x) => reviews.some((r) => r.id === x))); });
    on("artist", (id) => { editingArtist = artists.find((a) => a.id === id); $("ar").hidden = false; fill($("ar"), editingArtist); });
    app.querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => {
      if (b.textContent === "Delete") return (b.textContent = "Confirm delete");
      const { error } = await sb.from(b.dataset.table).delete().eq("id", b.dataset.del);
      if (error) return toast(error.message);
      await render(); toast("Deleted");
    }));
    app.querySelectorAll("[data-status]").forEach((s) => (s.onchange = async () => {
      const { error } = await sb.from("music_requests").update({ status: s.value }).eq("id", s.dataset.status);
      toast(error ? error.message : "Status updated");
    }));
    // Search, pick several, remove with ×
    const tagger = ({ id, name, all, create, join }) => {
      const q = $(`${id}-q`), list = $(`${id}-list`), chips = $(`${id}-chips`);
      let chosen = [];
      const label = (v) => all().find(([x]) => x === v)?.[1] ?? v;
      const paint = () => {
        const hidden = (v) => `<input type="hidden" name="${name}" value="${esc(v)}">`;
        chips.innerHTML = chosen.map((v) => `<span class="chip">${esc(label(v))}<button type="button" data-x="${esc(v)}" aria-label="Remove ${esc(label(v))}">×</button></span>`).join("") + (join ? hidden(chosen.join(", ")) : chosen.map(hidden).join(""));
      };
      const add = (v) => { if (v && !chosen.some((c) => c.toLowerCase() === v.toLowerCase())) chosen.push(v); q.value = ""; list.hidden = true; paint(); };
      const draw = () => {
        const text = q.value.trim(), low = text.toLowerCase();
        const hits = all().filter(([v, t]) => !chosen.includes(v) && t.toLowerCase().includes(low)).slice(0, 8);
        const fresh = create && text && !text.includes(",") && !all().some(([, t]) => t.toLowerCase() === low);
        list.innerHTML = hits.map(([v, t]) => `<button type="button" data-v="${esc(v)}">${esc(t)}</button>`).join("") + (fresh ? `<button type="button" data-v="${esc(text)}">+ Add new genre “${esc(text)}”</button>` : "") || (text ? `<p class="muted">No match.</p>` : "");
        list.hidden = !list.innerHTML;
      };
      q.oninput = draw; q.onfocus = draw;
      q.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); const b = list.querySelector("button"); if (b && q.value.trim()) add(b.dataset.v); } };
      list.onmousedown = (e) => e.preventDefault();
      list.onclick = (e) => { const b = e.target.closest("button"); if (b) add(b.dataset.v); };
      chips.onclick = (e) => { const b = e.target.closest("button"); if (b) { chosen = chosen.filter((v) => v !== b.dataset.x); paint(); } };
      q.parentElement.parentElement.onfocusout = (e) => { if (!e.currentTarget.contains(e.relatedTarget)) list.hidden = true; };
      paint();
      return { set: (v) => { chosen = [...v]; q.value = ""; paint(); } };
    };
    const splitGenres = (s) => (s || "").split(",").map((g) => g.trim()).filter(Boolean);
    const genres = tagger({ id: "genre", name: "genre", join: true, create: true, all: () => [...new Set(reviews.flatMap((r) => splitGenres(r.genre)))].sort().map((g) => [g, g]) });
    const picks = tagger({ id: "pick", name: "review_ids", all: () => reviews.map((r) => [r.id, `${r.title}, ${r.artist}${r.status === "draft" ? " (draft)" : ""}`]) });
    const name = $("f").elements.artist, suggest = $("suggest");
    const face = (a) => `${a.image_url ? `<img src="${esc(a.image_url)}" alt="">` : `<i>${esc(a.name[0])}</i>`}<span><b>${esc(a.name)}</b><small>${reviews.filter((r) => r.artist.toLowerCase() === a.name.toLowerCase()).length} reviews</small></span>`;
    const find = (v) => artists.find((a) => a.name.toLowerCase() === v.trim().toLowerCase());
    const chosen = () => { const a = find(name.value); $("chosen").innerHTML = a ? `<div class="profile">${face(a)}</div>` : ""; };
    const draw = () => {
      const q = name.value.trim(), hits = artists.filter((a) => a.name.toLowerCase().includes(q.toLowerCase())).slice(0, 6);
      suggest.hidden = !q;
      suggest.innerHTML = hits.map((a) => `<button type="button" data-pick="${a.id}">${face(a)}</button>`).join("") + (q && !find(q) ? `<button type="button" data-new>+ Create artist profile for “${esc(q)}”</button>` : "");
      chosen();
    };
    const openArtist = (value) => { editingArtist = null; $("ar").reset(); $("ar").elements.name.value = value; $("ar").hidden = false; show("artists"); $("ar").elements.name.focus(); };
    let backToReview = false;
    name.oninput = draw; name.onfocus = draw;
    name.parentElement.parentElement.onfocusout = (e) => { if (!e.currentTarget.contains(e.relatedTarget)) suggest.hidden = true; };
    suggest.onmousedown = (e) => e.preventDefault();
    suggest.onclick = (e) => {
      const b = e.target.closest("button"); if (!b) return;
      suggest.hidden = true;
      if ("new" in b.dataset) { backToReview = true; return openArtist(name.value.trim()); }
      name.value = artists.find((a) => a.id === b.dataset.pick).name; chosen();
    };
    $("add-artist").onclick = () => { backToReview = false; openArtist(""); };
    app.querySelectorAll("aside [data-tab], [data-artist]").forEach((b) => b.addEventListener("click", () => (backToReview = false)));
    form("f", async ({ file, ...v }) => {
      const type = types.find(([c]) => c.toLowerCase() === v.category.trim().toLowerCase());
      if (!type) throw Error("Category must be Album, Single, Song or EP.");
      const known = find(v.artist);
      if (!known) throw Error("Create a profile for this artist first.");
      v.category = type[0]; v.artist = known.name; const pending = $("genre-q").value.trim();
      v.genre = [...splitGenres(v.genre), ...(pending && !splitGenres(v.genre).some((g) => g.toLowerCase() === pending.toLowerCase()) ? [pending] : [])].join(", ");
      v.status ||= editing?.status || "draft";
      v.is_featured = !!v.is_featured; v.rating = v.rating || null; v.verdict = v.verdict || null; v.listening_link = v.listening_link || null;
      v.review_content = MARK + clean(editor); v.updated_at = new Date().toISOString();
      if (file.size) v.artwork_url = await upload(file);
      if (v.status === "published" && editing?.status !== "published") v.published_at = v.updated_at;
      if (!editing) v.slug = `${v.artist}-${v.title}`.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-") + "-" + Date.now().toString(36);
      ok(await save("reviews", v, editing?.id));
      tab = "reviews"; await render(); toast(v.status === "published" ? "Review published" : "Draft saved");
    });
    form("c", async ({ file, ...v }, el) => {
      const row = { kind: v.kind, title: v.title, description: v.description, on_home: !!v.on_home, review_ids: new FormData(el).getAll("review_ids") };
      if (file.size) row.artwork_url = await upload(file);
      ok(await save("collections", row, editingSet));
      await render(); toast("Collection saved");
    });
    form("ar", async ({ file, ...v }) => {
      v.name = v.name.trim();
      if (file.size) v.image_url = await upload(file);
      if (!v.name) throw Error("Enter the artist name.");
      if (artists.some((a) => a.id !== editingArtist?.id && a.name.toLowerCase() === v.name.toLowerCase())) throw Error("That artist already has a profile.");
      if (!editingArtist) {
        const made = ok(await sb.from("artists").insert(v).select().single());
        if (backToReview) {
          artists.push(made); name.value = made.name; chosen(); $("ar").hidden = true; backToReview = false; show("editor");
          return toast("Artist profile created");
        }
      } else ok(await save("artists", v, editingArtist.id));
      if (editingArtist && v.name !== editingArtist.name) ok(await sb.from("reviews").update({ artist: v.name }).eq("artist", editingArtist.name));
      await render(); toast("Artist saved");
    });
    aboutBox.innerHTML = rich(await aboutText());
    form("a", async () => {
      ok(await sb.from("site_text").upsert({ key: "about", content: MARK + clean(aboutBox) }));
      toast("About page published");
    });
  },
};
function toast(text) {
  const t = document.createElement("div");
  t.className = "toast"; t.setAttribute("role", "status"); t.textContent = text;
  document.body.append(t); setTimeout(() => t.remove(), 3000);
}
function auth(title, fields, label, fn, after = "") {
  app.innerHTML = `<div class="narrow"><h1>${title}</h1><form id="f">${fields}<button>${label}</button></form><p id="msg" role="status"></p>${after}</div>`;
  app.querySelectorAll('input[type="password"]').forEach((el) => {
    const wrap = document.createElement("div"), eye = document.createElement("button");
    wrap.className = "search"; eye.type = "button"; eye.setAttribute("aria-label", "Show password"); eye.setAttribute("aria-pressed", "false");
    eye.innerHTML = icon('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>');
    eye.onclick = () => { const show = el.type === "password"; el.type = show ? "text" : "password"; eye.setAttribute("aria-pressed", show); eye.setAttribute("aria-label", show ? "Hide password" : "Show password"); };
    el.before(wrap); wrap.append(el, eye);
  });
  onSubmit("f", fn);
}
async function menus() {
  for (const [kind, page] of [["pick", "picks"], ["feature", "features"]]) {
    const all = await collections(kind);
    document.getElementById("m-" + kind).innerHTML = all.map((c) => `<a href="#${page}/${c.id}">${esc(c.title)}</a>`).join("");
  }
}
async function render() {
  menus().catch(() => {});
  document.activeElement?.blur();
  const [page, arg] = (location.hash.slice(1) || "home").split("/");
  const tabName = { review: "reviews", picks: "picks", features: "features" }[page] || page;
  document.querySelectorAll("header nav a").forEach((a) => a.toggleAttribute("data-on", a.getAttribute("href") === "#" + tabName));
  document.body.classList.add("loading");
  document.title = "KAVO Reviews";
  if (["admin", "kavo-desk"].includes(page)) cache = null; // the owner may be changing reviews
  document.body.dataset.page = Object.hasOwn(pages, page) ? page : "home";
  closeMenu();
  app.className = page === "home" ? "home" : page === "admin" ? "admin" : ["kavo-desk", "forgot", "reset"].includes(page) ? "auth" : "";
  try { await (Object.hasOwn(pages, page) ? pages[page] : pages.home)(arg); }
  catch (err) { app.innerHTML = `<div class="empty"><p>This page couldn't load: ${esc(err.message)}</p><button onclick="location.reload()">Try again</button></div>`; }
  document.body.classList.remove("loading");
}
const menu = document.getElementById("menu");
function closeMenu() { document.body.classList.remove("menu-open"); menu.setAttribute("aria-expanded", "false"); }
menu.onclick = () => menu.setAttribute("aria-expanded", document.body.classList.toggle("menu-open"));
// Tapping the link of the page you're already on should still close the menu.
document.getElementById("links").addEventListener("click", (e) => { if (e.target.closest("a")) closeMenu(); });
addEventListener("keydown", (e) => { if (e.key === "Escape") closeMenu(); });
// A button, not a #link, because the address after # is used for page navigation.
document.querySelector(".skip").onclick = () => { app.tabIndex = -1; app.focus(); };
const toTop = document.getElementById("top");
const onScroll = () => { document.body.classList.toggle("scrolled", scrollY > 90); toTop.hidden = scrollY < 500; };
addEventListener("scroll", onScroll, { passive: true });
toTop.onclick = () => scrollTo({ top: 0, behavior: "smooth" });
addEventListener("keydown", (e) => {
  if (e.key === "/" && !e.target.closest("input, textarea, select, [contenteditable]")) { e.preventDefault(); location.hash = "search"; }
  if (e.key === "Escape" && location.hash === "#search") history.back();
});
addEventListener("hashchange", () => { scrollTo(0, 0); render(); });
render();
