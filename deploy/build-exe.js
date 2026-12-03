const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const zlib = require("node:zlib");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const builderDir = path.join(__dirname, "exe");
const outputDir = path.join(root, "dist");
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "hpdq-sea-"));
const payload = path.join(tempDir, "payload");
const files = new Map();

function fail(message) { throw new Error(message); }
function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: "inherit", ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) fail(`${command} failed with code ${result.status}`);
}
function collect(dir, prefix = "") {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === ".bin" || entry.name === ".cache" || entry.name.startsWith(".package-lock")) continue;
    const source = path.join(dir, entry.name);
    const name = path.posix.join(prefix, entry.name);
    if (entry.isDirectory()) collect(source, name);
    else if (entry.isFile()) files.set(name, fs.readFileSync(source));
  }
}
function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function makeZip(entries) {
  const local = [];
  const central = [];
  let offset = 0;
  for (const [name, contents] of entries) {
    const nameBytes = Buffer.from(name.replace(/\\/g, "/"));
    const compressed = zlib.deflateRawSync(contents, { level: 9 });
    const crc = crc32(contents);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0); header.writeUInt16LE(20, 4); header.writeUInt16LE(0x800, 6);
    header.writeUInt16LE(8, 8); header.writeUInt32LE(crc, 14); header.writeUInt32LE(compressed.length, 18);
    header.writeUInt32LE(contents.length, 22); header.writeUInt16LE(nameBytes.length, 26);
    local.push(header, nameBytes, compressed);
    const directory = Buffer.alloc(46);
    directory.writeUInt32LE(0x02014b50, 0); directory.writeUInt16LE(20, 4); directory.writeUInt16LE(20, 6);
    directory.writeUInt16LE(0x800, 8); directory.writeUInt16LE(8, 10); directory.writeUInt32LE(crc, 16);
    directory.writeUInt32LE(compressed.length, 20); directory.writeUInt32LE(contents.length, 24);
    directory.writeUInt16LE(nameBytes.length, 28); directory.writeUInt32LE(offset, 42);
    central.push(directory, nameBytes);
    offset += header.length + nameBytes.length + compressed.length;
  }
  const centralData = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralData.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, centralData, end]);
}

try {
  if (process.platform !== "win32" || process.arch !== "x64") fail("Hãy chạy lệnh build trên Windows x64.");
  if (Number(process.versions.node.split(".")[0]) < 20) fail("Cần Node.js 20 trở lên.");
  const nodeExe = process.execPath;
  const nativeModule = path.join(root, "backend", "node_modules", "better-sqlite3", "build", "Release", "better_sqlite3.node");
  if (!fs.existsSync(nativeModule)) fail("Chưa có better-sqlite3 native module. Chạy npm ci trong backend trước.");

  const publicFiles = ["app.js", "firebase-live.js", "guest.css", "guest.js", "index.html", "join.html", "ketqua.mp3", "logoHPxanh.png", "logotrang.png", "styles.css", "firebase-config.js"];
  for (const name of publicFiles) {
    const source = path.join(root, name);
    if (fs.existsSync(source)) files.set(path.posix.join("public", name), fs.readFileSync(source));
  }
  files.set("backend/server.js", fs.readFileSync(path.join(root, "backend", "server.js")));
  files.set("backend/package.json", fs.readFileSync(path.join(root, "backend", "package.json")));
  collect(path.join(root, "backend", "node_modules"), "backend/node_modules");
  files.set("LICENSE", fs.readFileSync(path.join(path.dirname(nodeExe), "LICENSE")));
  const archivePath = path.join(tempDir, "payload.zip");
  fs.writeFileSync(archivePath, makeZip([...files]));

  const postjectEntry = path.join(builderDir, "node_modules", "postject", "dist", "cli.js");
  if (!fs.existsSync(postjectEntry)) fail("Cài công cụ build trước: npm install --prefix deploy/exe");
  fs.mkdirSync(outputDir, { recursive: true });
  const exePath = path.join(outputDir, "HPDQQuiz.exe");
  const blobPath = path.join(tempDir, "sea.blob");
  const configPath = path.join(tempDir, "sea-config.json");
  fs.copyFileSync(nodeExe, exePath);
  fs.writeFileSync(configPath, JSON.stringify({ main: path.join(__dirname, "exe", "sea-main.cjs"), output: blobPath, assets: { "payload.zip": archivePath } }));
  run(nodeExe, ["--experimental-sea-config", configPath]);
  run(nodeExe, [postjectEntry, exePath, "NODE_SEA_BLOB", blobPath, "--sentinel-fuse", "NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2"]);
  console.log(`Đã tạo ${exePath} (${(fs.statSync(exePath).size / 1024 / 1024).toFixed(1)} MB)`);
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}
