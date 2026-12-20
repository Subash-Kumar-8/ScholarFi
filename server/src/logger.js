"use strict";

const LEVELS = { error: 0, warn: 1, info: 2, debug: 3 };

const createLogger = (level = "info") => {
  const threshold = LEVELS[level] ?? LEVELS.info;
  const emit = (name) => (message, meta) => {
    if ((LEVELS[name] ?? 0) > threshold) return;
    const line = {
      time: new Date().toISOString(),
      level: name,
      message,
      ...(meta && typeof meta === "object" ? meta : {}),
    };
    process.stdout.write(`${JSON.stringify(line)}\n`);
  };
  return {
    error: emit("error"),
    warn: emit("warn"),
    info: emit("info"),
    debug: emit("debug"),
  };
};

module.exports = { createLogger };
