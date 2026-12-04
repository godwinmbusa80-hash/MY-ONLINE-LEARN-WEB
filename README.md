# Phantom Bills website

## 1. Run it on your computer
1. Unzip the folder and open it in VS Code (File > Open Folder).
2. Install the "Live Server" extension.
3. Right-click `index.html` and choose "Open with Live Server".
4. Click "Artist login" at the bottom of the page and upload a song.

This is DEMO MODE: songs, likes and comments stay in your browser only.

## 2. Make it work for everyone
1. Create a free project at https://supabase.com
2. Open the SQL Editor, paste all of `setup.sql`, and run it once.
3. In Authentication, add a user with your friend's email and a strong password
   (mark the email as confirmed).
4. Copy that user's ID, then run this in the SQL Editor:

       insert into artists (user_id) values ('PASTE-USER-ID-HERE');

5. Copy the Project URL and the publishable (or anon) key into `config.js`.
   Never put the secret or service_role key in your website.
6. Reload the site and log in on the Artist login page.

Menu names in Supabase may change over time. Free plans have storage and
usage limits, so check them and keep MP3 files small.

## 3. Publish it
Upload the folder to a static host such as Netlify, Cloudflare Pages or
GitHub Pages. You will get a web address to share.

## 4. Before launch
- Put real contacts in `config.js` and the real story in `about.html`.
- Change colours at the top of `style.css`.
- Only upload music and pictures your friend has the rights to share.
- Anyone can post comments without an account, so check them often.
  Likes are limited per browser and can be cheated by a determined person.
  For a busy site, add spam protection.

## Files
- `*.html`    the pages
- `style.css` the design
- `config.js` your settings
- `store.js`  saving and loading data
- `app.js`    buttons and page behaviour
- `setup.sql` database setup
