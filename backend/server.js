import "dotenv/config";
import app from "./app.js";
import { initDb } from "./db.js";

const port = Number(process.env.PORT || 5000);
await initDb();
app.listen(port, "0.0.0.0", () => console.log(`TradeLog API running on port ${port}`));
