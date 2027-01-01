const sb = SUPABASE_URL && SUPABASE_ANON_KEY ? supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { flowType: "pkce" } }) : null;
const app = document.getElementById("app");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const base = location.origin + location.pathname;
const svg = (body) => "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${body}</svg>`);
const rect = (c, x = 0, y = 0, w = 100, h = 100) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
const dot = (c, x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const covers = [
  rect("#e2dacd") + rect("#1F2F5D", 0, 62) + dot("#ee6c4a", 50, 62, 27),
  rect("#ebebf0") + rect("#f0bd46", 50) + [-60, -30, 0, 30, 60, 90, 120].map((x) => `<path d="M${x} 100L${x + 100} 0h13L${x + 13} 100z" fill="#1F2F5D"/>`).join(""),
  rect("#c6e3d1") + [115, 85, 55, 25].map((r) => `<circle cx="100" cy="100" r="${r}" fill="none" stroke="#154a42" stroke-width="14"/>`).join(""),
  rect("#231c2e") + rect("#a8263c", 0, 0, 38) + dot("#f5e9d3", 68, 34, 20),
  rect("#1b1a1e") + Array.from({ length: 64 }, (_, i) => (i + (i >> 3)) % 2 ? "" : rect("#e86f9e", (i % 8) * 12.5, (i >> 3) * 12.5, 12.5, 12.5)).join(""),
].map(svg);
const sample = [["Paper Lanterns", "Sample Artist One", "Album", "Dream pop", 8.4, "01-01"], ["Night Bus Home", "The Placeholders", "EP", "Indie rock", 7.6, "12-28"], ["Green Room", "Demo Choir", "Single", "Folk", 7.9, "12-24"], ["Small Hours", "Example & the Tests", "Album", "R&B", 8.8, "12-20"], ["Checkerboard", "Mock Orchid", "Single", "Electronic", 6.9, "12-12"]]
  .map(([title, artist, category, genre, rating, d], i) => ({ slug: "sample-" + i, title, artist, category, genre, rating, status: "published", is_featured: [0, 1, 3].includes(i), artwork_url: covers[i], published_at: (i ? "2026-" : "2027-") + d, review_content: "Sample text only, not a real review." }));
const plural = { Album: "Albums", EP: "EPs", Single: "Singles", Feature: "Features" };

async function published() {
  if (!sb) return sample;
  const { data, error } = await sb.from("reviews").select("*").eq("status", "published").order("published_at", { ascending: false });
  if (error) throw error;
  return data;
}
const art = (r) => r.artwork_url ? `<img class="art" src="${esc(r.artwork_url)}" alt="Artwork for ${esc(r.title)} by ${esc(r.artist)}">` : `<div class="art">KAVO</div>`;
const meta = (r) => `<small class="meta"><b>${plural[r.category]}</b><span>${esc(r.genre)}</span><span>${new Date(r.published_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</span></small>`;
const score = (r) => r.rating == null ? "" : `<span class="score">${Number(r.rating).toFixed(1)}<i>/10</i></span>`;
const card = (r) => `<a class="card" href="#review/${esc(r.slug)}">${art(r)}<div class="top"><h3>${esc(r.title)}</h3>${score(r)}</div><div class="muted">${esc(r.artist)}</div>${meta(r)}</a>`;
const section = (title, body, soft = "", link = "") => `<section class="${soft}"><div class="head"><h2>${title}</h2>${link}</div>${body}</section>`;
const grid = (list) => list.length ? `<div class="grid">${list.map(card).join("")}</div>` : `<p class="muted">Wala pang review dito.</p>`;
const input = (name, label, type = "text", extra = "required") => `<input name="${name}" type="${type}" placeholder="${label}" aria-label="${label}" ${extra}>`;
const options = (list, sel) => list.map((o) => `<option ${o === sel ? "selected" : ""}>${o}</option>`).join("");
const say = (msg) => { const el = document.getElementById("msg"); if (el) el.textContent = msg; };

function onSubmit(id, fn) {
  document.getElementById(id).onsubmit = async (e) => {
    e.preventDefault();
    const form = e.target, button = form.querySelector("button");
    if (!sb) return say("Hindi pa nakakabit ang Supabase (config.js).");
    button.disabled = true; say("Sandali…");
    try { await fn(Object.fromEntries(new FormData(form)), form); }
    catch (err) { say(err.message); }
    button.disabled = false;
  };
}
const ok = ({ data, error }) => { if (error) throw error; return data; };

let tab = "overview";
const pages = {
  async home() {
    const list = await published();
    const picks = list.filter((r) => r.is_featured), lead = picks[0] || list[0];
    const more = `<a href="#reviews">All reviews</a>`;
    const row = (r) => `<a class="line" href="#review/${esc(r.slug)}">${art(r)}<div><h3>${esc(r.title)}</h3><div class="muted">${esc(r.artist)}</div>${meta(r)}</div>${score(r)}</a>`;
    app.innerHTML = `<section class="hero"><div><h1>Music, heard<br>and reviewed.</h1><p class="muted">Albums, EPs and singles, listened to closely and written about honestly by one independent voice.</p><a class="btn" href="#reviews">Read the reviews</a> <a class="btn ghost" href="#request">Request a review</a></div><div class="stack">${list.slice(1, 4).map(art).join("")}</div></section>
    ${lead ? `<section class="feature">${art(lead)}<div><p>Featured review</p><h2>${esc(lead.title)}</h2><h3>${esc(lead.artist)}</h3><p>${esc(lead.seo_description || lead.review_content.slice(0, 140))}</p>${score(lead)}${meta(lead)}<p><a class="btn light" href="#review/${esc(lead.slug)}">Read the review</a></p></div></section>` : ""}
    ${section("Latest reviews", grid(list.filter((r) => r !== lead && r.category !== "Feature").slice(0, 4)), "", more)}
    ${picks.length ? section("Editor's picks", grid(picks.slice(0, 3)), "soft") : ""}
    ${section("Recently published", list.slice(0, 5).map(row).join(""), "", more)}
    ${list.some((r) => !r.is_featured) ? section("Music discoveries", grid(list.filter((r) => !r.is_featured).slice(0, 4)), "soft") : ""}
    <section class="cta"><h2>Got something I should<br>listen to? Send it my way.</h2><p>No account needed. A title, an artist and a link are enough.</p><a class="btn light" href="#request">Request a review</a></section>`;
  },
  async reviews(cat) {
    const list = await published();
    app.innerHTML = `<h1>Reviews</h1><form id="filter" class="grid">${input("q", "Search title or artist", "search", "")}
      <select name="category" aria-label="Category"><option value="">All categories</option>${options(["Album", "EP", "Single", "Feature"], cat)}</select>
      <select name="genre" aria-label="Genre"><option value="">All genres</option>${options([...new Set(list.map((r) => esc(r.genre)).filter(Boolean))])}</select>
      <select name="sort" aria-label="Sort"><option value="new">Newest</option><option value="old">Oldest</option><option value="top">Highest rated</option></select></form><div id="results"></div>`;
    const f = document.getElementById("filter");
    const draw = () => {
      const { q, category, genre, sort } = Object.fromEntries(new FormData(f));
      const found = list.filter((r) => `${r.title} ${r.artist}`.toLowerCase().includes(q.toLowerCase()) && (!category || r.category === category) && (!genre || r.genre === genre));
      if (sort === "old") found.reverse();
      if (sort === "top") found.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
      document.getElementById("results").innerHTML = grid(found);
    };
    f.category.value = cat || ""; f.oninput = draw; f.onsubmit = (e) => e.preventDefault(); draw();
  },
  async review(slug) {
    const r = (await published()).find((x) => x.slug === slug);
    if (!r) return (app.innerHTML = "<h1>Review not found</h1>");
    document.title = `${r.title} by ${r.artist} | KAVO Reviews`;
    app.innerHTML = `<article class="narrow">${art(r)}<h1>${esc(r.title)}</h1><h2>${esc(r.artist)}</h2><p class="muted">${score(r)} ${meta(r)}</p>
      <div class="body">${esc(r.review_content)}</div>${r.listening_link ? `<p><a href="${esc(r.listening_link)}" target="_blank" rel="noopener">Listen to this release</a></p>` : ""}</article>`;
  },
  about() {
    app.innerHTML = `<div class="narrow"><h1>About KAVO</h1><p class="body">KAVO Reviews is an independent digital music magazine dedicated to exploring, reviewing, and celebrating music. One owner and editor writes and publishes every review, with honest opinions and musical insight.</p></div>`;
  },
  request() {
    app.innerHTML = `<div class="narrow"><h1>Got a record in mind?</h1><p>Let KAVO hear it.</p><form id="f">${input("song_title", "Song or album title")}${input("artist", "Artist name")}${input("listening_link", "Spotify or YouTube link", "url")}
      <textarea name="message" rows="4" maxlength="1000" placeholder="Message (optional)" aria-label="Message"></textarea><input name="website" hidden tabindex="-1"><button>Send request</button></form><p id="msg" role="status"></p></div>`;
    onSubmit("f", async ({ website, ...v }, form) => {
      if (!website) ok(await sb.from("music_requests").insert(v));
      form.reset(); say("Natanggap na ang request mo. Salamat!");
    });
  },
  signup() { auth("Admin Sign Up", input("full_name", "Full name") + input("email", "Email", "email") + input("password", "Password", "password", "required minlength=10") + input("confirm", "Confirm password", "password") + input("setup_code", "Setup code", "password"), "Create account", async (v) => {
    if (v.password !== v.confirm) throw Error("Hindi magkapareho ang password.");
    ok(await sb.auth.signUp({ email: v.email, password: v.password, options: { emailRedirectTo: base, data: { full_name: v.full_name, setup_code: v.setup_code } } }));
    say("I-check ang email mo para ma-confirm, tapos mag-log in.");
  }); },
  async login() {
    const exists = sb && ok(await sb.rpc("admin_exists"));
    auth("Admin Login", input("email", "Email", "email") + input("password", "Password", "password"), "Log in", async (v) => {
      ok(await sb.auth.signInWithPassword(v)); location.hash = "admin";
    }, `${exists ? "" : '<p><a href="#signup">Admin Sign Up</a></p>'}<p><a href="#forgot">Forgot password?</a></p>`);
  },
  forgot() { auth("Forgot password", input("email", "Email", "email"), "Send reset link", async (v) => {
    ok(await sb.auth.resetPasswordForEmail(v.email, { redirectTo: base + "#reset" })); say("Check your email.");
  }); },
  reset() { auth("New password", input("password", "New password", "password", "required minlength=10"), "Save password", async (v) => {
    ok(await sb.auth.updateUser(v)); location.hash = "admin";
  }); },
  async admin() {
    if (!sb || !ok(await sb.rpc("is_admin"))) return (location.hash = "login");
    const reviews = ok(await sb.from("reviews").select("*").order("created_at", { ascending: false }));
    const requests = ok(await sb.from("music_requests").select("*").order("created_at", { ascending: false }));
    const drafts = reviews.filter((r) => r.status === "draft").length;
    const published = reviews.length - drafts;
    const day = (d) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
    const badge = (t) => `<em class="badge ${t}">${t}</em>`;
    const empty = (t) => `<p class="muted">${t}</p>`;
    const activity = [...reviews.map((r) => [r.updated_at, `Review: ${esc(r.title)}`]), ...requests.map((m) => [m.created_at, `Request: ${esc(m.song_title)}`])].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 6);
    const line = (a, b) => `<div class="row"><span>${a}</span><small class="muted">${b}</small></div>`;
    app.innerHTML = `<aside><a class="logo" href="#home">KAVO</a>${[["overview", "Overview"], ["reviews", "Reviews"], ["editor", "Write a review"], ["requests", "Requests"]].map(([id, t]) => `<button data-tab="${id}">${t}</button>`).join("")}<a href="#home">View site</a><button id="out">Sign out</button></aside>
    <div class="work">
      <section data-panel="overview"><h2>Overview</h2>
        <div class="stats">${[["Published", published], ["Drafts", drafts], ["Requests", requests.length]].map(([t, n]) => `<div class="box"><b>${n}</b>${t}</div>`).join("")}</div>
        <button data-tab="editor">Write a review</button>
        <div class="cols"><div class="box"><h3>Recent activity</h3>${activity.map(([d, t]) => line(t, day(d))).join("") || empty("No activity yet.")}</div>
        <div class="box"><h3>Recently published</h3>${reviews.filter((r) => r.status === "published").slice(0, 6).map((r) => line(esc(r.title), day(r.published_at))).join("") || empty("Nothing published yet.")}</div></div></section>
      <section data-panel="reviews"><h2>Reviews</h2><div class="box">${reviews.map((r) => `<div class="row"><span><b>${esc(r.title)}</b><br><small class="muted">${esc(r.artist)}, ${esc(r.category)}</small></span>${badge(r.status)}<button class="ghost" data-edit="${r.id}">Edit</button><button class="ghost" data-del="${r.id}" data-table="reviews">Delete</button></div>`).join("") || empty("No reviews yet. Write your first one.")}</div></section>
      <section data-panel="editor"><h2 id="heading">New review</h2><form id="f" class="box two">${input("title", "Title")}${input("artist", "Artist")}<select name="category" aria-label="Category">${options(["Album", "EP", "Single", "Feature"])}</select>
        ${input("genre", "Genre", "text", "")}${input("rating", "Rating (0 to 10)", "number", "min=0 max=10 step=0.1")}${input("listening_link", "Spotify or YouTube link", "url", "")}
        <label class="wide">Artwork (max 4 MB) <input name="file" type="file" accept="image/jpeg,image/png,image/webp"></label>
        <textarea class="wide" name="review_content" rows="14" placeholder="Write the review" aria-label="Review"></textarea>
        <label><input type="checkbox" name="is_featured" style="width:auto"> Feature on homepage</label><select name="status" aria-label="Status">${options(["draft", "published"])}</select><button class="wide">Save review</button></form><p id="msg" role="status"></p></section>
      <section data-panel="requests"><h2>Music requests</h2><div class="box">${requests.map((m) => `<div class="row"><span><b>${esc(m.song_title)}</b>, ${esc(m.artist)}<br><a href="${esc(m.listening_link)}" target="_blank" rel="noopener">Listen</a><br><small class="muted">${esc(m.message)}</small></span><select data-status="${m.id}" aria-label="Status">${options(["Pending", "On Queue", "Listening", "Reviewed", "Declined"], m.status)}</select><button class="ghost" data-del="${m.id}" data-table="music_requests">Delete</button></div>`).join("") || empty("No requests yet.")}</div></section>
    </div>`;
    const show = (id) => {
      tab = id;
      app.querySelectorAll("[data-panel]").forEach((p) => (p.hidden = p.dataset.panel !== id));
      app.querySelectorAll("aside [data-tab]").forEach((b) => b.setAttribute("aria-current", b.dataset.tab === id));
    };
    app.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => show(b.dataset.tab)));
    show(tab);
    let editing = null;
    document.getElementById("out").onclick = async () => { await sb.auth.signOut(); location.hash = "home"; };
    app.querySelectorAll("[data-edit]").forEach((b) => b.onclick = () => {
      editing = reviews.find((r) => r.id === b.dataset.edit);
      const f = document.getElementById("f");
      for (const el of f.elements) if (el.name && el.type !== "file") el.type === "checkbox" ? (el.checked = editing.is_featured) : (el.value = editing[el.name] ?? "");
      document.getElementById("heading").textContent = "Edit review"; show("editor"); scrollTo(0, 0);
    });
    app.querySelectorAll("[data-del]").forEach((b) => b.onclick = async () => {
      if (b.textContent === "Delete") return (b.textContent = "Confirm delete");
      const { error } = await sb.from(b.dataset.table).delete().eq("id", b.dataset.del);
      error ? say(error.message) : render();
    });
    app.querySelectorAll("[data-status]").forEach((s) => s.onchange = async () => {
      const { error } = await sb.from("music_requests").update({ status: s.value }).eq("id", s.dataset.status);
      if (error) alert(error.message);
    });
    onSubmit("f", async ({ file, ...v }) => {
      v.is_featured = !!v.is_featured; v.rating = v.rating || null; v.listening_link = v.listening_link || null;
      if (file.size) {
        const path = `${crypto.randomUUID()}.${file.type.split("/")[1]}`;
        ok(await sb.storage.from("artwork").upload(path, file));
        v.artwork_url = sb.storage.from("artwork").getPublicUrl(path).data.publicUrl;
      }
      v.updated_at = new Date().toISOString();
      if (v.status === "published" && editing?.status !== "published") v.published_at = new Date().toISOString();
      if (!editing) v.slug = `${v.artist}-${v.title}`.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-") + "-" + Date.now().toString(36);
      ok(await (editing ? sb.from("reviews").update(v).eq("id", editing.id) : sb.from("reviews").insert(v)));
      render();
    });
  },
};
function auth(title, fields, label, fn, after = "") {
  app.innerHTML = `<div class="narrow"><h1>${title}</h1><form id="f">${fields}<button>${label}</button></form><p id="msg" role="status"></p>${after}</div>`;
  onSubmit("f", fn);
}
async function render() {
  const [page, arg] = (location.hash.slice(1) || "home").split("/");
  document.title = "KAVO Reviews";
  app.className = page === "home" ? "home" : page === "admin" ? "admin" : ["login", "signup", "forgot", "reset"].includes(page) ? "auth" : "";
  try { await (Object.hasOwn(pages, page) ? pages[page] : pages.home)(arg); }
  catch (err) { app.textContent = "May problema sa pag-load: " + err.message; }
}
addEventListener("hashchange", () => { scrollTo(0, 0); render(); });
render();
