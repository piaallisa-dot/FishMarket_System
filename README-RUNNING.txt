FISHMARKET CONNECT - USER + ADMIN SYSTEM
========================================

PROJECT STRUCTURE
- index.html / style.css / script.js/script.js: existing user system.
- admin.html / admin.css / admin.js: separate administrator system.
- script.js/server.js: Node.js backend for the AI chatbot.
- images/: shared logo and background images.

1) RUN THE WEBSITE
- Open this entire project folder in VS Code.
- Start Live Server from index.html.
- Keep the same browser and same Live Server address/port when opening admin.html.
- User system: http://127.0.0.1:5500/index.html
- Admin system: http://127.0.0.1:5500/admin.html

2) ADMIN LOGIN (DEMO ONLY)
- Username: admin
- Password: Admin@123
- You can open the Admin Portal link on the user login screen.
- Admin can view dashboard summaries, review/delete catch reports, update fish prices,
  manage buyer availability, and view registered user accounts.
- Passwords/password hashes are not shown in the admin user list.

3) HOW ADMIN DATA SYNC WORKS
The current user project stores records in browser localStorage. The admin system
uses the same keys so updates are visible in the user system when both pages use
the same browser, same protocol, hostname, and port:
- fishReports: submitted catch reports
- buyerStatuses: buyer availability
- fishMarketAccounts: registered accounts
- fishMarketPriceOverrides: administrator-managed fish price changes

After an admin updates a fish price or buyer status, refresh the user system.
Catch report deletions and account list updates are shared through localStorage.

IMPORTANT SECURITY LIMITATION
This is a local/demo administrator login for a school project. The credentials are
stored in frontend JavaScript and can be inspected by anyone with access to the
website files. Browser localStorage is not a secure shared database and users can
modify it. Do not deploy this admin login publicly or use it for real personal data.
For production, implement server-side authentication with hashed passwords, role
checks on every admin API route, and a real database (for example MySQL).

4) RUN THE BACKEND (OPTIONAL; NEEDED FOR AI CHATBOT)
- Open a VS Code terminal in the project folder.
- Run:
    cd script.js
    npm install
    npm start
- Backend health check: http://localhost:3000/api/health
- Keep this terminal open while using the chatbot.
- Configure script.js/.env with your own OpenAI API key if needed. Never share or
  commit your API key. The .env file was intentionally not included in this package.

5) TROUBLESHOOTING
- If port 5500 is busy, use the same alternate Live Server port for both index.html
  and admin.html.
- If the admin page shows no reports/users, confirm both pages are open in the
  same browser profile and same Live Server origin.
- If the chatbot cannot connect, confirm the backend is running on port 3000.
