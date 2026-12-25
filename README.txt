SETUP
1. Rename your current journal file from index.html to journal-core.html (no editing needed).
2. Put it in this folder. Keep your manifest.webmanifest and sw.js there too.
3. Upload the whole folder to the same site address as your journal, so your login and data carry over.
4. Password reset: add https://YOUR-SITE/journal.html to Supabase > Authentication > Redirect URLs.
5. If the old design still shows, close all tabs and reopen (your service worker may have cached it).
