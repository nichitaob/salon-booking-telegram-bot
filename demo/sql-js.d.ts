declare module "sql.js" {
  export type Value = string | number | Uint8Array | null;

  export interface Statement {
    bind(params: Value[]): boolean;
    step(): boolean;
    getAsObject(): Record<string, Value>;
    free(): boolean;
  }

  export interface Database {
    prepare(sql: string): Statement;
    exec(sql: string): { values: Value[][] }[];
    getRowsModified(): number;
  }

  export interface SqlJs {
    Database: new () => Database;
  }

  export default function initSqlJs(options: { locateFile: (file: string) => string }): Promise<SqlJs>;
}
