import { createLogger, format, transports } from "winston";
import { existsSync, mkdirSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const logsDir = path.join(__dirname, "../logs");

if (!existsSync(logsDir)) mkdirSync(logsDir, { recursive: true });

const logger = createLogger({
  level: process.env.LOG_LEVEL || "info",
  format: format.combine(
    format.timestamp({ format: "YYYY-MM-DD HH:mm:ss" }),
    format.errors({ stack: true }),
    format.printf(({ timestamp, level, message, platform, ...meta }) => {
      const platformTag = platform ? `[${platform.toUpperCase()}]` : "";
      const extra = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : "";
      return `${timestamp} ${level.toUpperCase()} ${platformTag} ${message}${extra}`;
    })
  ),
  transports: [
    new transports.Console({
      format: format.combine(
        format.colorize(),
        format.timestamp({ format: "HH:mm:ss" }),
        format.printf(({ timestamp, level, message, platform }) => {
          const tag = platform ? `[${platform.toUpperCase()}] ` : "";
          return `${timestamp} ${level} ${tag}${message}`;
        })
      ),
    }),
    new transports.File({
      filename: path.join(logsDir, "agent.log"),
      maxsize: 5 * 1024 * 1024,
      maxFiles: 3,
    }),
    new transports.File({
      filename: path.join(logsDir, "pitches.log"),
      level: "info",
      maxsize: 5 * 1024 * 1024,
    }),
  ],
});

export default logger;
