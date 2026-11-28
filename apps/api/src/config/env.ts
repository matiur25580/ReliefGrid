import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  CLIENT_ORIGIN: z.string().url().default("http://localhost:5173"),
  MONGODB_URI: z.string().min(1).default("mongodb://localhost:27017/reliefgrid"),
  JWT_ACCESS_SECRET: z.string().min(32, "JWT_ACCESS_SECRET must contain at least 32 characters"),
  REDIS_URL: z.string().url().default("redis://localhost:6379"),
});
const result = schema.safeParse(process.env);
if (!result.success) {
  console.error(result.error.flatten().fieldErrors);
  throw new Error("Invalid environment configuration.");
}
export const env = result.data;
