# Build Windows EXE

Build on Windows x64 with Node.js 20 or newer. The resulting `dist/HPDQQuiz.exe` contains the Node runtime and the app payload; the server machine does not need Node.js installed.

```powershell
cd backend
npm ci
cd ..
npm install --prefix deploy/exe
node deploy/build-exe.js
```

Copy only `dist/HPDQQuiz.exe` to the Windows server and run it. On its first launch, enter the admin username/password and listening port. Keep the console window open while serving. Open `http://<server-ip>:<port>` from client machines. If Windows Firewall blocks access, allow inbound TCP for the chosen port.

The executable unpacks its app files to `%LOCALAPPDATA%\HPDQQuiz\app` and stores `config.json` and the SQLite database in `%LOCALAPPDATA%\HPDQQuiz`. Back up that folder before replacing or moving the server. A new server starts with a new database; existing `backend/data.db` is intentionally not copied into the EXE.

The EXE is built from the Node.js runtime currently used on the build machine, so build it on Windows x64 for Windows x64 servers. `LICENSE` is embedded in the app payload.
