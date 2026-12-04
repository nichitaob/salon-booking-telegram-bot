import { Db } from "./db.ts";
import { seedSampleData } from "./seed-data.ts";

const db = new Db(process.env.DB_PATH ?? "data/salon.db");
const made = seedSampleData(db);
console.log(`${made} bookings across 13 days`);
