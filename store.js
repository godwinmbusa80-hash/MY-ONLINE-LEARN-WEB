// All saving and loading happens here. The rest of the site only talks to "Store".
const online = Boolean(CONFIG.supabaseUrl && CONFIG.supabaseKey);

/* ---------- DEMO MODE: saved inside this browser (IndexedDB) ---------- */
function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("phantombillz", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("songs", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Run one action on the "songs" store and wait until it is finished
async function dbRun(mode, action) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("songs", mode);
    const request = action(tx.objectStore("songs"));
    tx.oncomplete = () => { db.close(); resolve(request.result); };
    tx.onerror = tx.onabort = () => { db.close(); reject(tx.error); };
  });
}

const getSong = id => dbRun("readonly", s => s.get(id));
const putSong = song => dbRun("readwrite", s => s.put(song));

const DemoStore = {
  async songs() {
    const list = await dbRun("readonly", s => s.getAll());
    return list
      .sort((a, b) => b.created - a.created)
      .map(song => ({
        ...song,
        audioUrl: URL.createObjectURL(song.audio),
        coverUrl: song.cover ? URL.createObjectURL(song.cover) : ""
      }));
  },
  async upload(title, audio, cover) {
    await putSong({ id: String(Date.now()), created: Date.now(), title, audio, cover, likes: 0, comments: [] });
  },
  async removeSong(song) {
    await dbRun("readwrite", s => s.delete(song.id));
  },
  async toggleLike(id, liked) {
    const song = await getSong(id);
    song.likes = Math.max(0, song.likes + (liked ? 1 : -1));
    await putSong(song);
    return song.likes;
  },
  async comments(id) {
    return (await getSong(id)).comments;
  },
  async addComment(id, name, text) {
    const song = await getSong(id);
    song.comments.push({ id: String(Date.now()), name, text, created: Date.now() });
    await putSong(song);
  },
  async removeComment(songId, commentId) {
    const song = await getSong(songId);
    song.comments = song.comments.filter(c => c.id !== commentId);
    await putSong(song);
  },
  async isArtist() { return true; } // in demo mode you are the artist
};

/* ---------- ONLINE MODE: shared by everyone (Supabase) ---------- */
let client;
if (online) client = supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey);

// Stop with an error message if Supabase reports a problem
function check({ data, error }) {
  if (error) throw error;
  return data;
}

// Each browser gets a random ID so it can like a song only once
function visitorId() {
  let id = localStorage.getItem("visitorId");
  if (!id) {
    id = Date.now().toString(36) + Math.random().toString(36).slice(2);
    localStorage.setItem("visitorId", id);
  }
  return id;
}

const publicUrl = path => client.storage.from("media").getPublicUrl(path).data.publicUrl;

async function uploadFile(file) {
  const extension = file.name.split(".").pop().toLowerCase();
  const path = Date.now() + "-" + Math.random().toString(36).slice(2) + "." + extension;
  check(await client.storage.from("media").upload(path, file));
  return path;
}

const OnlineStore = {
  async songs() {
    const rows = check(await client.from("songs").select("*").order("created_at", { ascending: false }));
    return rows.map(row => ({
      ...row,
      id: String(row.id),
      audioUrl: publicUrl(row.audio_path),
      coverUrl: row.cover_path ? publicUrl(row.cover_path) : ""
    }));
  },
  async upload(title, audio, cover) {
    const audio_path = await uploadFile(audio);
    const cover_path = cover ? await uploadFile(cover) : null;
    check(await client.from("songs").insert({ title, audio_path, cover_path }));
  },
  async removeSong(song) {
    check(await client.from("songs").delete().eq("id", song.id));
    check(await client.storage.from("media").remove([song.audio_path, song.cover_path].filter(Boolean)));
  },
  async toggleLike(id) {
    return check(await client.rpc("toggle_like", { p_song: Number(id), p_visitor: visitorId() }));
  },
  async comments(id) {
    const rows = check(await client.from("comments").select("*").eq("song_id", id).order("created_at"));
    return rows.map(r => ({ id: r.id, name: r.name, text: r.body, created: r.created_at }));
  },
  async addComment(id, name, text) {
    check(await client.from("comments").insert({ song_id: Number(id), name, body: text }));
  },
  async removeComment(songId, commentId) {
    check(await client.from("comments").delete().eq("id", commentId));
  },
  async isArtist() {
    const { data } = await client.auth.getSession();
    if (!data.session) return false;
    return check(await client.rpc("is_artist"));
  },
  async login(email, password) {
    check(await client.auth.signInWithPassword({ email, password }));
  },
  async logout() {
    check(await client.auth.signOut());
  }
};

const Store = online ? OnlineStore : DemoStore;
