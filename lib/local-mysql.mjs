import { spawn } from "node:child_process";
import net from "node:net";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
const base = "C:/Program Files/MySQL/MySQL Server 8.0";
const dir = resolve(".local/mysql");
function running() {
  return new Promise((resolve) => {
    const socket = net.connect(3307, "127.0.0.1");
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
  });
}
export async function ensureLocal() {
  if (await running()) return;
  const child = spawn(
    base + "/bin/mysqld.exe",
    [
      "--no-defaults",
      "--basedir=" + base,
      "--datadir=" + dir,
      "--bind-address=127.0.0.1",
      "--port=3307",
      "--mysqlx=OFF",
      "--secure-file-priv=NULL",
      "--require-secure-transport=ON",
      "--log-error=" + dir + "/clinic.err",
      "--innodb-buffer-pool-size=64M",
    ],
    { stdio: "ignore", windowsHide: true },
  );
  let failure;
  child.on("error", (err) => (failure = err));
  for (let n = 0; n < 120; n++) {
    await sleep(250);
    if (failure || child.exitCode !== null)
      throw Error("MySQL gagal dimulai. Periksa .local/mysql/clinic.err");
    if (await running()) {
      child.unref();
      return;
    }
  }
  throw Error("MySQL belum siap.");
}
if (process.argv[1] === resolve("lib/local-mysql.mjs")) await ensureLocal();
