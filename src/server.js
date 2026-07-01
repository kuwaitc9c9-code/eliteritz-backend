const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const morgan = require("morgan");

const { config, warnIfMissing } = require("./config");
const { notFoundHandler, errorHandler } = require("./middleware/errorHandler");

const paymentsRoutes = require("./routes/payments");
const flightsRoutes = require("./routes/flights");
const hotelsRoutes = require("./routes/hotels");
const bookingsRoutes = require("./routes/bookings");
const chatRoutes = require("./routes/chat");
const guidesRoutes = require("./routes/guides");
const adminRoutes = require("./routes/admin");

const app = express();

app.use(morgan(config.isProduction ? "combined" : "dev"));
app.use(
  cors({
    origin: config.corsOrigin === "*" ? true : config.corsOrigin.split(",").map((s) => s.trim()),
    credentials: true,
  })
);
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

// فحص صحة بسيط — مفيد لإعداد healthCheckPath في Render
app.get("/api/health", (req, res) => res.json({ ok: true, env: config.nodeEnv }));

app.use("/api/payments", paymentsRoutes);
app.use("/api/flights", flightsRoutes);
app.use("/api/hotels", hotelsRoutes);
app.use("/api/bookings", bookingsRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/guides", guidesRoutes);
app.use("/api/admin", adminRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

warnIfMissing();

app.listen(config.port, () => {
  // eslint-disable-next-line no-console
  console.log(`EliteRitz backend يعمل على المنفذ ${config.port} (${config.nodeEnv})`);
});
