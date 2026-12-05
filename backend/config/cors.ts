import type { CorsOptions } from "cors";
import { whitelist } from "./whitelist.js";
import { HttpError } from "../middlewares/httpError.js";

const corsOptions: CorsOptions = {
  origin(origin, callback) {
    if (!origin || whitelist.includes(origin)) return callback(null, true);
    callback(new HttpError(403, "Origin not allowed."));
  },
  credentials: true,
};
export default corsOptions;
