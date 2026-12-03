const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const sea = require("node:sea");
const { inflateRawSync } = require("node:zlib");
const readline = require("node:readline/promises");

const home = path.join(process.env.LOCALAPPDATA || os.homedir(), "HPDQQuiz");
const appDir = path.join(home, "app");
const dataDir = path.join(home, "data");
const configPath = path.join(home, "config.json");

function extractZip(buffer, destination) {
  const eocd = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0) throw new Error("Gói dữ liệu trong EXE không hợp lệ.");
  const entries = buffer.readUInt16LE(eocd + 10);
  let cursor = buffer.readUInt32LE(eocd + 16);
  for (let i = 0; i < entries; i++) {
    if (buffer.readUInt32LE(cursor) !== 0x02014b50) throw new Error("Không đọc được gói dữ liệu trong EXE.");
    const method = buffer.readUInt16LE(cursor + 10);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const localOffset = buffer.readUInt32LE(cursor + 42);
    const name = buffer.toString("utf8", cursor + 46, cursor + 46 + nameLength).replace(/\\/g, "/");
    const output = path.resolve(destination, name);
    if (output !== destination && !output.startsWith(destination + path.sep)) throw new Error("Đường dẫn trong gói EXE không an toàn.");
    cursor += 46 + nameLength + extraLength + commentLength;
    if (name.endsWith("/")) { fs.mkdirSync(output, { recursive: true }); continue; }
    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const dataOffset = localOffset + 30 + localNameLength + localExtraLength;
    const compressed = buffer.subarray(dataOffset, dataOffset + compressedSize);
    const contents = method === 0 ? compressed : method === 8 ? inflateRawSync(compressed) : null;
    if (!contents) throw new Error("Gói EXE dùng kiểu nén không hỗ trợ.");
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, contents);
  }
}

async function ask(prompt) {
  const terminal = readline.createInterface({ input: process.stdin, output: process.stdout });
  try { return (await terminal.question(prompt)).trim(); } finally { terminal.close(); }
}

async function askPassword(prompt) {
  if (!process.stdin.isTTY || !process.stdin.setRawMode) return ask(prompt);
  return new Promise(resolve => {
    let value = "";
    process.stdout.write(prompt);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    const onKey = key => {
      if (key === "\u0003") process.exit(130);
      if (key === "\r" || key === "\n") {
        process.stdin.off("data", onKey);
        process.stdin.setRawMode(false);
        process.stdin.pause();
        process.stdout.write("\n");
        resolve(value);
      } else if (key === "\u007f" || key === "\b") {
        if (value.length) { value = value.slice(0, -1); process.stdout.write("\b \b"); }
      } else if (key >= " ") { value += key; process.stdout.write("*"); }
    };
    process.stdin.on("data", onKey);
  });
}

async function firstRunConfig() {
  console.log("Thiết lập HPDQ Quiz lần đầu. Tài khoản quản trị mặc định là admin.");
  let username = await ask("Tên đăng nhập admin [admin]: ");
  if (!username) username = "admin";
  if (username.length > 32 || !/^[A-Za-z0-9_.-]+$/.test(username)) throw new Error("Tên đăng nhập chỉ dùng chữ, số, dấu chấm, gạch ngang hoặc gạch dưới; tối đa 32 ký tự.");
  let password = "";
  while (password.length < 10) {
    password = await askPassword("Tạo mật khẩu admin (ít nhất 10 ký tự): ");
    if (password.length < 10) console.log("Mật khẩu cần ít nhất 10 ký tự.");
  }
  let confirmation = "";
  while (confirmation !== password) {
    confirmation = await askPassword("Nhập lại mật khẩu: ");
    if (confirmation !== password) console.log("Hai mật khẩu chưa khớp.");
  }
  let port = await ask("Cổng web [3000]: ");
  if (!port) port = "3000";
  const portNumber = Number(port);
  if (!Number.isInteger(portNumber) || portNumber < 1 || portNumber > 65535) throw new Error("Cổng không hợp lệ.");
  const config = { username, password, port: portNumber };
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2), { mode: 0o600 });
  console.log("Đã lưu cấu hình tại " + configPath);
  return config;
}

async function main() {
  fs.mkdirSync(home, { recursive: true });
  fs.mkdirSync(dataDir, { recursive: true });
  const archive = Buffer.from(sea.getAsset("payload.zip"));
  extractZip(archive, appDir);
  let config;
  if (fs.existsSync(configPath)) {
    config = JSON.parse(fs.readFileSync(configPath, "utf8"));
  } else {
    config = { username: "admin", password: "admin123", port: 3000 };
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2), { mode: 0o600 });
  }
  process.env.PORT = String(config.port || 3000);
  process.env.ADMIN_USERNAME = config.username;
  process.env.ADMIN_PASSWORD = config.password;
  process.env.DATA_DIR = dataDir;
  process.env.STATIC_DIR = path.join(appDir, "public");
  const backendDir = path.join(appDir, "backend");
  process.chdir(backendDir);
  console.log(`HPDQ Quiz đang chạy tại http://localhost:${process.env.PORT}`);
  for (const interfaces of Object.values(os.networkInterfaces())) for (const info of interfaces || [])
    if (info.family === "IPv4" && !info.internal) console.log(`Truy cập trong mạng LAN: http://${info.address}:${process.env.PORT}`);
  console.log("Giữ cửa sổ này mở để server tiếp tục chạy. Nhấn Ctrl+C để dừng.");
  const { createRequire } = require("module");
  createRequire(path.join(backendDir, "server.js"))("./server.js");
}

main().catch(async error => {
  console.error("\n=== Không thể khởi động HPDQ Quiz ===");
  console.error(error.message);
  if (error.stack) console.error(error.stack);
  try {
    fs.mkdirSync(home, { recursive: true });
    const logPath = path.join(home, "error.log");
    fs.writeFileSync(logPath, `${new Date().toISOString()}\n${error.stack || error.message}\n`);
    console.error(`\nChi tiết lỗi đã lưu tại: ${logPath}`);
  } catch {}
  console.error("\nNhấn Enter để đóng...");
  try {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    await new Promise(resolve => rl.once("line", () => { rl.close(); resolve(); }));
  } catch {}
  process.exit(1);
});
