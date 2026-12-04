const page = document.body.dataset.page;
const $ = selector => document.querySelector(selector);

// Create an element. textContent keeps visitors from injecting code in comments.
function make(tag, className = "", text = "") {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

function toast(message) {
  const box = make("div", "toast", message);
  box.setAttribute("role", "status");
  document.body.append(box);
  setTimeout(() => box.remove(), 3500);
}

// Run a task and show a friendly message if it fails
async function safely(task) {
  try {
    await task();
  } catch (error) {
    console.error(error);
    toast("Something went wrong: " + error.message);
  }
}

/* ---------- Header and footer (written once, used on every page) ---------- */
function buildLayout() {
  const links = [["home", "index.html", "Home"], ["music", "music.html", "Music"],
                 ["about", "about.html", "About"], ["contact", "contact.html", "Contact"]];
  $("#header").innerHTML = `
    <nav>
      <a class="logo" href="index.html">PHANTOM billz</a>
      <button class="btn outline small menu-btn">Menu</button>
      <div class="links">
        ${links.map(([id, url, name]) => `<a href="${url}" class="${id === page ? "active" : ""}">${name}</a>`).join("")}
      </div>
    </nav>`;
  $(".menu-btn").onclick = () => $(".links").classList.toggle("open");
  $("#footer").innerHTML = `&copy; ${new Date().getFullYear()} Phantom billz. All rights reserved.
    &middot; <a href="admin.html">Artist login</a>`;
}

/* ---------- Songs ---------- */
const likedKey = id => "liked-" + id;

function songCard(song, isArtist) {
  const card = make("article", "card");
  card.id = "song-" + song.id;
  card.dataset.title = song.title.toLowerCase();

  let cover;
  if (song.coverUrl) {
    cover = make("img", "cover");
    cover.src = song.coverUrl;
    cover.alt = "Cover of " + song.title;
  } else {
    cover = make("div", "cover", "PB");
  }

  const player = make("audio");
  player.controls = true;
  player.preload = "none";
  player.src = song.audioUrl;

  // Like
  let liked = localStorage.getItem(likedKey(song.id)) === "yes";
  const likeButton = make("button", "btn small outline");
  const showLikes = count => {
    likeButton.textContent = (liked ? "♥ " : "♡ ") + count;
    likeButton.classList.toggle("liked", liked);
    likeButton.setAttribute("aria-label", (liked ? "Unlike. " : "Like. ") + count + " likes");
  };
  showLikes(song.likes);
  likeButton.onclick = () => safely(async () => {
    likeButton.disabled = true;
    try {
      const count = await Store.toggleLike(song.id, !liked);
      liked = !liked;
      localStorage.setItem(likedKey(song.id), liked ? "yes" : "no");
      showLikes(count);
    } finally {
      likeButton.disabled = false;
    }
  });

  // Share
  const shareButton = make("button", "btn small outline", "Share");
  shareButton.onclick = () => shareSong(song);

  // Download
  const downloadButton = make("button", "btn small", "Download");
  downloadButton.onclick = () => safely(() => downloadSong(song));

  // Comments
  const commentButton = make("button", "btn small outline", "Comments");
  const area = make("div", "comments");
  area.hidden = true;
  commentButton.onclick = () => {
    area.hidden = !area.hidden;
    if (!area.hidden) safely(() => showComments(song, area, isArtist));
  };

  const actions = make("div", "actions");
  actions.append(likeButton, commentButton, shareButton, downloadButton);

  if (isArtist) {
    const deleteButton = make("button", "btn small outline", "Delete song");
    deleteButton.onclick = () => safely(async () => {
      if (!confirm(`Delete "${song.title}"?`)) return;
      await Store.removeSong(song);
      card.remove();
    });
    actions.append(deleteButton);
  }

  card.append(cover, make("h3", "", song.title), player, actions, area);
  return card;
}

async function shareSong(song) {
  const url = new URL("music.html#song-" + song.id, location.href).href;
  try {
    if (navigator.share) {
      await navigator.share({ title: song.title + " by Phantom billz", url });
    } else {
      await navigator.clipboard.writeText(url);
      toast("Link copied!");
    }
  } catch (error) {
    if (error.name !== "AbortError") prompt("Copy this link:", url);
  }
}

async function downloadSong(song) {
  toast("Preparing download...");
  const response = await fetch(song.audioUrl);
  if (!response.ok) throw new Error("File could not be downloaded");
  const blob = await response.blob();
  const link = make("a");
  link.href = URL.createObjectURL(blob);
  const type = blob.type.includes("wav") ? "wav" : blob.type.includes("mp4") ? "m4a" : "mp3";
  link.download = "Phantom billz - " + song.title + "." + type;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

async function showComments(song, area, isArtist) {
  const comments = await Store.comments(song.id);
  area.replaceChildren();

  if (!comments.length) area.append(make("p", "", "No comments yet. Be the first!"));

  comments.forEach(comment => {
    const box = make("div", "comment");
    box.append(
      make("strong", "", comment.name + " "),
      make("small", "", new Date(comment.created).toLocaleDateString()),
      make("div", "", comment.text)
    );
    if (isArtist) {
      const remove = make("button", "btn small outline", "Remove");
      remove.onclick = () => safely(async () => {
        await Store.removeComment(song.id, comment.id);
        await showComments(song, area, isArtist);
      });
      box.append(remove);
    }
    area.append(box);
  });

  const form = make("form");
  form.innerHTML = `
    <input name="name" placeholder="Your name" maxlength="40" required aria-label="Your name">
    <textarea name="text" placeholder="Write a comment..." maxlength="500" required aria-label="Comment"></textarea>
    <button class="btn small">Post comment</button>`;
  form.onsubmit = event => {
    event.preventDefault();
    const name = form.elements.namedItem("name").value.trim();
    const text = form.elements.namedItem("text").value.trim();
    if (!name || !text) return;
    const button = form.querySelector("button");
    button.disabled = true;
    safely(async () => {
      await Store.addComment(song.id, name, text);
      await showComments(song, area, isArtist);
    }).finally(() => button.disabled = false);
  };
  area.append(form);
}

async function loadSongs() {
  const list = $("#songs");
  const isArtist = await Store.isArtist();
  let songs = await Store.songs();
  if (list.dataset.limit) songs = songs.slice(0, Number(list.dataset.limit));

  if (!songs.length) {
    list.textContent = "No songs yet. Check back soon!";
    return;
  }
  list.replaceChildren(...songs.map(song => songCard(song, isArtist)));

  // Jump to a shared song
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();

  const search = $("#search");
  if (search) {
    search.oninput = () => {
      const words = search.value.trim().toLowerCase();
      list.querySelectorAll(".card").forEach(card => card.hidden = !card.dataset.title.includes(words));
    };
  }
}

// Only one song plays at a time
document.addEventListener("play", event => {
  document.querySelectorAll("audio").forEach(audio => {
    if (audio !== event.target) audio.pause();
  });
}, true);

/* ---------- Contact page ---------- */
function setupContact() {
  const items = [
    ["Email", CONFIG.email, "mailto:" + CONFIG.email],
    ["Phone", CONFIG.phone, "tel:" + CONFIG.phone.replace(/\s/g, "")],
    ["WhatsApp", "Chat now", "https://wa.me/" + CONFIG.whatsapp],
    ...Object.entries(CONFIG.socials).map(([name, url]) => [name, "Follow", url])
  ];
  items.forEach(([label, text, url]) => {
    const item = make("li", "", label + ": ");
    const link = make("a", "", text);
    link.href = url;
    item.append(link);
    $("#contacts").append(item);
  });

  $("#contact-form").onsubmit = event => {
    event.preventDefault();
    const data = new FormData(event.target);
    location.href = "mailto:" + CONFIG.email +
      "?subject=" + encodeURIComponent("Website message from " + data.get("name")) +
      "&body=" + encodeURIComponent(data.get("message"));
  };
}

/* ---------- Artist studio ---------- */
async function setupAdmin() {
  const loginForm = $("#login-form");

  async function refresh() {
    const isArtist = await Store.isArtist();
    $("#studio").hidden = !isArtist;
    loginForm.hidden = isArtist;
    $("#logout").hidden = !online;
  }

  $("#mode-note").textContent = online ? "" :
    "Demo mode: songs are saved only in this browser. See README.md to go online.";

  loginForm.onsubmit = event => {
    event.preventDefault();
    const data = new FormData(loginForm);
    safely(async () => {
      await Store.login(data.get("email"), data.get("password"));
      loginForm.reset();
      await refresh();
      if ($("#studio").hidden) toast("This account is not registered as the artist.");
    });
  };

  $("#logout").onclick = () => safely(async () => {
    await Store.logout();
    await refresh();
  });

  $("#upload-form").onsubmit = event => {
    event.preventDefault();
    const form = event.target;
    const button = form.querySelector("button");
    const title = form.elements.namedItem("title").value.trim();
    const audio = form.elements.namedItem("audio").files[0];
    const cover = form.elements.namedItem("cover").files[0] || null;
    if (!title) return toast("Please enter a title.");

    button.disabled = true;
    button.textContent = "Uploading...";
    safely(async () => {
      await Store.upload(title, audio, cover);
      form.reset();
      toast("Song uploaded!");
    }).finally(() => {
      button.disabled = false;
      button.textContent = "Upload";
    });
  };

  await refresh();
}

/* ---------- Start ---------- */
buildLayout();
if ($("#songs")) safely(loadSongs);
if (page === "contact") setupContact();
if (page === "admin") safely(setupAdmin);
