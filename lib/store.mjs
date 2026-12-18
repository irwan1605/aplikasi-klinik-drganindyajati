import fs from "node:fs";
import { seed } from "./clinic.mjs";
export async function storage(url) {
  if (!url) {
    fs.mkdirSync(".local", { recursive: true });
    const file = ".local/demo.json";
    if (!fs.existsSync(file))
      fs.writeFileSync(file, JSON.stringify({ rev: 0, db: seed(true) }));
    const read = () => JSON.parse(fs.readFileSync(file, "utf8"));
    return {
      read,
      save({ rev, db }) {
        if (read().rev !== rev) return false;
        fs.writeFileSync(file + ".tmp", JSON.stringify({ rev: rev + 1, db }));
        fs.renameSync(file + ".tmp", file);
        return true;
      },
    };
  }
  const { mysqlStore, connect } = await import("./mysql.mjs");
  return mysqlStore(await connect(url));
}
