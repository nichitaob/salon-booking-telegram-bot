import initSqlJs, { type Database, type SqlJs, type Statement, type Value } from "sql.js";

let sqlite: SqlJs;

export async function initDatabase() {
  sqlite = await initSqlJs({ locateFile: (file) => new URL(file, import.meta.url).href });
}

export class DatabaseSync {
  private readonly db: Database;

  constructor(path: string) {
    if (path !== ":memory:") throw new Error("The demo database must be in memory.");
    this.db = new sqlite.Database();
  }

  exec(sql: string) {
    this.db.exec(sql);
  }

  prepare(sql: string) {
    const query = <T>(params: Value[], read: (stmt: Statement) => T): T => {
      const stmt = this.db.prepare(sql);
      try {
        stmt.bind(params);
        return read(stmt);
      } finally {
        stmt.free();
      }
    };

    return {
      run: (...params: Value[]) => query(params, (stmt) => {
        stmt.step();
        const changes = this.db.getRowsModified();
        const lastInsertRowid = this.db.exec("select last_insert_rowid()")[0].values[0][0];
        return { changes, lastInsertRowid };
      }),
      get: (...params: Value[]) => query(params, (stmt) => stmt.step() ? stmt.getAsObject() : undefined),
      all: (...params: Value[]) => query(params, (stmt) => {
        const rows = [];
        while (stmt.step()) rows.push(stmt.getAsObject());
        return rows;
      }),
    };
  }
}
