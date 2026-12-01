FISHMARKET CONNECT - USER + ADMIN SYSTEM
========================================

PROJECT STRUCTURE
- index.html / style.css / script.js/script.js: existing user system.
- admin.html / admin.css / admin.js: separate administrator system.
- script.js/server.js: Node.js backend for the AI chatbot.
- images/: shared logo and background images.

00) DECEMBER UPDATE
- See PAANO-I-UPDATE-DEC.txt (run supabase-update-dec.sql first).

0) MAKE IT AN APP (PHONE + COMPUTER)
- See PAANO-I-DEPLOY.txt (host on Render.com, then install from the link).

1) RUN THE WEBSITE
- Open this entire project folder in VS Code.
- Easiest: run the backend (step 4) and open http://localhost:3000
- Or start Live Server from index.html (the backend must also be running).
- Keep the same browser and same Live Server address/port when opening admin.html.
- User system: http://127.0.0.1:5500/index.html
- Admin system: http://127.0.0.1:5500/admin.html

2) ACCOUNT TYPES
- BUYER: registers and can use the app right away. Sees Fresh Catch (fish posted
  by verified sellers, with Call/Text buttons), Prices, Fish Markets Map and the
  AI Chatbot.
- SELLER (fisherfolk): registers with full name, mobile number, barangay,
  municipality and BFAR FishR registration number. The account stays
  "Waiting for Verification" until the admin approves it. Only approved sellers
  can post catches, and only their catches are shown to buyers.
- ADMIN: http://127.0.0.1:5500/admin.html
  Local default login only: admin / Admin@123. Online it is refused; set
  ADMIN_USERNAME and
  ADMIN_PASSWORD in script.js/.env). Open "Seller Verification" to approve or
  reject new sellers.

3) DATABASE (SUPABASE)
- Run supabase-setup.sql once in Supabase > SQL Editor (creates app_users,
  links reports to sellers, and creates the "catch-photos" storage bucket).
  If you already ran it before photos were added, run supabase-photos.sql once.
- Sellers can attach a photo of their catch. Photos are resized in the browser
  and saved in Supabase Storage; deleting a report also deletes its photo.
- Accounts and catch reports are stored in Supabase, so they are the same on
  every device. Passwords are stored only as scrypt hashes.
- Fish prices are stored in Supabase (run supabase-prices.sql). The admin
  updates them in Admin Portal > Fish Prices.
- Buyer/casa availability is still saved in the admin's browser (localStorage).
- Recommended script.js/.env lines:
    SESSION_SECRET=any-long-random-text   (keeps users logged in after restart)
    SUPABASE_SECRET_KEY=sb_secret_...     (optional, safer than the publishable key)

SECURITY NOTE
This is a school project. Before real public use: change the admin password,
use the Supabase secret key, tighten the "demo access" table policies, and
host the backend on a real server with HTTPS.

4) RUN THE BACKEND (REQUIRED)
- Open a VS Code terminal in the project folder.
- Run:
    cd script.js
    npm install
    npm start
- Backend health check: http://localhost:3000/api/health
- Keep this terminal open while using the chatbot.
- The backend is REQUIRED for login, accounts and reports.
- Configure script.js/.env with your own OpenAI API key if needed for the chatbot. Never share or
  commit your API key. The .env file was intentionally not included in this package.

5) TROUBLESHOOTING
- If port 5500 is busy, use the same alternate Live Server port for both index.html
  and admin.html.
- If the admin page shows no reports/users, confirm both pages are open in the
  same browser profile and same Live Server origin.
- If the chatbot cannot connect, confirm the backend is running on port 3000.


6) USE ON CELLPHONE + COMPUTER (SAME WI-FI)
- Start the backend on the computer (cd script.js, npm run dev).
- Find the computer's IP: open Command Prompt, type ipconfig, look for
  "IPv4 Address" (example 192.168.1.15).
- On the phone (same Wi-Fi) open: http://192.168.1.15:3000
- On the computer you can also open: http://localhost:3000
- If Windows asks about Node.js network access, click Allow (Private networks).
- Works only while the computer is ON and the backend is running.

7) PUT IT ONLINE (ANY PHONE OR COMPUTER, ANYWHERE) - RENDER.COM
- Upload the project to GitHub (node_modules and .env are ignored by .gitignore).
- On render.com: New > Web Service > choose the GitHub repository.
    Root Directory : (leave empty)
    Build Command  : npm install --prefix script.js
    Start Command  : node script.js/server.js
    Instance Type  : Free
- Environment Variables (copy from your script.js/.env):
    SUPABASE_URL, SUPABASE_ANON_KEY, SESSION_SECRET,
    ADMIN_USERNAME, ADMIN_PASSWORD, (optional) OPENAI_API_KEY
- Open the https://....onrender.com link on any phone or computer.
- Free plan: the server sleeps after 15 minutes without visitors; the first
  visit after that can take up to about a minute to load.
- On the phone, use the browser menu > "Add to Home screen" to get an app icon.
