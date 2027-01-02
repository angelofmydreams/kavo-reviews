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
    // Read the fields before disabling the button, or the clicked button's value (Publish) is lost.
    const values = Object.fromEntries(new FormData(form, e.submitter));
    button.disabled = true; say("Please wait…");
    try { await fn(values, form); }
    catch (err) { say(err.message); }
    button.disabled = false;
  };
}
const ok = ({ data, error }) => { if (error) throw error; return data; };

let tab = "overview";
let unsaved = false;
addEventListener("beforeunload", (e) => { if (unsaved) e.preventDefault(); });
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
  // Old links to #search: show the front page with the search bar open.
  async search() { await pages.home(); openSearch(); },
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
    const empty = (t) => `<p class="empty-note">${t}</p>`;
    const field = (label, control, hint = "") => `<label class="f">${label}${control}${hint ? `<small>${hint}</small>` : ""}</label>`;
    const picture = (url, round = "") => url ? `<img class="thumb ${round}" src="${esc(url)}" alt="" loading="lazy">` : `<span class="thumb ${round}" aria-hidden="true">K</span>`;
    const actions = (attr, id, table) => `<div class="acts"><button type="button" class="ghost" ${attr}="${id}">Edit</button><button type="button" class="danger" data-del="${id}" data-table="${table}">Delete</button></div>`;
    const search = (id, label) => `<input id="${id}" type="search" class="find" placeholder="${label}" aria-label="${label}">`;
    const file = (label) => `<label class="f">${label}<input name="file" type="file" accept="image/jpeg,image/png,image/webp"><img class="shot" alt="Selected image" hidden><small>JPG, PNG or WebP, up to 5 MB.</small></label>`;
    const head = (title, sub, action = "") => `<div class="top"><div><h2>${title}</h2><p>${sub}</p></div>${action}</div>`;
    const chips = (name, list) => `<div class="filters" data-filter="${name}">${list.map(([v, t, n], i) => `<button type="button" data-value="${v}" aria-pressed="${!i}">${t} <span>${n}</span></button>`).join("")}</div>`;
    const day = (d) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
    const drafts = reviews.filter((r) => r.status === "draft"), live = reviews.length - drafts.length;
    const pending = requests.filter((m) => m.status === "Pending");
    const statuses = ["Pending", "On Queue", "Listening", "Reviewed", "Declined"];
    const nav = [["overview", "Overview", '<rect x="3" y="3" width="7" height="9"/><rect x="14" y="3" width="7" height="5"/><rect x="14" y="12" width="7" height="9"/><rect x="3" y="16" width="7" height="5"/>'],
      ["reviews", "Reviews", '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'],
      ["editor", "Write a review", '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>'],
      ["collections", "Collections", '<path d="M3 7h18v13H3zM6 4h12"/>'],
      ["artists", "Artists", '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>'],
      ["about", "About page", '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'],
      ["requests", "Requests", '<path d="M4 4h16v16H4zM4 13h5l1 3h4l1-3h5"/>']];
    app.innerHTML = `<aside><a class="word" href="#home" title="Back to the site">KΛVO</a><div class="tabs">${nav.map(([id, t, d]) => `<button type="button" data-tab="${id}">${icon(d)}<span>${t}</span>${id === "requests" && pending.length ? `<em>${pending.length}</em>` : ""}</button>`).join("")}</div><div class="foot"><a href="#home">View site</a><button type="button" id="out">Sign out</button></div></aside>
    <div class="work">
    <section data-panel="overview">${head("Overview", "What's happening in your magazine.", '<button type="button" data-new>Write a review</button>')}
      <div class="stats">${[["reviews", live, "Published"], ["reviews", drafts.length, "Drafts"], ["requests", pending.length, "Pending requests"], ["artists", artists.length, "Artists"]].map(([to, n, t]) => `<button type="button" data-go="${to}"><b>${n}</b><span>${t}</span></button>`).join("")}</div>
      <div class="cols"><div class="card-box"><h3>Continue a draft</h3>${drafts.slice(0, 4).map((r) => `<button type="button" class="line-btn" data-edit="${r.id}"><b>${esc(r.title)}</b><small>${esc(r.artist)}</small></button>`).join("") || empty("No drafts waiting.")}</div>
      <div class="card-box"><h3>New requests</h3>${pending.slice(0, 4).map((m) => `<button type="button" class="line-btn" data-go="requests"><b>${esc(m.song_title)}</b><small>${esc(m.artist)}, ${day(m.created_at)}</small></button>`).join("") || empty("No pending requests.")}</div></div></section>

    <section data-panel="reviews">${head("Reviews", `${live} published, ${drafts.length} draft${drafts.length === 1 ? "" : "s"}`, '<button type="button" data-new>Write a review</button>')}
      <div class="bar">${search("find-reviews", "Search title, artist or genre")}${chips("reviews", [["", "All", reviews.length], ["published", "Published", live], ["draft", "Drafts", drafts.length]])}</div>
      <div id="review-rows">${reviews.map((r) => `<div class="row" data-state="${r.status}">${picture(r.artwork_url)}<div class="info"><b>${esc(r.title)}</b><small>${esc([r.artist, r.category, r.genre].filter(Boolean).join(" · "))}</small></div><span class="pill ${r.status}">${r.status === "draft" ? "Draft" : "Published"}</span>${actions("data-edit", r.id, "reviews")}</div>`).join("") || empty("No reviews yet. Write your first one.")}</div></section>

    <section data-panel="editor">${head('<span id="heading">New review</span>', "Fields marked * are required.")}
      <form id="f" class="editor-grid">
        <div class="card-box">
          ${field("Title *", `<input name="title" required maxlength="200">`)}
          <div class="picker">${field("Artist *", `<input name="artist" autocomplete="off" placeholder="Type an artist name" required>`)}<div id="suggest" hidden></div><div id="chosen"></div></div>
          <div><span class="f">Review</span>${writer("editor", "Review")}</div>
        </div>
        <div class="side">
          <div class="card-box publish"><button name="status" value="published" id="publish">Publish review</button><button class="ghost" name="status" value="draft" id="draft">Save draft</button><p id="msg" role="status"></p></div>
          <div class="card-box">${file("Artwork")}<label class="check"><input type="checkbox" name="is_featured"> Feature on homepage</label></div>
          <div class="card-box">
            ${field("Category *", `<select name="category" required>${types.map(([c]) => `<option>${c}</option>`).join("")}</select>`)}
            <div class="picker">${field("Genre", `<input id="genre-q" autocomplete="off" placeholder="Type, then pick or add">`)}<div id="genre-list" class="suggest" hidden></div><div id="genre-chips" class="chips"></div></div>
            <div class="pair">${field("Score (0 to 5)", `<input name="rating" type="number" min="0" max="5" step="0.01" placeholder="4.69">`)}${field("Verdict", `<select name="verdict"><option value="">Auto</option>${verdicts.map((v, i) => `<option value="${i + 1}">${v}</option>`).join("")}</select>`)}</div>
            ${field("Spotify or YouTube link", `<input name="listening_link" type="url" placeholder="https://">`)}
          </div>
        </div>
      </form></section>

    <section data-panel="collections">${head("Collections", "Group reviews into Best Picks and Features.")}
      <div class="cols"><form id="c" class="card-box"><h3 id="set-heading">New collection</h3>
        ${field("Type", `<select name="kind"><option value="feature">Feature</option><option value="pick">Best Pick</option></select>`)}
        ${field("Title *", `<input name="title" required maxlength="120">`)}${field("Description", `<input name="description">`)}
        <div class="picker">${field("Reviews in this collection", `<input id="pick-q" autocomplete="off" placeholder="Search a title or artist to add">`)}<div id="pick-list" class="suggest" hidden></div><div id="pick-chips" class="chips"></div></div>
        ${file("Artwork")}<label class="check"><input type="checkbox" name="on_home"> Show on homepage</label>
        <div class="buttons"><button type="button" class="ghost" id="set-cancel" hidden>Cancel editing</button><button>Save collection</button></div></form>
      <div>${sets.map((c) => `<div class="row">${picture(c.artwork_url)}<div class="info"><b>${esc(c.title)}</b><small>${c.kind === "pick" ? "Best Pick" : "Feature"} · ${c.review_ids.length} reviews${c.on_home ? " · On homepage" : ""}</small></div>${actions("data-set", c.id, "collections")}</div>`).join("") || empty("No collections yet.")}</div></div></section>

    <section data-panel="artists">${head("Artists", "Every review needs an artist profile.", '<button type="button" id="add-artist">Add artist</button>')}
      <form id="ar" class="card-box narrow-form" hidden>${field("Name *", `<input name="name" required>`)}${field("Bio", `<textarea name="bio" rows="5"></textarea>`)}${file("Photo")}<div class="buttons"><button type="button" class="ghost" id="ar-cancel">Cancel</button><button>Save artist</button></div></form>
      <div class="bar">${search("find-artists", "Search artist")}</div>
      <div id="artist-rows">${artists.map((a) => `<div class="row">${picture(a.image_url, "round")}<div class="info"><b>${esc(a.name)}</b><small>${reviews.filter((r) => r.artist.toLowerCase() === a.name.toLowerCase()).length} reviews</small></div>${actions("data-artist", a.id, "artists")}</div>`).join("") || empty("No artist profiles yet.")}</div></section>

    <section data-panel="about">${head("About page", "The introduction readers see on your About page.")}<form id="a" class="card-box">${writer("about-editor", "About description")}<div class="buttons"><button>Publish</button></div></form></section>

    <section data-panel="requests">${head("Music requests", "What readers want you to hear.")}
      <div class="bar">${chips("requests", [["", "All", requests.length], ...statuses.map((x) => [x, x, requests.filter((m) => m.status === x).length])])}</div>
      <div id="request-rows">${requests.map((m) => `<div class="row" data-state="${m.status}"><div class="info"><b>${esc(m.song_title)}</b><small>${esc([m.artist, m.classification, day(m.created_at)].filter(Boolean).join(" · "))}</small>${m.message ? `<p>${esc(m.message)}</p>` : ""}${m.listening_link ? `<a href="${esc(m.listening_link)}" target="_blank" rel="noopener">Listen</a>` : ""}</div><select data-status="${m.id}" aria-label="Status">${options(statuses, m.status)}</select><button type="button" class="danger" data-del="${m.id}" data-table="music_requests">Delete</button></div>`).join("") || empty("No requests yet.")}</div></section>
    </div>`;
    const $ = (id) => document.getElementById(id);
    const show = (id) => {
      tab = id;
      app.querySelectorAll("[data-panel]").forEach((p) => (p.hidden = p.dataset.panel !== id));
      app.querySelectorAll("aside [data-tab]").forEach((b) => {
        const on = b.dataset.tab === id;
        b.setAttribute("aria-current", on);
        if (on) b.scrollIntoView({ block: "nearest", inline: "nearest" });
      });
      scrollTo(0, 0);
    };
    app.querySelectorAll("[data-tab], [data-go]").forEach((b) => (b.onclick = () => show(b.dataset.tab || b.dataset.go)));
    show(tab);
    $("out").onclick = async () => { await sb.auth.signOut(); location.hash = "home"; };
    // Search box and status chips work together.
    const filter = (inputId, rows, name) => {
      const apply = () => {
        const text = $(inputId)?.value.toLowerCase() || "", state = app.querySelector(`[data-filter="${name}"] [aria-pressed="true"]`)?.dataset.value || "";
        app.querySelectorAll(`${rows} .row`).forEach((el) => (el.hidden = !el.textContent.toLowerCase().includes(text) || (state && el.dataset.state !== state)));
      };
      if ($(inputId)) $(inputId).oninput = apply;
      app.querySelectorAll(`[data-filter="${name}"] button`).forEach((b) => (b.onclick = () => {
        b.parentElement.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
        apply();
      }));
    };
    filter("find-reviews", "#review-rows", "reviews"); filter("find-artists", "#artist-rows"); filter("find-requests", "#request-rows", "requests");
    app.querySelectorAll('input[type="file"]').forEach((el) => (el.onchange = () => preview(el, el.files[0] ? URL.createObjectURL(el.files[0]) : "")));
    unsaved = false;
    ["f", "c", "ar", "a"].forEach((id) => $(id).addEventListener("input", () => (unsaved = true)));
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
      try { await fn(...args); } catch (e) { toast(e.message, true); }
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
        if (cmd !== "createLink") { unsaved = true; return document.execCommand(cmd); }
        if (sel.isCollapsed) return toast("Highlight the words to link");
        const range = sel.getRangeAt(0).cloneRange();
        let url = prompt("Paste the link", "https://")?.trim();
        if (!url || url === "https://") return;
        if (!/^https?:\/\//i.test(url)) url = "https://" + url;
        box.focus(); sel.removeAllRanges(); sel.addRange(range);
        document.execCommand("createLink", false, url);
      };
    });
    const preview = (input, url) => { const img = input.parentElement.querySelector(".shot"); img.hidden = !url; if (url) img.src = url; };
    const fill = (el, data) => { for (const c of el.elements) if (c.name && c.type !== "file" && c.tagName !== "BUTTON" && c.name !== "review_ids") c.type === "checkbox" ? (c.checked = data[c.name]) : (c.value = data[c.name] ?? ""); };
    const on = (attr, fn) => app.querySelectorAll(`[data-${attr}]`).forEach((b) => (b.onclick = () => { fn(b.dataset[attr]); scrollTo(0, 0); }));
    on("edit", (id) => {
      editing = reviews.find((r) => r.id === id); fill($("f"), editing); editor.innerHTML = rich(editing.review_content); chosen(); genres.set(splitGenres(editing.genre));
      preview($("f").elements.file, editing.artwork_url);
      $("heading").textContent = "Edit review";
      if (editing.status === "published") { $("publish").textContent = "Save changes"; $("draft").textContent = "Unpublish"; }
      else { $("publish").textContent = "Publish review"; $("draft").textContent = "Save draft"; }
      show("editor");
    });
    // "Write a review" must start blank, or saving would overwrite the review you edited before.
    const newReview = async () => {
      if (!editing) return show("editor");
      if (unsaved && !confirm("Discard your unsaved changes?")) return;
      tab = "editor"; await render();
    };
    app.querySelectorAll('[data-new]:not(#suggest [data-new]), aside [data-tab="editor"]').forEach((b) => (b.onclick = newReview));
    on("set", (id) => { const c = sets.find((x) => x.id === id); editingSet = id; fill($("c"), c); picks.set(c.review_ids.filter((x) => reviews.some((r) => r.id === x))); preview($("c").elements.file, c.artwork_url); $("set-heading").textContent = "Edit collection"; $("set-cancel").hidden = false; });
    $("set-cancel").onclick = async () => { tab = "collections"; await render(); };
    on("artist", (id) => { editingArtist = artists.find((a) => a.id === id); $("ar").hidden = false; fill($("ar"), editingArtist); preview($("ar").elements.file, editingArtist.image_url); });
    $("ar-cancel").onclick = () => { $("ar").hidden = true; $("ar").reset(); preview($("ar").elements.file, ""); };
    app.querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => {
      if (b.textContent === "Delete") {
        setTimeout(() => (b.textContent = "Delete"), 4000);
        return (b.textContent = "Confirm delete");
      }
      const { error } = await sb.from(b.dataset.table).delete().eq("id", b.dataset.del);
      if (error) return toast(error.message);
      await render(); toast("Deleted");
    }));
    app.querySelectorAll("[data-status]").forEach((s) => (s.onchange = async () => {
      const { error } = await sb.from("music_requests").update({ status: s.value }).eq("id", s.dataset.status);
      if (error) return toast(error.message, true);
      tab = "requests"; await render(); toast("Status updated");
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
    const openArtist = (value) => { editingArtist = null; $("ar").reset(); preview($("ar").elements.file, ""); $("ar").elements.name.value = value; $("ar").hidden = false; show("artists"); $("ar").elements.name.focus(); };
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
function toast(text, bad = false) {
  const t = document.createElement("div");
  t.className = bad ? "toast bad" : "toast"; t.setAttribute("role", "status"); t.textContent = text;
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
  unsaved = false;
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
  if (page !== "search") closeSearch();
  app.className = page === "home" ? "home" : page === "admin" ? "admin" : ["kavo-desk", "forgot", "reset"].includes(page) ? "auth" : "";
  try { await (Object.hasOwn(pages, page) ? pages[page] : pages.home)(arg); }
  catch (err) { app.innerHTML = `<div class="empty"><p>This page couldn't load: ${esc(err.message)}</p><button onclick="location.reload()">Try again</button></div>`; }
  document.body.classList.remove("loading");
}
// ---------- search: expands over the current page ----------
const searcher = document.getElementById("searcher"), findForm = document.getElementById("find"), results = document.getElementById("results");
let index = null;
const avatar = (a) => a.image_url ? `<img src="${esc(a.image_url)}" alt="">` : `<i>${esc(a.name[0].toUpperCase())}</i>`;
const thumb = (r) => r.artwork_url ? `<img src="${esc(r.artwork_url)}" alt="">` : `<i>K</i>`;
function drawResults() {
  const text = findForm.q.value.trim(), q = text.toLowerCase();
  results.hidden = !q;
  if (!q) return;
  if (!index) return void (results.innerHTML = `<p class="muted">Searching…</p>`);
  const [list, profiles] = index;
  const count = (a) => list.filter((r) => r.artist.toLowerCase() === a.name.toLowerCase()).length;
  const people = profiles.filter((a) => count(a) && a.name.toLowerCase().includes(q)).slice(0, 4);
  const found = list.filter((r) => `${r.title} ${r.artist} ${r.genre}`.toLowerCase().includes(q));
  const row = (href, image, title, sub, cls = "") => `<a href="${href}">${image.replace(/^<(img|i)/, `<$1 class="${cls}"`)}<span><b>${esc(title)}</b><small>${esc(sub)}</small></span></a>`;
  results.innerHTML = (people.length ? `<h3>Artists</h3>${people.map((a) => row(`#artists/${encodeURIComponent(a.name)}`, avatar(a), a.name, `${count(a)} review${count(a) === 1 ? "" : "s"}`, "round")).join("")}` : "")
    + (found.length ? `<h3>Reviews</h3>${found.slice(0, 8).map((r) => row(`#review/${esc(r.slug)}`, thumb(r), r.title, `${r.artist} · ${plural[r.category]}`)).join("")}${found.length > 8 ? `<p class="muted">Showing 8 of ${found.length}. Keep typing to narrow it down.</p>` : ""}` : "")
    || `<p class="muted">No results for “${esc(text)}”.</p>`;
}
async function openSearch() {
  if (searcher.open) return;
  closeMenu();
  searcher.style.setProperty("--top", `${Math.max(0, document.querySelector("header nav").getBoundingClientRect().top)}px`);
  findForm.reset(); results.hidden = true;
  searcher.showModal(); findForm.q.focus();
  try { index = await Promise.all([published(), artistList()]); drawResults(); }
  catch { results.hidden = false; results.innerHTML = `<p class="muted">Search isn't available right now. Try again.</p>`; }
}
function closeSearch() {
  if (!searcher.open) return;
  searcher.close();
  if (location.hash === "#search") history.replaceState(null, "", "#home");
}
document.querySelector(".find-btn").addEventListener("click", (e) => { e.preventDefault(); openSearch(); });
document.getElementById("find-close").onclick = closeSearch;
findForm.q.oninput = drawResults;
// A search input would use Escape to clear itself first; close the bar right away instead.
findForm.q.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); closeSearch(); } });
findForm.onsubmit = (e) => { e.preventDefault(); results.querySelector("a")?.click(); };
searcher.addEventListener("cancel", (e) => { e.preventDefault(); closeSearch(); });
searcher.onclick = (e) => { if (e.target === searcher || e.target.closest("a")) closeSearch(); };
searcher.onkeydown = (e) => {
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  const links = [...results.querySelectorAll("a")];
  if (!links.length) return;
  e.preventDefault();
  const at = links.indexOf(document.activeElement), next = at + (e.key === "ArrowDown" ? 1 : -1);
  (next < 0 ? findForm.q : links[Math.min(next, links.length - 1)]).focus();
};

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
  if (e.key === "/" && !["admin", "kavo-desk"].includes(document.body.dataset.page) && !e.target.closest("input, textarea, select, [contenteditable]")) { e.preventDefault(); openSearch(); }
});
addEventListener("hashchange", () => { scrollTo(0, 0); render(); });
render();
